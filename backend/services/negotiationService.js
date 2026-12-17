const Vendor = require('../models/Vendor');
const Quotation = require('../models/Quotation');
const NegotiationHistory = require('../models/NegotiationHistory');
const { generateLlmResponse } = require('./llmService');

const generateNegotiationDraft = async ({
  vendorId,
  quotationId = null,
  productName = '',
  currentPrice,
  targetPrice,
  previousPrice = null,
  tone = 'Collaborative',
}) => {
  const vendor = await Vendor.findById(vendorId).lean();
  if (!vendor) {
    throw new Error('Vendor not found.');
  }

  let quotation = null;
  if (quotationId) {
    quotation = await Quotation.findById(quotationId).lean();
  }

  const pastQuotes = await Quotation.find({ vendor: vendorId }).sort({ createdAt: -1 }).limit(5).lean();
  const effectiveProduct = productName || quotation?.productName || vendor.productsSupplied?.[0] || 'supplied items';
  const effectiveCurrent = Number(currentPrice ?? quotation?.unitPrice ?? 0);
  const effectiveTarget = Number(targetPrice ?? Math.round(effectiveCurrent * 0.92));

  let effectivePrev = previousPrice != null && previousPrice !== '' ? Number(previousPrice) : null;
  if (effectivePrev == null && pastQuotes.length >= 2) {
    const older = pastQuotes.find((q) => String(q._id) !== String(quotation?._id) && q.productName === effectiveProduct);
    if (older) effectivePrev = older.unitPrice;
  }

  const discountPct =
    effectiveCurrent > 0 ? (((effectiveCurrent - effectiveTarget) / effectiveCurrent) * 100).toFixed(1) : '0.0';

  const prevClause =
    effectivePrev != null
      ? ` We also noted that our earlier quotation for ${effectiveProduct} was priced at ₹${effectivePrev.toLocaleString(
          'en-IN'
        )} per unit.`
      : '';

  let deterministicDraft = '';
  if (tone === 'Firm & Data-Driven') {
    deterministicDraft = `Dear ${vendor.vendorName},

Thank you for submitting your quotation${quotation?.quotationNumber ? ` (${quotation.quotationNumber})` : ''} for ${effectiveProduct} at ₹${effectiveCurrent.toLocaleString(
      'en-IN'
    )} per unit.

After benchmarking comparable supplier bids and reviewing our current procurement budget at NexaTech Manufacturing, the quoted rate is ${discountPct}% above our target benchmark of ₹${effectiveTarget.toLocaleString(
      'en-IN'
    )} per unit.${prevClause}

To proceed with ${vendor.companyName} for this order${quotation?.quantity ? ` (${quotation.quantity} units)` : ''}, we kindly request a revised quotation aligned closer to ₹${effectiveTarget.toLocaleString(
      'en-IN'
    )} per unit while maintaining the agreed ${quotation?.deliveryDays || 7}-day delivery schedule.

Please share your revised commercial offer at your earliest convenience.

Best regards,
Procurement Team
NexaTech Manufacturing`;
  } else if (tone === 'Long-Term Partnership') {
    deterministicDraft = `Dear ${vendor.vendorName},

We truly value the ongoing partnership between NexaTech Manufacturing and ${vendor.companyName}, and we appreciate your recent quotation for ${effectiveProduct} at ₹${effectiveCurrent.toLocaleString(
      'en-IN'
    )} per unit.${prevClause}

As we plan our upcoming multi-quarter procurement schedule, we are consolidating order volumes with trusted partners. If you can optimize the unit price toward our target of ₹${effectiveTarget.toLocaleString(
      'en-IN'
    )} per unit (a ${discountPct}% adjustment), we would be glad to prioritize ${vendor.companyName} for recurring quarterly commitments.

We look forward to your best revised proposal and continuing a mutually beneficial relationship.

Warm regards,
Procurement Team
NexaTech Manufacturing`;
  } else {
    deterministicDraft = `Dear ${vendor.vendorName},

Thank you for sharing your quotation${quotation?.quotationNumber ? ` (${quotation.quotationNumber})` : ''} for ${effectiveProduct} at ₹${effectiveCurrent.toLocaleString(
      'en-IN'
    )} per unit.${prevClause}

After reviewing comparable market offers and our purchasing requirements at NexaTech Manufacturing, we would appreciate it if you could reconsider the proposed pricing toward ₹${effectiveTarget.toLocaleString(
      'en-IN'
    )} per unit (${discountPct}% reduction) and provide your most competitive offer.

We value your quality and service standards and look forward to building a long-term business relationship.

Best regards,
Procurement Team
NexaTech Manufacturing`;
  }

  let finalMessage = deterministicDraft;
  let mode = 'deterministic-template';

  const llmRes = await generateLlmResponse({
    systemPrompt:
      'You are a senior procurement negotiation specialist. Refine the provided negotiation email keeping every number (INR prices, product name, vendor name, quotation number) exact. Keep it concise, polite, and business-ready.',
    userPrompt: `Tone: ${tone}\nDraft:\n${deterministicDraft}`,
  });

  if (llmRes.available && llmRes.content) {
    finalMessage = llmRes.content;
    mode = `llm-${llmRes.provider}`;
  }

  return {
    vendor,
    quotation,
    productName: effectiveProduct,
    currentPrice: effectiveCurrent,
    targetPrice: effectiveTarget,
    previousPrice: effectivePrev,
    discountPercent: Number(discountPct),
    tone,
    generatedMessage: finalMessage,
    mode,
  };
};

const saveNegotiationRecord = async (payload, userId) => {
  return NegotiationHistory.create({
    vendor: payload.vendorId,
    quotation: payload.quotationId || null,
    productName: payload.productName || '',
    currentPrice: payload.currentPrice,
    targetPrice: payload.targetPrice,
    previousPrice: payload.previousPrice ?? null,
    tone: payload.tone || 'Collaborative',
    generatedMessage: payload.generatedMessage,
    finalMessage: payload.finalMessage || payload.generatedMessage,
    status: payload.confirmedByUser ? 'Confirmed & Sent' : 'Saved',
    confirmedByUser: Boolean(payload.confirmedByUser),
    sentAt: payload.confirmedByUser ? new Date() : null,
    createdBy: userId,
    isDemoData: false,
  });
};

module.exports = {
  generateNegotiationDraft,
  saveNegotiationRecord,
};
