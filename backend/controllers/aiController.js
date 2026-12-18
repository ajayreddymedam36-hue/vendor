const { handleProcurementQuery } = require('../services/aiAssistantService');
const { generateNegotiationDraft, saveNegotiationRecord } = require('../services/negotiationService');
const { isLlmConfigured } = require('../services/llmService');
const { getMemorySystemStatus } = require('../services/agentMemoryService');
const NegotiationHistory = require('../models/NegotiationHistory');

const queryAssistant = async (req, res, next) => {
  try {
    const { question } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a procurement question.',
      });
    }

    const result = await handleProcurementQuery(question, req.user);
    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const generateNegotiation = async (req, res, next) => {
  try {
    const { vendorId, quotationId, productName, currentPrice, targetPrice, previousPrice, tone } = req.body;
    if (!vendorId) {
      return res.status(400).json({ success: false, message: 'Vendor selection is required.' });
    }

    const draft = await generateNegotiationDraft({
      vendorId,
      quotationId,
      productName,
      currentPrice,
      targetPrice,
      previousPrice,
      tone,
    });

    res.json({ success: true, data: draft });
  } catch (error) {
    next(error);
  }
};

const saveNegotiation = async (req, res, next) => {
  try {
    const record = await saveNegotiationRecord(req.body, req.user._id);
    const populated = await NegotiationHistory.findById(record._id)
      .populate('vendor', 'companyName vendorName email')
      .lean();

    res.status(201).json({
      success: true,
      data: populated,
      message: record.confirmedByUser
        ? 'Negotiation message confirmed and logged in history.'
        : 'Negotiation draft saved to history.',
    });
  } catch (error) {
    next(error);
  }
};

const getNegotiationHistory = async (req, res, next) => {
  try {
    const history = await NegotiationHistory.find()
      .populate('vendor', 'companyName vendorName email')
      .populate('quotation', 'quotationNumber productName')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: history });
  } catch (error) {
    next(error);
  }
};

const getAiStatus = async (req, res) => {
  const provider = isLlmConfigured();
  const memoryStatus = await getMemorySystemStatus(req.user);
  res.json({
    success: true,
    data: {
      llmConfigured: Boolean(provider),
      provider: provider || 'deterministic-demo',
      memoryStatus,
      note: provider
        ? `Connected to ${provider.toUpperCase()} API (server-side env). All scoring & risk metrics remain 100% deterministic.`
        : 'Running in Deterministic Demo Intelligence Mode (no external LLM API key required). All calculations use real MongoDB records.',
    },
  });
};

module.exports = {
  queryAssistant,
  generateNegotiation,
  saveNegotiation,
  getNegotiationHistory,
  getAiStatus,
};
