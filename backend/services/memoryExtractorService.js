const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  twelve: 12,
  twenty: 20,
  thirty: 30,
};

const KNOWN_BRANDS = ['Dell', 'HP', 'Lenovo', 'Apple', 'Asus', 'Acer', 'Samsung', 'LG', 'Cisco', 'Logitech', 'Epson', 'Canon'];

const KNOWN_PRODUCTS = [
  ['laptop', 'laptops'],
  ['desktop', 'desktops'],
  ['monitor', 'monitors'],
  ['printer', 'printers'],
  ['pcb', 'PCB assemblies'],
  ['controller', 'industrial controllers'],
  ['fastener', 'fasteners'],
  ['steel', 'steel materials'],
  ['carton', 'packaging cartons'],
  ['box', 'packaging boxes'],
  ['freight', 'logistics freight'],
  ['router', 'networking equipment'],
];

const parseInrAmount = (raw = '') => {
  const num = Number(String(raw).replace(/[,₹\s]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : null;
};

const slugify = (val = '') =>
  String(val)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

const isTransientChatter = (text = '') => {
  const trimmed = text.trim().toLowerCase();
  if (!trimmed || trimmed.length < 10) return true;
  if (/^(hi|hello|hey|thanks|thank you|ok|okay|good morning|good evening|bye|test)[!.\s]*$/i.test(trimmed)) {
    return true;
  }
  return false;
};

const detectProduct = (lower = '') => {
  for (const [needle, label] of KNOWN_PRODUCTS) {
    if (lower.includes(needle)) return { key: needle, label };
  }
  return null;
};

const extractWarrantyYears = (text = '') => {
  const numMatch = text.match(/(?:minimum\s+|at\s+least\s+)?(\d{1,2})\s*[-\s]?(?:year|years|yr|yrs)\s*warranty/i);
  if (numMatch) return Number(numMatch[1]);

  const monthMatch = text.match(/(?:minimum\s+|at\s+least\s+)?(\d{1,2})\s*[-\s]?(?:month|months|m)\s*warranty/i);
  if (monthMatch) return Number((Number(monthMatch[1]) / 12).toFixed(1));

  const wordMatch = text.match(
    /(?:minimum\s+|at\s+least\s+)?\b(one|two|three|four|five|six)\b[-\s]+(?:year|years|yr|yrs)\s*warranty/i
  );
  if (wordMatch) return NUMBER_WORDS[wordMatch[1].toLowerCase()] || null;

  return null;
};

const extractBudgetUpdateOrValue = (text = '') => {
  // Handle explicit updates like "increased from ₹50,000 to ₹65,000" or "changed from 50000 to 65000"
  const changeMatch = text.match(
    /(?:budget|limit|cap|price\s*limit)[^.\n]{0,60}?(?:from\s+(?:₹|rs\.?|inr)?\s*([\d,]+)\s+to\s+(?:₹|rs\.?|inr)?\s*([\d,]+)|to\s+(?:₹|rs\.?|inr)?\s*([\d,]+))/i
  );
  if (changeMatch) {
    const newVal = parseInrAmount(changeMatch[2] || changeMatch[3]);
    const oldVal = parseInrAmount(changeMatch[1]);
    if (newVal) {
      return { budgetInr: newVal, supersededBudgetInr: oldVal, isUpdate: true };
    }
  }

  const staticMatch = text.match(
    /(?:budget|max(?:imum)?\s+price|price\s+cap|under|within)\s*(?:is|of|:|=)?\s*(?:₹|rs\.?|inr)\s*([\d,]+)/i
  );
  if (staticMatch) {
    const val = parseInrAmount(staticMatch[1]);
    if (val) return { budgetInr: val, supersededBudgetInr: null, isUpdate: false };
  }

  return null;
};

const extractVendorSelectionOrPreference = (text = '', knownVendors = []) => {
  const lower = text.toLowerCase();

  // Check if user explicitly asks a recall question rather than stating a selection
  if (/^(which|what|who|did i|have i)\b/i.test(text.trim()) && /\?$/.test(text.trim())) {
    return null;
  }

  // Pattern 1: "I selected <Vendor Name> because <reason>" or "We chose <Vendor Name> for <reason>"
  const selectionMatch = text.match(
    /(?:i|we)\s+(?:selected|chose|picked|approved|finalized|awarded)\s+([A-Z][A-Za-z0-9&.\-\s]{2,50}?)(?:\s+(?:because|since|as|due to|for)\s+([^.!?\n]+))?(?:[.!?\n]|$)/i
  );
  if (selectionMatch) {
    const rawVendor = selectionMatch[1].trim().replace(/\s+(?:for|because|since|as)$/i, '');
    const reason = (selectionMatch[2] || '').trim();
    return {
      action: 'selected',
      vendorName: rawVendor,
      reason: reason || 'recorded by procurement user',
    };
  }

  // Pattern 2: "I prefer <Vendor Name>" (when matched against known DB vendors or explicit vendor/company suffix)
  const prefMatch = text.match(
    /(?:i|we)\s+(?:prefer|favor|like|trust)\s+([A-Z][A-Za-z0-9&.\-\s]{2,50}?)(?:\s+(?:because|since|for|with)\s+([^.!?\n]+))?(?:[.!?\n]|$)/i
  );
  if (prefMatch) {
    const candidate = prefMatch[1].trim();
    const matchesKnownVendor = knownVendors.some((v) =>
      (v.companyName || '').toLowerCase().includes(candidate.toLowerCase()) ||
      candidate.toLowerCase().includes((v.companyName || '').toLowerCase())
    );
    const hasCompanySuffix = /\b(technologies|tech|systems|microsystems|supplies|electronics|industries|corp|ltd|pvt|fasteners|logistics|packaging)\b/i.test(
      candidate
    );
    if (matchesKnownVendor || hasCompanySuffix) {
      return {
        action: 'preferred',
        vendorName: candidate,
        reason: (prefMatch[2] || '').trim(),
      };
    }
  }

  // Also detect match with known DB vendors when decision verbs appear
  if (/(prefer|selected|chose|stick with|use)\b/.test(lower)) {
    const matched = knownVendors.find((v) => lower.includes((v.companyName || '').toLowerCase()));
    if (matched) {
      const reasonMatch = text.match(/(?:because|since|due to|as)\s+([^.!?\n]+)/i);
      return {
        action: lower.includes('selected') || lower.includes('chose') ? 'selected' : 'preferred',
        vendorName: matched.companyName,
        vendorId: matched._id,
        reason: reasonMatch ? reasonMatch[1].trim() : '',
      };
    }
  }

  return null;
};

/**
 * Selectively extract durable, non-trivial procurement memories from a user utterance.
 * Returns [] for small talk or pure read queries with no preference/decision statements.
 */
const extractSelectiveMemories = (text = '', { knownVendors = [] } = {}) => {
  if (isTransientChatter(text)) return [];
  const lower = text.toLowerCase();
  const candidates = [];

  const product = detectProduct(lower);
  const matchedBrands = KNOWN_BRANDS.filter((b) => new RegExp(`\\b${b}\\b`, 'i').test(text));
  const minWarrantyYears = extractWarrantyYears(text);
  const budgetInfo = extractBudgetUpdateOrValue(text);
  const vendorSelection = extractVendorSelectionOrPreference(text, knownVendors);

  const deliveryMatch = text.match(/(?:delivery|deliver|lead\s*time)\s*(?:within|under|in|<=)?\s*(\d{1,2})\s*(?:days?|d)\b/i);
  const maxDeliveryDays = deliveryMatch ? Number(deliveryMatch[1]) : null;

  // 1. Product + Brand + Warranty requirement/preference
  const statesPreference = /\b(prefer|require|need|must have|want|minimum|at least|only buy)\b/i.test(text);
  if ((matchedBrands.length > 0 || minWarrantyYears || maxDeliveryDays) && (statesPreference || product)) {
    const parts = [];
    if (matchedBrands.length > 0) parts.push(`Preferred brand: ${matchedBrands.join(', ')}`);
    if (product) parts.push(`Product category: ${product.label}`);
    if (minWarrantyYears) parts.push(`Minimum warranty: ${minWarrantyYears} year(s)`);
    if (maxDeliveryDays) parts.push(`Maximum delivery timeline: ${maxDeliveryDays} days`);

    const memoryKey = `pref_product_${product ? product.key : 'general'}`;
    candidates.push({
      memoryKey,
      memoryType: matchedBrands.length ? 'vendor_preference' : 'product_requirement',
      scope: 'user',
      productName: product ? product.label : '',
      title: `${product ? `${product.label} ` : ''}Preference: ${[
        matchedBrands.join('/'),
        minWarrantyYears ? `${minWarrantyYears}yr warranty` : '',
        maxDeliveryDays ? `<=${maxDeliveryDays}d delivery` : '',
      ]
        .filter(Boolean)
        .join(' · ')}`.trim(),
      summary: `User procurement requirement — ${parts.join('. ')}.`,
      structuredData: {
        preferredBrands: matchedBrands,
        productKeyword: product ? product.key : '',
        minWarrantyYears: minWarrantyYears || null,
        maxDeliveryDays: maxDeliveryDays || null,
      },
      confidence: 95,
      supersedeKey: memoryKey,
    });
  }

  // 2. Budget constraint / update
  if (budgetInfo?.budgetInr) {
    const formattedBudget = `₹${budgetInfo.budgetInr.toLocaleString('en-IN')}`;
    const memoryKey = `pref_budget_${product ? product.key : 'general'}`;
    candidates.push({
      memoryKey,
      memoryType: 'budget_constraint',
      scope: 'user',
      productName: product ? product.label : '',
      title: `Active Budget Limit: ${formattedBudget}${product ? ` (${product.label})` : ''}`,
      summary: `Current active procurement budget is ${formattedBudget} per unit${
        product ? ` for ${product.label}` : ''
      }. Any previous budget ceiling has been replaced by ${formattedBudget}.`,
      structuredData: {
        budgetInr: budgetInfo.budgetInr,
        supersededBudgetInr: budgetInfo.supersededBudgetInr || null,
        productKeyword: product ? product.key : '',
        isBudgetPreference: true,
        updatedAtIso: new Date().toISOString(),
      },
      confidence: 96,
      supersedeKey: memoryKey,
    });
  }

  // 3. Vendor selection / decision with reason
  if (vendorSelection) {
    const isSelected = vendorSelection.action === 'selected';
    const vendorSlug = slugify(vendorSelection.vendorName);
    const memoryKey = isSelected ? `decision_vendor_selected_${vendorSlug}` : `pref_vendor_${vendorSlug}`;
    const matchedVendor = knownVendors.find(
      (v) =>
        (v.companyName || '').toLowerCase() === vendorSelection.vendorName.toLowerCase() ||
        (v.companyName || '').toLowerCase().includes(vendorSelection.vendorName.toLowerCase())
    );

    candidates.push({
      memoryKey,
      memoryType: isSelected ? 'procurement_decision' : 'vendor_preference',
      scope: 'user',
      vendor: matchedVendor?._id || vendorSelection.vendorId || null,
      vendorName: matchedVendor?.companyName || vendorSelection.vendorName,
      productName: product ? product.label : '',
      title: `${isSelected ? 'Selected' : 'Preferred'} Vendor: ${matchedVendor?.companyName || vendorSelection.vendorName}`,
      summary: `User ${isSelected ? 'previously selected' : 'prefers'} ${
        matchedVendor?.companyName || vendorSelection.vendorName
      }${vendorSelection.reason ? ` because ${vendorSelection.reason}` : ''}.`,
      structuredData: {
        action: vendorSelection.action,
        vendorName: matchedVendor?.companyName || vendorSelection.vendorName,
        reason: vendorSelection.reason || '',
        selectedAtIso: new Date().toISOString(),
      },
      confidence: 94,
      supersedeKey: memoryKey,
    });
  }

  return candidates;
};

/**
 * Parse recalled Hindsight/MongoDB memories into structured actionable constraints
 * that deterministic scoring, filtering, and response generation can use directly.
 */
const parseRecalledHints = (memories = []) => {
  const preferredBrands = new Set();
  let minWarrantyYears = null;
  let maxDeliveryDays = null;
  let activeBudgetInr = null;
  let budgetUpdatedAt = 0;
  const vendorSelections = [];
  const preferredVendors = [];

  for (const m of memories) {
    const sd = m.structuredData || {};
    const text = `${m.title || ''} ${m.summary || ''} ${m.text || ''}`;

    // Brands
    if (Array.isArray(sd.preferredBrands)) {
      sd.preferredBrands.forEach((b) => preferredBrands.add(b));
    }
    for (const b of KNOWN_BRANDS) {
      if (new RegExp(`\\bprefer(?:s|red)?\\s+${b}\\b|\\bbrand:\\s*${b}\\b|\\b${b}\\s+laptops?\\b`, 'i').test(text)) {
        preferredBrands.add(b);
      }
    }

    // Warranty
    const w = sd.minWarrantyYears || extractWarrantyYears(text);
    if (w && (!minWarrantyYears || w > minWarrantyYears)) {
      minWarrantyYears = w;
    }

    // Delivery
    if (sd.maxDeliveryDays && (!maxDeliveryDays || sd.maxDeliveryDays < maxDeliveryDays)) {
      maxDeliveryDays = sd.maxDeliveryDays;
    }

    // Active Budget (pick most recent)
    const memTime = new Date(m.updatedAt || m.createdAt || m.mentioned_at || 0).getTime();
    if (sd.budgetInr && memTime >= budgetUpdatedAt) {
      activeBudgetInr = Number(sd.budgetInr);
      budgetUpdatedAt = memTime;
    } else if (!sd.budgetInr && /budget/i.test(text) && !/superseded|previously/i.test(text)) {
      const mAmt = text.match(/₹\s*([\d,]+)/);
      if (mAmt && memTime >= budgetUpdatedAt) {
        const parsed = parseInrAmount(mAmt[1]);
        if (parsed) {
          activeBudgetInr = parsed;
          budgetUpdatedAt = memTime;
        }
      }
    }

    // Vendor selections
    if (sd.action === 'selected' && sd.vendorName) {
      vendorSelections.push({
        vendorName: sd.vendorName,
        reason: sd.reason || '',
        summary: m.summary || m.text,
        source: m.source || 'hindsight',
      });
    } else if (/(?:previously\s+selected|user\s+selected|user\s+chose|selected|chose)\s+([A-Z][A-Za-z0-9&.\-\s]+?)(?:\s+(?:because|due\s+to|since|for)\s+([^.\n]+))?(?:[.\n]|$)/i.test(text)) {
      const sel = text.match(/(?:previously\s+selected|user\s+selected|user\s+chose|selected|chose)\s+([A-Z][A-Za-z0-9&.\-\s]+?)(?:\s+(?:because|due\s+to|since|for)\s+([^.\n]+))?(?:[.\n]|$)/i);
      if (sel) {
        vendorSelections.push({
          vendorName: sel[1].trim(),
          reason: sel[2] ? sel[2].trim() : '',
          summary: m.summary || m.text,
          source: m.source || 'hindsight',
        });
      }
    }

    if (sd.action === 'preferred' && sd.vendorName) {
      preferredVendors.push(sd.vendorName);
    }
  }

  return {
    preferredBrands: Array.from(preferredBrands),
    minWarrantyYears,
    maxDeliveryDays,
    activeBudgetInr,
    vendorSelections,
    preferredVendors: Array.from(new Set(preferredVendors)),
  };
};

module.exports = {
  extractSelectiveMemories,
  parseRecalledHints,
  isTransientChatter,
  slugify,
};
