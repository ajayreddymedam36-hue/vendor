const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Isolate test environment BEFORE importing server/services
process.env.JWT_SECRET = process.env.JWT_SECRET || 'vendoriq-test-secret-key-minimum-length-32';
process.env.LLM_PROVIDER = 'none';
process.env.HINDSIGHT_ENABLED = 'true';
process.env.HINDSIGHT_TIMEOUT_MS = process.env.LIVE_HINDSIGHT_TEST_URL ? '30000' : '2500';
process.env.USE_MEMORY_DB_FALLBACK = 'true';
if (process.env.LIVE_HINDSIGHT_TEST_URL) {
  process.env.HINDSIGHT_BANK_PREFIX = `vqiq_e2e_${Date.now().toString().slice(-6)}`;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(process.env.LIVE_HINDSIGHT_TEST_URL)) {
    process.env.HINDSIGHT_API_KEY = '';
  }
}

/**
 * Ephemeral HTTP test listener implementing Hindsight's documented OpenAPI JSON endpoints
 * (/version, /v1/default/banks/{bank_id}, /memories, /memories/recall, /documents/{doc_id}).
 * Used ONLY inside the test suite when LIVE_HINDSIGHT_TEST_URL is not supplied.
 */
function createEphemeralHindsightListener() {
  const banks = new Map();

  const ensureBankData = (bankId) => {
    if (!banks.has(bankId)) {
      banks.set(bankId, { profile: { bank_id: bankId }, docs: new Map() });
    }
    return banks.get(bankId);
  };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      const body = rawBody ? JSON.parse(rawBody) : {};
      const urlPath = (req.url || '').split('?')[0];

      const sendJson = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };

      if (req.method === 'GET' && urlPath === '/version') {
        return sendJson(200, {
          api_version: '0.8.2',
          features: { observations: true, mcp: false, worker: false },
        });
      }

      const bankPutMatch = urlPath.match(/^\/v1\/default\/banks\/([^/]+)$/);
      if (req.method === 'PUT' && bankPutMatch) {
        const bankId = decodeURIComponent(bankPutMatch[1]);
        const b = ensureBankData(bankId);
        b.profile = { ...b.profile, ...body, bank_id: bankId };
        return sendJson(200, {
          bank_id: bankId,
          name: body.name || bankId,
          disposition: { skepticism: 3, literalism: 3, empathy: 3 },
          background: body.mission || '',
        });
      }

      const retainMatch = urlPath.match(/^\/v1\/default\/banks\/([^/]+)\/memories$/);
      if (req.method === 'POST' && retainMatch) {
        const bankId = decodeURIComponent(retainMatch[1]);
        const b = ensureBankData(bankId);
        const items = body.items || [];
        for (const item of items) {
          const docId = item.document_id || `doc_${Date.now()}_${Math.random()}`;
          if (item.update_mode === 'append' && b.docs.has(docId)) {
            const existing = b.docs.get(docId);
            existing.content += `\n${item.content}`;
            existing.updatedAt = new Date().toISOString();
          } else {
            b.docs.set(docId, {
              id: docId,
              document_id: docId,
              text: item.content,
              context: item.context || '',
              metadata: item.metadata || {},
              tags: item.tags || [],
              type: 'experience',
              mentioned_at: item.timestamp || new Date().toISOString(),
            });
          }
        }
        return sendJson(200, {
          success: true,
          bank_id: bankId,
          items_count: items.length,
          async: false,
        });
      }

      const recallMatch = urlPath.match(/^\/v1\/default\/banks\/([^/]+)\/memories\/recall$/);
      if (req.method === 'POST' && recallMatch) {
        const bankId = decodeURIComponent(recallMatch[1]);
        const b = ensureBankData(bankId);
        const q = String(body.query || '').toLowerCase();
        const terms = q.split(/\s+/).filter((w) => w.length > 2);
        const docs = Array.from(b.docs.values());
        const scored = docs
          .map((d) => {
            const hay = `${d.text} ${d.context} ${Object.values(d.metadata || {}).join(' ')}`.toLowerCase();
            let score = 0.2;
            for (const t of terms) {
              if (hay.includes(t)) score += 1;
            }
            return { ...d, _score: score };
          })
          .sort((a, bItem) => bItem._score - a._score);

        return sendJson(200, {
          results: scored.map(({ _score, ...rest }) => rest),
          entities: {},
        });
      }

      const deleteDocMatch = urlPath.match(/^\/v1\/default\/banks\/([^/]+)\/documents\/([^/]+)$/);
      if (req.method === 'DELETE' && deleteDocMatch) {
        const bankId = decodeURIComponent(deleteDocMatch[1]);
        const docId = decodeURIComponent(deleteDocMatch[2]);
        const b = ensureBankData(bankId);
        b.docs.delete(docId);
        return sendJson(200, { deleted: true });
      }

      return sendJson(404, { detail: `Unhandled path ${req.method} ${urlPath}` });
    });
  });

  return { server, banks };
}

