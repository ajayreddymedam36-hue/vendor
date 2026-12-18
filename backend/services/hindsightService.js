const { HindsightClient } = require('@vectorize-io/hindsight-client');

const ensuredBanks = new Set();
let cachedClient = null;
let cachedConfigKey = '';
let lastOperationalError = null;

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_RECALL_BUDGET = 'mid';
const OPERATIONAL_ERROR_TTL_MS = 5 * 60 * 1000;

const recordOperationalError = (err, fallbackMsg) => {
  const statusCode = err?.statusCode || null;
  const msg = fallbackMsg || '';
  if (
    statusCode === 401 ||
    statusCode === 402 ||
    statusCode === 403 ||
    /insufficient credits|unauthorized|forbidden|quota/i.test(msg)
  ) {
    lastOperationalError = { message: msg, statusCode, at: Date.now() };
  }
};

const clearOperationalError = () => {
  lastOperationalError = null;
};

const slugify = (val = '') =>
  String(val)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'default';

const getHindsightConfig = () => {
  const baseUrl = String(process.env.HINDSIGHT_API_URL || '').trim().replace(/\/+$/, '');
  const apiKey = String(process.env.HINDSIGHT_API_KEY || '').trim();
  const enabledFlag = String(process.env.HINDSIGHT_ENABLED || 'true').trim().toLowerCase();
  const enabled = enabledFlag !== 'false';
  const configured = Boolean(enabled && baseUrl);
  const timeoutMs = Math.max(1000, Number(process.env.HINDSIGHT_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);
  const rawBudget = String(process.env.HINDSIGHT_RECALL_BUDGET || DEFAULT_RECALL_BUDGET).toLowerCase();
  const recallBudget = ['low', 'mid', 'high'].includes(rawBudget) ? rawBudget : DEFAULT_RECALL_BUDGET;
  const bankPrefix = slugify(process.env.HINDSIGHT_BANK_PREFIX || 'vendoriq');

  return {
    enabled,
    configured,
    baseUrl,
    hasApiKey: Boolean(apiKey),
    timeoutMs,
    recallBudget,
    bankPrefix,
  };
};

const getHindsightClient = () => {
  const cfg = getHindsightConfig();
  if (!cfg.configured) return null;

  const apiKey = String(process.env.HINDSIGHT_API_KEY || '').trim();
  const configKey = `${cfg.baseUrl}|${apiKey ? 'auth' : 'noauth'}`;

  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = new HindsightClient({
      baseUrl: cfg.baseUrl,
      ...(apiKey ? { apiKey } : {}),
      userAgent: 'vendoriq/1.0.0',
    });
    cachedConfigKey = configKey;
    ensuredBanks.clear();
    lastOperationalError = null;
  }
  return cachedClient;
};

/**
 * Derive an isolated Hindsight bank_id scoped to both business and user.
 * User A and User B within the same company get separate memory banks so private
 * conversational preferences never bleed across users or businesses.
 */
const buildUserBankId = ({ company = 'NexaTech Manufacturing', userId = null, scope = 'user' } = {}) => {
  const { bankPrefix } = getHindsightConfig();
  const companySlug = slugify(company);
  if (scope === 'organization' || !userId) {
    return `${bankPrefix}_${companySlug}_org`;
  }
  const userSlug = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  return `${bankPrefix}_${companySlug}_user_${userSlug}`;
};

const withTimeoutSignal = (timeoutMs) => AbortSignal.timeout(timeoutMs || getHindsightConfig().timeoutMs);

const formatSafeError = (err) => {
  if (!err) return 'Unknown Hindsight error';
  const msg = err.message || String(err);
  return msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]').slice(0, 240);
};

const ensureBank = async (bankId, { company = 'NexaTech Manufacturing', scope = 'user' } = {}) => {
  const client = getHindsightClient();
  if (!client || !bankId) return { ok: false, reason: 'not_configured' };
  if (ensuredBanks.has(bankId)) return { ok: true, bankId, cached: true };

  const cfg = getHindsightConfig();
  try {
    await client.createBank(bankId, {
      name: scope === 'organization' ? `${company} Shared Procurement Bank` : `${company} User Procurement Bank`,
      retainMission:
        'Extract durable procurement preferences, product/brand requirements, warranty minimums, INR unit budgets (noting when newer budgets supersede older ones), vendor selection reasons, quotation comparison conclusions, and approval decisions. Ignore small talk and temporary greetings.',
      reflectMission:
        'Synthesize procurement preferences, active budget ceilings, warranty constraints, and prior vendor selection rationales while prioritizing the most recent non-superseded facts.',
      enableTextSearch: true,
      enableTemporalRetrieval: true,
      enableGraphRetrieval: true,
      enableReranking: true,
      signal: withTimeoutSignal(cfg.timeoutMs),
    });
    ensuredBanks.add(bankId);
    return { ok: true, bankId };
  } catch (err) {
    const safeMsg = formatSafeError(err);
    console.warn(`[VendorIQ Hindsight] createBank skipped/failed for ${bankId}: ${safeMsg}`);
    return { ok: false, bankId, error: safeMsg, statusCode: err.statusCode };
  }
};

