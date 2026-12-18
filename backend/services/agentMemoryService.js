const AgentMemory = require('../models/AgentMemory');
const {
  getHindsightConfig,
  buildUserBankId,
  retainToHindsight,
  recallFromHindsight,
  deleteBankDocument,
  checkHindsightHealth,
} = require('./hindsightService');
const { parseRecalledHints, slugify } = require('./memoryExtractorService');

const buildDocumentId = ({ memoryKey = '', memoryType = 'memory', title = '' }) => {
  if (memoryKey) return slugify(memoryKey);
  return `${slugify(memoryType)}_${slugify(title) || Date.now()}`;
};

const buildMongoScopeFilter = ({ company = 'NexaTech Manufacturing', userId = null, scope = 'all' } = {}) => {
  const filter = { company, isActive: true };
  if (scope === 'organization') {
    filter.scope = 'organization';
  } else if (scope === 'user' && userId) {
    filter.scope = 'user';
    filter.createdBy = userId;
  } else if (userId) {
    filter.$or = [{ scope: 'organization' }, { createdBy: userId }];
  } else {
    filter.scope = 'organization';
  }
  return filter;
};

/**
 * MongoDB fallback relevance scorer used when Hindsight is unconfigured or temporarily unavailable.
 */
const retrieveMongoFallbackMemories = async ({
  company = 'NexaTech Manufacturing',
  userId = null,
  scope = 'all',
  queryText = '',
  productKeyword = '',
  vendorIds = [],
  category = '',
  limit = 8,
} = {}) => {
  const filter = buildMongoScopeFilter({ company, userId, scope });
  const memories = await AgentMemory.find(filter)
    .populate('vendor', 'companyName businessCategory status')
    .sort({ updatedAt: -1, confidence: -1, createdAt: -1 })
    .limit(40)
    .lean();

  const kw = (productKeyword || '').toLowerCase();
  const queryWords = String(queryText || '')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'which', 'what', 'did', 'find', 'company'].includes(w));
  const vSet = new Set((vendorIds || []).map((id) => String(id)));

  const scored = memories.map((m) => {
    let relevance = 1;
    const hay = `${m.productName} ${m.vendorName} ${m.title} ${m.summary}`.toLowerCase();
    if (kw && hay.includes(kw)) relevance += 4;
    queryWords.forEach((w) => {
      if (hay.includes(w)) relevance += 2;
    });
    if (m.vendor && vSet.has(String(m.vendor._id || m.vendor))) relevance += 3;
    if (category && m.category === category) relevance += 2;
    if (m.memoryType === 'budget_constraint' || m.memoryType === 'vendor_preference') relevance += 1;
    return { ...m, relevance, source: 'mongodb-fallback' };
  });

  scored.sort((a, b) => b.relevance - a.relevance || new Date(b.updatedAt) - new Date(a.updatedAt));
  return scored.slice(0, limit);
};

/**
 * Primary Hindsight RECALL with automatic fallback to scoped MongoDB AgentMemory.
 */