async function apiFetch(baseUrl, path, { method = 'GET', token = null, body = null } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('VendorIQ Hindsight Agent Memory Integration', () => {
  let mongoServer;
  let apiServer;
  let apiBaseUrl;
  let hindsightListener = null;
  let hindsightUrl;
  let userAToken;
  let userBToken;
  let createdMemoryId;
  let resetClientForTests;

  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGO_URI = mongoServer.getUri();
    await mongoose.connect(process.env.MONGO_URI);

    if (process.env.LIVE_HINDSIGHT_TEST_URL) {
      hindsightUrl = process.env.LIVE_HINDSIGHT_TEST_URL;
    } else {
      hindsightListener = createEphemeralHindsightListener();
      await new Promise((resolve) => hindsightListener.server.listen(0, '127.0.0.1', resolve));
      const { port } = hindsightListener.server.address();
      hindsightUrl = `http://127.0.0.1:${port}`;
    }
    process.env.HINDSIGHT_API_URL = hindsightUrl;

    const { seedDemoData } = require('../utils/seedData');
    const { app } = require('../server');
    ({ resetClientForTests } = require('../services/hindsightService'));
    resetClientForTests();

    await seedDemoData({ forceReset: true });

    apiServer = http.createServer(app);
    await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
    const { port: apiPort } = apiServer.address();
    apiBaseUrl = `http://127.0.0.1:${apiPort}`;

    // Log in User A (Procurement Manager) & User B (Admin) in same company
    const loginA = await apiFetch(apiBaseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'manager@nexatech.in', password: 'Manager@123' },
    });
    assert.equal(loginA.status, 200);
    userAToken = loginA.data.token;

    const loginB = await apiFetch(apiBaseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@nexatech.in', password: 'Admin@123' },
    });
    assert.equal(loginB.status, 200);
    userBToken = loginB.data.token;
  });

  let createdBankIds = [];

  after(async () => {
    if (process.env.LIVE_HINDSIGHT_TEST_URL && createdBankIds.length > 0) {
      const { getHindsightClient } = require('../services/hindsightService');
      const client = getHindsightClient();
      if (client) {
        for (const bid of createdBankIds) {
          await client.deleteBank(bid).catch(() => {});
        }
      }
    }
    if (apiServer) await new Promise((resolve) => apiServer.close(resolve));
    if (hindsightListener?.server?.listening) {
      await new Promise((resolve) => hindsightListener.server.close(resolve));
    }
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  it('reports live Hindsight health and per-user isolated bank ID', async () => {
    const res = await apiFetch(apiBaseUrl, '/api/agents/memory/status', { token: userAToken });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.available, true);
    assert.ok(res.data.data.userBankId.includes('_user_'));
    createdBankIds = [res.data.data.userBankId, res.data.data.organizationBankId].filter(Boolean);
  });

  it('skips transient chatter and avoids storing small talk blindly', async () => {
    const res = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'Hello thanks!' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.retainedMemories.length, 0);
  });

  it('TEST 1 & TEST 2: retains Dell + 2-year warranty preference and recalls it when finding laptops', async () => {
    const saveRes = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'I prefer Dell laptops with a two-year warranty.' },
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.data.data.retainedMemories.length, 1);
    assert.equal(saveRes.data.data.retainedMemories[0].hindsightSynced, true);
    createdMemoryId = saveRes.data.data.retainedMemories[0].id;

    const findRes = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'Find laptops for my company.' },
    });
    assert.equal(findRes.status, 200);
    assert.equal(findRes.data.data.memoryStatus.hindsightAvailable, true);
    assert.match(findRes.data.data.answer, /Dell/i);
    assert.match(findRes.data.data.answer, /2-year|24-month/i);
  });

  it('TEST 3 & TEST 4: retains vendor selection with reason and recalls it accurately later', async () => {
    const selectRes = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'I selected ABC Technologies because their quotation was better.' },
    });
    assert.equal(selectRes.status, 200);
    assert.equal(selectRes.data.data.retainedMemories.length, 1);
    assert.equal(selectRes.data.data.retainedMemories[0].hindsightSynced, true);

    const recallRes = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'Which vendor did I select previously and why?' },
    });
    assert.equal(recallRes.status, 200);
    assert.match(recallRes.data.data.answer, /ABC Technologies/i);
    assert.match(recallRes.data.data.answer, /quotation was better/i);
  });

  it('TEST 5: isolates private memories between User A and User B inside the same company', async () => {
    const userBAsk = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userBToken,
      body: { question: 'Which vendor did I select previously and why?' },
    });
    assert.equal(userBAsk.status, 200);
    assert.doesNotMatch(userBAsk.data.data.answer, /ABC Technologies/i);

    const userBList = await apiFetch(apiBaseUrl, '/api/agents/memory', { token: userBToken });
    assert.equal(userBList.status, 200);
    const leaked = (userBList.data.data || []).some((m) => /ABC Technologies/i.test(`${m.title} ${m.summary}`));
    assert.equal(leaked, false);

    // User B cannot delete User A's private memory
    const delAttempt = await apiFetch(apiBaseUrl, `/api/agents/memory/${createdMemoryId}`, {
      method: 'DELETE',
      token: userBToken,
    });
    assert.equal(delAttempt.status, 403);
  });

  it('TEST 7: updates budget preference from ₹50,000 to ₹65,000 without retaining stale budget as current', async () => {
    await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'My budget is ₹50,000 for laptops.' },
    });
    const updateRes = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'My budget has increased from ₹50,000 to ₹65,000.' },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.data.retainedMemories[0].hindsightSynced, true);

    const askBudget = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'What is my current budget?' },
    });
    assert.equal(askBudget.status, 200);
    assert.match(askBudget.data.data.answer, /65,000/);
    assert.doesNotMatch(askBudget.data.data.answer, /50,000/);
  });

  it('integrates Hindsight recall and selective retain into multi-agent orchestrator missions', async () => {
    const mRes = await apiFetch(apiBaseUrl, '/api/missions', {
      method: 'POST',
      token: userAToken,
      body: {
        objective: 'Purchase 50 laptops and compare quotations for NexaTech.',
        awaitCompletion: true,
      },
    });
    assert.equal(mRes.status, 201);
    assert.equal(mRes.data.data.memoryStatus.hindsightAvailable, true);
    assert.ok(Array.isArray(mRes.data.data.memoryUsed) && mRes.data.data.memoryUsed.length > 0);
  });

  it('allows owner to delete a retained memory from Hindsight and MongoDB', async () => {
    const delRes = await apiFetch(apiBaseUrl, `/api/agents/memory/${createdMemoryId}`, {
      method: 'DELETE',
      token: userAToken,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.data.hindsightDeleted, true);
  });

  it('TEST 6: degrades gracefully to MongoDB fallback when Hindsight becomes unavailable', async () => {
    if (hindsightListener?.server?.listening) {
      await new Promise((resolve) => hindsightListener.server.close(resolve));
    } else {
      process.env.HINDSIGHT_API_URL = 'http://127.0.0.1:59999';
      resetClientForTests();
    }

    const statusRes = await apiFetch(apiBaseUrl, '/api/agents/memory/status', { token: userAToken });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.data.available, false);

    // Recall must still work cleanly using scoped MongoDB fallback without crashing
    const askRes = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'Which vendor did I select previously and why?' },
    });
    assert.equal(askRes.status, 200);
    assert.equal(askRes.data.data.memoryStatus.fallbackUsed, true);
    assert.equal(askRes.data.data.memoryStatus.hindsightAvailable, false);
    assert.match(askRes.data.data.answer, /ABC Technologies/i);

    // Retain during outage must honestly report fallback_only & hindsightSynced: false
    const saveOffline = await apiFetch(apiBaseUrl, '/api/ai/assistant', {
      method: 'POST',
      token: userAToken,
      body: { question: 'We prefer Net 45 payment terms with delivery within 5 days.' },
    });
    assert.equal(saveOffline.status, 200);
    if (saveOffline.data.data.retainedMemories.length > 0) {
      assert.equal(saveOffline.data.data.retainedMemories[0].hindsightSynced, false);
      assert.equal(saveOffline.data.data.retainedMemories[0].syncStatus, 'fallback_only');
    }
  });
});
