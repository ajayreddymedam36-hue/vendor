const AgentMemory = require('../models/AgentMemory');

const retrieveRelevantMemory = async ({
  company = 'NexaTech Manufacturing',
  productKeyword = '',
  vendorIds = [],
  category = '',
  limit = 8,
} = {}) => {
  const filter = { company, isActive: true };
  const memories = await AgentMemory.find(filter)
    .populate('vendor', 'companyName businessCategory status')
    .sort({ confidence: -1, createdAt: -1 })
    .limit(30)
    .lean();

  const kw = (productKeyword || '').toLowerCase();
  const vSet = new Set((vendorIds || []).map((id) => String(id)));

  const scored = memories.map((m) => {
    let relevance = 1;
    if (kw && (`${m.productName} ${m.title} ${m.summary}`.toLowerCase().includes(kw))) {
      relevance += 4;
    }
    if (m.vendor && vSet.has(String(m.vendor._id || m.vendor))) {
      relevance += 3;
    }
    if (category && m.category === category) {
      relevance += 2;
    }
    return { ...m, relevance };
  });

  scored.sort((a, b) => b.relevance - a.relevance);
  return scored.slice(0, limit);
};

const storeBusinessMemory = async ({
  company = 'NexaTech Manufacturing',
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
}) => {
  return AgentMemory.create({
    company,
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
    isActive: true,
  });
};

const listMemories = async ({ company = 'NexaTech Manufacturing', memoryType = '' } = {}) => {
  const filter = { company, isActive: true };
  if (memoryType && memoryType !== 'All') filter.memoryType = memoryType;
  return AgentMemory.find(filter)
    .populate('vendor', 'companyName businessCategory status')
    .populate('sourceMission', 'missionCode objective')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
};

module.exports = {
  retrieveRelevantMemory,
  storeBusinessMemory,
  listMemories,
};