const recallMemoriesWithContext = async ({
  company = 'NexaTech Manufacturing',
  userId = null,
  query = '',
  productKeyword = '',
  vendorIds = [],
  category = '',
  includeOrganization = true,
  limit = 8,
} = {}) => {
  const cfg = getHindsightConfig();
  const searchQuery = [query, productKeyword, category].filter(Boolean).join(' ').trim() || 'procurement preferences and vendor decisions';

  const recalledItems = [];
  let hindsightUsed = false;
  let hindsightAvailable = false;
  let warning = null;
  const userBankId = userId ? buildUserBankId({ company, userId, scope: 'user' }) : null;
  const orgBankId = includeOrganization ? buildUserBankId({ company, scope: 'organization' }) : null;

  if (cfg.configured && (userBankId || orgBankId)) {
    const bankQueries = [];
    if (userBankId) {
      bankQueries.push(recallFromHindsight({ bankId: userBankId, query: searchQuery, budget: cfg.recallBudget }));
    }
    if (orgBankId && orgBankId !== userBankId) {
      bankQueries.push(recallFromHindsight({ bankId: orgBankId, query: searchQuery, budget: 'low' }));
    }

    const responses = await Promise.all(bankQueries);
    const succeeded = responses.filter((r) => r.ok);

    if (succeeded.length > 0) {
      hindsightUsed = true;
      hindsightAvailable = true;
      const seenTexts = new Set();

      // Match against scoped Mongo records ONLY (prevents cross-user leakage during enrichment)
      const mongoScoped = await AgentMemory.find(buildMongoScopeFilter({ company, userId }))
        .sort({ updatedAt: -1 })
        .lean();
      const byDocId = new Map(mongoScoped.filter((d) => d.hindsightDocumentId).map((d) => [d.hindsightDocumentId, d]));

      for (const resp of succeeded) {
        for (const item of resp.results || []) {
          const text = String(item.text || '').trim();
          if (!text || seenTexts.has(text)) continue;
          seenTexts.add(text);

          const linkedMongo = item.document_id ? byDocId.get(item.document_id) : null;
          recalledItems.push({
            _id: linkedMongo?._id || item.id,
            id: item.id,
            documentId: item.document_id || linkedMongo?.hindsightDocumentId || null,
            bankId: resp.bankId,
            memoryType: linkedMongo?.memoryType || item.metadata?.memoryType || 'vendor_preference',
            scope: resp.bankId === orgBankId ? 'organization' : 'user',
            title: linkedMongo?.title || item.context || 'Recalled Hindsight Memory',
            summary: text,
            text,
            factType: item.type || 'experience',
            vendorName: linkedMongo?.vendorName || item.metadata?.vendorName || '',
            productName: linkedMongo?.productName || item.metadata?.productName || '',
            structuredData: linkedMongo?.structuredData || {},
            confidence: linkedMongo?.confidence || 92,
            updatedAt: item.mentioned_at || item.occurred_start || linkedMongo?.updatedAt || new Date().toISOString(),
            createdAt: linkedMongo?.createdAt || item.mentioned_at || new Date().toISOString(),
            source: 'hindsight',
          });
        }
      }
    } else {
      const firstErr = responses.find((r) => r.error)?.error || 'Hindsight service unreachable';
      warning = `Hindsight conversational memory retrieval temporarily unavailable (${firstErr}). Using MongoDB fallback.`;
    }
  } else if (!cfg.configured) {
    warning = 'Hindsight API URL is not configured. Using MongoDB AgentMemory fallback.';
  }

  // Fallback or supplement when Hindsight failed / returned no results
  let memories = recalledItems.slice(0, limit);
  let fallbackUsed = false;

  if (!hindsightUsed) {
    fallbackUsed = true;
    memories = await retrieveMongoFallbackMemories({
      company,
      userId,
      scope: includeOrganization ? 'all' : 'user',
      queryText: query,
      productKeyword,
      vendorIds,
      category,
      limit,
    });
  } else {
    // Also merge active MongoDB structured constraints (like latest budget/brand override) if not already reflected
    const mongoStructured = await retrieveMongoFallbackMemories({
      company,
      userId,
      scope: includeOrganization ? 'all' : 'user',
      queryText: query,
      productKeyword,
      vendorIds,
      category,
      limit: 4,
    });
    const existingKeys = new Set(memories.map((m) => m.documentId).filter(Boolean));
    for (const ms of mongoStructured) {
      if (ms.hindsightDocumentId && !existingKeys.has(ms.hindsightDocumentId) && memories.length < limit) {
        memories.push(ms);
      }
    }
  }

  const hints = parseRecalledHints(memories);

  return {
    memories,
    hints,
    retrievalStatus: {
      configured: cfg.configured,
      hindsightAvailable,
      primarySource: hindsightUsed ? 'hindsight' : 'mongodb-fallback',
      fallbackUsed,
      bankId: userBankId || orgBankId || null,
      count: memories.length,
      warning,
    },
  };
};

// Backwards-compatible helper returning array for existing callers
const retrieveRelevantMemory = async (opts = {}) => {
  const res = await recallMemoriesWithContext(opts);
  return res.memories;
};

/**
 * Dual-write selective business memory:
 * 1. Sends to isolated Hindsight Memory Bank (with deterministic documentId + replace mode).
 * 2. Stores metadata + fallback record in MongoDB AgentMemory, superseding stale records matching `memoryKey`.
 * Never claims Hindsight retain succeeded if the Hindsight API failed.
 */
