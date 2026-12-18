/**
 * Deterministic VendorIQ Recommendation & Scoring Engine.
 * Formula:
 * Final Score = (Price Score * 0.30) + (Delivery Score * 0.25) + (Quality Score * 0.25) + (Reliability Score * 0.20)
 * Never delegates numeric scoring to an LLM.
 */

const DEFAULT_WEIGHTS = {
  price: 0.30,
  delivery: 0.25,
  quality: 0.25,
  reliability: 0.20,
};

const clampScore = (val) => Math.max(0, Math.min(100, Math.round(val)));

const scoreQuotationCandidates = (rawQuotations, customWeights = DEFAULT_WEIGHTS) => {
  const quotations = (rawQuotations || []).filter((q) => q.status !== 'Pending' && Number(q.unitPrice) > 0);
  if (!quotations || quotations.length === 0) {
    return {
      ranked: [],
      bestOption: null,
      cheapestOption: null,
      fastestOption: null,
      potentialSavings: 0,
      savingsVsHighest: 0,
      explanation: 'No quotations available for comparison.',
    };
  }

  const wSum =
    (customWeights.price ?? 0.3) +
    (customWeights.delivery ?? 0.25) +
    (customWeights.quality ?? 0.25) +
    (customWeights.reliability ?? 0.2);

  const weights = {
    price: (customWeights.price ?? 0.3) / (wSum || 1),
    delivery: (customWeights.delivery ?? 0.25) / (wSum || 1),
    quality: (customWeights.quality ?? 0.25) / (wSum || 1),
    reliability: (customWeights.reliability ?? 0.2) / (wSum || 1),
  };

  const validPrices = quotations.map((q) => Number(q.unitPrice)).filter((p) => p > 0);
  const minPrice = validPrices.length ? Math.min(...validPrices) : 1;
  const maxPrice = validPrices.length ? Math.max(...validPrices) : minPrice;

  const validDays = quotations.map((q) => Number(q.deliveryDays)).filter((d) => d > 0);
  const minDays = validDays.length ? Math.min(...validDays) : 1;

  const scored = quotations.map((q) => {
    const vendor = q.vendor || {};
    const unitPrice = Number(q.unitPrice) || 0;
    const deliveryDays = Number(q.deliveryDays) || 7;
    const warrantyMonths = Number(q.warrantyMonths ?? 12);

    // 1. Price Score (0-100): lowest price = 100, others scale proportionally
    const priceScore =
      unitPrice > 0
        ? clampScore((minPrice / unitPrice) * 100)
        : 50;

    // 2. Delivery Score (0-100): 55% quoted lead time competitiveness + 45% historical vendor delivery rating
    const leadTimeRatioScore = clampScore((minDays / Math.max(1, deliveryDays)) * 100);
    const historicalDelivery = Number(vendor.deliveryRating ?? 75);
    const deliveryScore = clampScore(leadTimeRatioScore * 0.55 + historicalDelivery * 0.45);

    // 3. Quality Score (0-100): vendor quality rating + small warranty adjustment
    const baseQuality = Number(vendor.qualityRating ?? 75);
    const warrantyAdj = warrantyMonths >= 24 ? 4 : warrantyMonths === 0 ? -6 : 0;
    const qualityScore = clampScore(baseQuality + warrantyAdj);

    // 4. Reliability Score (0-100): vendor reliability rating - status/doc penalties
    const baseReliability = Number(vendor.reliabilityRating ?? 75);
    let reliabilityPenalty = 0;
    if (vendor.status === 'Probation') reliabilityPenalty += 12;
    if (vendor.status === 'Inactive' || vendor.status === 'Blacklisted') reliabilityPenalty += 35;
    if (vendor.documentsComplete === false) reliabilityPenalty += 5;
    const reliabilityScore = clampScore(baseReliability - reliabilityPenalty);

    const finalScore = Number(
      (
        priceScore * weights.price +
        deliveryScore * weights.delivery +
        qualityScore * weights.quality +
        reliabilityScore * weights.reliability
      ).toFixed(1)
    );

    const strengths = [];
    const weaknesses = [];

    if (priceScore >= 95) strengths.push('Most competitive pricing');
    else if (priceScore < 75) weaknesses.push('Higher unit cost compared to lowest bid');

    if (deliveryScore >= 85) strengths.push('Fast & reliable delivery track record');
    else if (deliveryScore < 70) weaknesses.push('Slow delivery timeline or past delivery delays');

    if (qualityScore >= 88) strengths.push('High verified product quality & warranty');
    else if (qualityScore < 75) weaknesses.push('Below-benchmark quality rating');

    if (reliabilityScore >= 88) strengths.push('Strong supplier reliability & compliance');
    else if (reliabilityScore < 75) weaknesses.push('Elevated reliability or compliance concern');

    if (Array.isArray(q.missingFields) && q.missingFields.length > 0) {
      weaknesses.push(`Missing quotation fields: ${q.missingFields.join(', ')}`);
    }

    return {
      quotationId: q._id,
      quotationNumber: q.quotationNumber,
      vendorId: vendor._id || q.vendor,
      vendorName: vendor.companyName || vendor.vendorName || 'Unknown Vendor',
      contactName: vendor.vendorName || '',
      vendorStatus: vendor.status || 'Active',
      productName: q.productName,
      category: q.category,
      specifications: q.specifications || '',
      quantity: q.quantity,
      unitPrice,
      taxPercent: q.taxPercent ?? 18,
      totalAmount: q.totalAmount,
      deliveryDays,
      warrantyMonths,
      paymentTerms: q.paymentTerms,
      missingFields: q.missingFields || [],
      recommendationDecision: q.recommendationDecision || { status: 'None' },
      scores: {
        priceScore,
        deliveryScore,
        qualityScore,
        reliabilityScore,
        finalScore,
      },
      strengths,
      weaknesses,
    };
  });

  scored.sort((a, b) => b.scores.finalScore - a.scores.finalScore);

  const bestOption = scored[0];
  const cheapestOption = [...scored].sort((a, b) => a.unitPrice - b.unitPrice)[0];
  const fastestOption = [...scored].sort((a, b) => a.deliveryDays - b.deliveryDays)[0];

  const avgTotal =
    scored.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0) / scored.length;
  const maxTotal = Math.max(...scored.map((item) => Number(item.totalAmount || 0)));

  const potentialSavings = Math.max(0, Math.round(avgTotal - Number(bestOption.totalAmount || 0)));
  const savingsVsHighest = Math.max(0, Math.round(maxTotal - Number(bestOption.totalAmount || 0)));

  // Build transparent explainable AI summary
  let explanation = `${bestOption.vendorName} is recommended with an overall VendorIQ score of ${bestOption.scores.finalScore}/100, offering `;
  const topDrivers = [];
  if (bestOption.scores.priceScore >= 85) topDrivers.push('competitive pricing');
  if (bestOption.scores.deliveryScore >= 85) topDrivers.push('strong delivery performance');
  if (bestOption.scores.qualityScore >= 85) topDrivers.push('high product quality');
  if (bestOption.scores.reliabilityScore >= 85) topDrivers.push('proven supplier reliability');
  explanation += (topDrivers.length ? topDrivers.join(', ') : 'balanced procurement value') + '.';

  if (cheapestOption && String(cheapestOption.vendorId) !== String(bestOption.vendorId)) {
    const gaps = [];
    if (cheapestOption.scores.deliveryScore < bestOption.scores.deliveryScore - 8) {
      gaps.push(`delivery reliability (${cheapestOption.scores.deliveryScore}/100 vs ${bestOption.scores.deliveryScore}/100)`);
    }
    if (cheapestOption.scores.qualityScore < bestOption.scores.qualityScore - 8) {
      gaps.push(`product quality (${cheapestOption.scores.qualityScore}/100 vs ${bestOption.scores.qualityScore}/100)`);
    }
    explanation += ` Although ${cheapestOption.vendorName} offers a lower unit price (₹${cheapestOption.unitPrice.toLocaleString(
      'en-IN'
    )} vs ₹${bestOption.unitPrice.toLocaleString('en-IN')}), its ${
      gaps.length ? gaps.join(' and ') : 'overall composite performance'
    } is significantly lower.`;
  } else if (maxPrice > minPrice) {
    explanation += ` Selecting ${bestOption.vendorName} saves ₹${savingsVsHighest.toLocaleString(
      'en-IN'
    )} compared to the highest quotation while maintaining top operational scores.`;
  }

  return {
    weights,
    ranked: scored,
    bestOption,
    cheapestOption,
    fastestOption,
    potentialSavings,
    savingsVsHighest,
    explanation,
  };
};

module.exports = {
  DEFAULT_WEIGHTS,
  scoreQuotationCandidates,
};