const checkHindsightHealth = async () => {
  const cfg = getHindsightConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      available: false,
      baseUrl: cfg.baseUrl || null,
      hasApiKey: cfg.hasApiKey,
      mode: 'mongodb-fallback',
      message: 'HINDSIGHT_API_URL is not configured; using MongoDB AgentMemory fallback.',
    };
  }

  const client = getHindsightClient();
  try {
    const version = await client.getVersion({
      signal: withTimeoutSignal(cfg.timeoutMs),
    });
    if (!version || typeof version !== 'object' || !version.api_version) {
      throw new Error('Invalid version payload returned by Hindsight API');
    }

    if (lastOperationalError && Date.now() - lastOperationalError.at < OPERATIONAL_ERROR_TTL_MS) {
      return {
        configured: true,
        available: false,
        reachable: true,
        baseUrl: cfg.baseUrl,
        hasApiKey: cfg.hasApiKey,
        apiVersion: version.api_version,
        features: version.features || {},
        error: lastOperationalError.message,
        statusCode: lastOperationalError.statusCode,
        mode: 'mongodb-fallback',
        message: `Hindsight API v${version.api_version} reachable, but recent operation failed (${lastOperationalError.message}); using MongoDB fallback.`,
      };
    }

    return {
      configured: true,
      available: true,
      reachable: true,
      baseUrl: cfg.baseUrl,
      hasApiKey: cfg.hasApiKey,
      apiVersion: version.api_version,
      features: version.features || {},
      mode: 'hindsight-primary',
      message: `Connected to Hindsight API v${version.api_version}`,
    };
  } catch (err) {
    const safeMsg = formatSafeError(err);
    console.warn(`[VendorIQ Hindsight] Health check failed: ${safeMsg}`);
    return {
      configured: true,
      available: false,
      baseUrl: cfg.baseUrl,
      hasApiKey: cfg.hasApiKey,
      mode: 'mongodb-fallback',
      error: safeMsg,
      statusCode: err.statusCode || null,
      message: `Hindsight API unavailable (${safeMsg}); using MongoDB fallback.`,
    };
  }
};

const retainToHindsight = async ({
  bankId,
  content,
  context = 'VendorIQ procurement interaction',
  metadata = {},
  documentId,
  tags = [],
  updateMode = 'replace',
  timestamp = new Date(),
  company = 'NexaTech Manufacturing',
  scope = 'user',
}) => {
  const cfg = getHindsightConfig();
  const client = getHindsightClient();
  if (!client) {
    return { ok: false, notConfigured: true, bankId, documentId, error: 'Hindsight API URL not configured' };
  }
  if (!bankId || !content || !String(content).trim()) {
    return { ok: false, bankId, documentId, error: 'Empty bankId or content' };
  }

  // Sanitize metadata values to strings as required by Hindsight RetainRequest
  const cleanMetadata = {};
  for (const [k, v] of Object.entries(metadata || {})) {
    if (v !== undefined && v !== null) {
      cleanMetadata[k] = String(v).slice(0, 500);
    }
  }

  try {
    const bankCheck = await ensureBank(bankId, { company, scope });
    if (!bankCheck.ok && !bankCheck.cached && bankCheck.statusCode === undefined && /fetch failed|ECONNREFUSED|timeout|abort/i.test(bankCheck.error || '')) {
      return { ok: false, bankId, documentId, error: bankCheck.error };
    }

    const res = await client.retain(bankId, String(content).trim(), {
      timestamp,
      context,
      metadata: cleanMetadata,
      ...(documentId ? { documentId, updateMode } : {}),
      ...(tags?.length ? { tags } : {}),
      signal: withTimeoutSignal(cfg.timeoutMs),
    });

    if (!res || res.success !== true) {
      return {
        ok: false,
        bankId,
        documentId,
        error: 'Invalid or unsuccessful retain response from Hindsight API',
      };
    }

    clearOperationalError();
    return {
      ok: true,
      bankId: res.bank_id || bankId,
      documentId: documentId || null,
      itemsCount: res.items_count ?? 1,
      async: Boolean(res.async),
    };
  } catch (err) {
    const safeMsg = formatSafeError(err);
    recordOperationalError(err, safeMsg);
    console.warn(`[VendorIQ Hindsight] retain failed (${bankId}): ${safeMsg}`);
    return {
      ok: false,
      bankId,
      documentId: documentId || null,
      statusCode: err.statusCode || null,
      error: safeMsg,
    };
  }
};