const retainMemoryWithStatus = async ({
  company = 'NexaTech Manufacturing',
  scope = 'user',
  memoryKey = '',
  supersedeKey = '',
  memoryType,
  vendor = null,
  vendorName = '',
  category = '',
  productName = '',
  title,
  summary,
  structuredData = {},
  confidence = 90,
  sourceMission = null,
  createdBy = null,
  context = 'VendorIQ procurement conversation',
}) => {
  const effectiveScope = createdBy ? scope : 'organization';
  const bankId = buildUserBankId({ company, userId: createdBy, scope: effectiveScope });
  const documentId = buildDocumentId({ memoryKey, memoryType, title });

  // Supersede previous active MongoDB record for mutable preferences (e.g., budget updates)
  const keyToSupersede = supersedeKey || memoryKey;
  if (keyToSupersede) {
    const supersedeFilter = {
      company,
      memoryKey: keyToSupersede,
      isActive: true,
      ...(createdBy ? { createdBy } : { scope: 'organization' }),
    };
    await AgentMemory.updateMany(supersedeFilter, { $set: { isActive: false } });
  }

  const tags = [
    `company:${slugify(company)}`,
    `scope:${effectiveScope}`,
    `type:${slugify(memoryType)}`,
    ...(createdBy ? [`user:${String(createdBy)}`] : []),
    ...(productName ? [`product:${slugify(productName)}`] : []),
    ...(vendorName ? [`vendor:${slugify(vendorName)}`] : []),
  ];

  const retainContent = `${title}. ${summary}${vendorName ? ` Vendor: ${vendorName}.` : ''}${
    productName ? ` Product: ${productName}.` : ''
  }`;

  const cfg = getHindsightConfig();
  let syncStatus = 'not_configured';
  let syncError = '';
  let lastSyncedAt = null;
  let hindsightResult = { ok: false, notConfigured: !cfg.configured, bankId, documentId };

  if (cfg.configured) {
    hindsightResult = await retainToHindsight({
      bankId,
      content: retainContent,
      context,
      metadata: {
        company,
        scope: effectiveScope,
        memoryType,
        memoryKey: memoryKey || documentId,
        vendorName: vendorName || '',
        productName: productName || '',
        userId: createdBy ? String(createdBy) : 'system',
      },
      documentId,
      tags,
      updateMode: 'replace',
      timestamp: new Date(),
      company,
      scope: effectiveScope,
    });

    if (hindsightResult.ok) {
      syncStatus = 'synced';
      lastSyncedAt = new Date();
    } else {
      syncStatus = 'fallback_only';
      syncError = hindsightResult.error || 'Failed to sync with Hindsight API';
    }
  }

  // Upsert by (company, createdBy, hindsightDocumentId) when memoryKey is used to avoid duplicate rows
  let record;
  if (keyToSupersede) {
    record = await AgentMemory.create({
      company,
      scope: effectiveScope,
      memoryKey: keyToSupersede,
      memoryType,
      vendor,
      vendorName,
      category,
      productName,
      title,
      summary,
      structuredData,
      confidence,
      sourceMission,
      createdBy,
      hindsightBankId: bankId,
      hindsightDocumentId: documentId,
      syncStatus,
      syncError,
      lastSyncedAt,
      isActive: true,
    });
  } else {
    record = await AgentMemory.findOneAndUpdate(
      {
        company,
        scope: effectiveScope,
        createdBy: createdBy || null,
        hindsightDocumentId: documentId,
        isActive: true,
      },
      {
        $set: {
          memoryType,
          vendor,
          vendorName,
          category,
          productName,
          title,
          summary,
          structuredData,
          confidence,
          sourceMission,
          hindsightBankId: bankId,
          syncStatus,
          syncError,
          lastSyncedAt,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  return {
    record,
    hindsightSynced: Boolean(hindsightResult.ok),
    hindsightResult,
    warning:
      cfg.configured && !hindsightResult.ok
        ? `Saved locally in MongoDB fallback, but Hindsight retain failed (${hindsightResult.error}).`
        : null,
  };
};

// Backwards-compatible wrapper returning Mongoose doc
const storeBusinessMemory = async (opts) => {
  const { record } = await retainMemoryWithStatus(opts);
  return record;
};

const listMemories = async ({ company = 'NexaTech Manufacturing', userId = null, memoryType = '', scope = 'all' } = {}) => {
  const filter = buildMongoScopeFilter({ company, userId, scope });
  if (memoryType && memoryType !== 'All') filter.memoryType = memoryType;
  return AgentMemory.find(filter)
    .populate('vendor', 'companyName businessCategory status')
    .populate('sourceMission', 'missionCode objective')
    .sort({ updatedAt: -1, createdAt: -1 })
    .limit(100)
    .lean();
};

const deleteMemoryRecord = async ({ id, user }) => {
  const company = user?.company || 'NexaTech Manufacturing';
  const mem = await AgentMemory.findOne({ _id: id, company });
  if (!mem) {
    const err = new Error('Memory record not found.');
    err.statusCode = 404;
    throw err;
  }

  // Enforce ownership for private user-scoped memories
  if (mem.scope === 'user' && mem.createdBy && String(mem.createdBy) !== String(user?._id)) {
    const err = new Error('Access denied: cannot delete another user private memory.');
    err.statusCode = 403;
    throw err;
  }

  let hindsightDelete = { ok: false, skipped: true };
  if (mem.hindsightBankId && mem.hindsightDocumentId) {
    hindsightDelete = await deleteBankDocument({
      bankId: mem.hindsightBankId,
      documentId: mem.hindsightDocumentId,
    });
  }

  mem.isActive = false;
  await mem.save();

  return {
    deleted: true,
    id: mem._id,
    hindsightDeleted: Boolean(hindsightDelete.ok),
    hindsightDelete,
  };
};

const getMemorySystemStatus = async (user) => {
  const health = await checkHindsightHealth();
  const bankId = user ? buildUserBankId({ company: user.company, userId: user._id, scope: 'user' }) : null;
  const orgBankId = user ? buildUserBankId({ company: user.company, scope: 'organization' }) : null;
  return {
    ...health,
    userBankId: bankId,
    organizationBankId: orgBankId,
  };
};

module.exports = {
  retrieveRelevantMemory,
  recallMemoriesWithContext,
  storeBusinessMemory,
  retainMemoryWithStatus,
  listMemories,
  deleteMemoryRecord,
  getMemorySystemStatus,
};