const recallFromHindsight = async ({
  bankId,
  query,
  budget,
  maxTokens = 2048,
  types = ['world', 'experience', 'observation'],
  tags,
  tagsMatch,
  includeEntities = true,
}) => {
  const cfg = getHindsightConfig();
  const client = getHindsightClient();
  if (!client) {
    return { ok: false, notConfigured: true, bankId, results: [], entities: {}, error: 'Hindsight API URL not configured' };
  }
  if (!bankId || !query || !String(query).trim()) {
    return { ok: false, bankId, results: [], entities: {}, error: 'Missing bankId or query' };
  }

  try {
    const res = await client.recall(bankId, String(query).trim(), {
      budget: budget || cfg.recallBudget,
      maxTokens,
      types,
      includeEntities,
      ...(tags?.length ? { tags, tagsMatch: tagsMatch || 'any' } : {}),
      signal: withTimeoutSignal(cfg.timeoutMs),
    });

    if (!res || !Array.isArray(res.results)) {
      return {
        ok: false,
        bankId,
        results: [],
        entities: {},
        error: 'Invalid recall response format from Hindsight API',
      };
    }

    clearOperationalError();
    return {
      ok: true,
      bankId,
      results: res.results,
      entities: res.entities || {},
    };
  } catch (err) {
    const safeMsg = formatSafeError(err);
    if (err.statusCode === 404 || /bank\s+['"]?[^'"]+['"]?\s+not found/i.test(safeMsg)) {
      clearOperationalError();
      return {
        ok: true,
        bankId,
        results: [],
        entities: {},
        emptyBank: true,
      };
    }
    recordOperationalError(err, safeMsg);
    console.warn(`[VendorIQ Hindsight] recall failed (${bankId}): ${safeMsg}`);
    return {
      ok: false,
      bankId,
      results: [],
      entities: {},
      statusCode: err.statusCode || null,
      error: safeMsg,
    };
  }
};

const listBankMemories = async ({ bankId, limit = 50, q = '' } = {}) => {
  const cfg = getHindsightConfig();
  const client = getHindsightClient();
  if (!client || !bankId) {
    return { ok: false, items: [], error: 'Hindsight not configured' };
  }

  try {
    const res = await client.listMemories(bankId, {
      limit,
      state: 'valid',
      ...(q ? { q } : {}),
      signal: withTimeoutSignal(cfg.timeoutMs),
    });
    if (!res || !Array.isArray(res.items)) {
      return { ok: false, items: [], error: 'Invalid listMemories response' };
    }
    return { ok: true, items: res.items, total: res.total ?? res.items.length };
  } catch (err) {
    const safeMsg = formatSafeError(err);
    return { ok: false, items: [], statusCode: err.statusCode || null, error: safeMsg };
  }
};

const deleteBankDocument = async ({ bankId, documentId } = {}) => {
  const cfg = getHindsightConfig();
  const client = getHindsightClient();
  if (!client || !bankId || !documentId) {
    return { ok: false, skipped: true, error: 'Hindsight not configured or missing documentId' };
  }

  try {
    await client.deleteDocument(bankId, documentId, {
      signal: withTimeoutSignal(cfg.timeoutMs),
    });
    return { ok: true, bankId, documentId };
  } catch (err) {
    const safeMsg = formatSafeError(err);
    console.warn(`[VendorIQ Hindsight] deleteDocument failed (${bankId}/${documentId}): ${safeMsg}`);
    return { ok: false, bankId, documentId, statusCode: err.statusCode || null, error: safeMsg };
  }
};

const resetClientForTests = () => {
  cachedClient = null;
  cachedConfigKey = '';
  ensuredBanks.clear();
  lastOperationalError = null;
};

module.exports = {
  getHindsightConfig,
  getHindsightClient,
  buildUserBankId,
  ensureBank,
  checkHindsightHealth,
  retainToHindsight,
  recallFromHindsight,
  listBankMemories,
  deleteBankDocument,
  resetClientForTests,
};
