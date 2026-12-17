const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const pdfParse = require('pdf-parse');
const PDFDocument = require('pdfkit');
const { generateLlmResponse } = require('./llmService');

const inferCategory = (text = '') => {
  const t = text.toLowerCase();
  if (/laptop|server|pcb|sensor|microcontroller|monitor|router|ups|electronic/.test(t)) {
    return 'Electronics';
  }
  if (/steel|aluminum|copper|polymer|resin|sheet|alloy|fastener|bolt|raw/.test(t)) {
    return 'Raw Materials';
  }
  if (/box|carton|corrugated|bubble|pallet|tape|label|packaging|wrap/.test(t)) {
    return 'Packaging';
  }
  if (/freight|logistics|transport|courier|shipping|fleet|warehouse/.test(t)) {
    return 'Logistics';
  }
  if (/paper|toner|chair|desk|stationery|office|printer/.test(t)) {
    return 'Office Supplies';
  }
  return 'Electronics';
};

const parseQuotationTextDeterministic = (text, fallbackFilename = '') => {
  const clean = (text || '').replace(/\r/g, '\n');

  const quoteNoMatch = clean.match(/(?:Quotation\s*(?:No|Number|#)|Quote\s*(?:ID|No|#))\s*[:\-]?\s*([A-Z0-9\-\/]+)/i);
  const productMatch = clean.match(/(?:Product(?:\s*Name)?|Item(?:\s*Description)?|Description)\s*[:\-]\s*([^\n]+)/i);
  const qtyMatch = clean.match(/(?:Quantity|Qty|Units)\s*[:\-]?\s*(\d{1,7})/i);
  const priceMatch = clean.match(/(?:Unit\s*Price|Rate|Price\s*per\s*Unit|Unit\s*Cost)\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const taxMatch = clean.match(/(?:GST|Tax|VAT)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  const deliveryDaysMatch = clean.match(/(?:Delivery(?:\s*Timeline|\s*Period|\s*Lead\s*Time)?|Lead\s*Time)\s*[:\-]?\s*(\d{1,3})\s*(days?|weeks?)/i);
  const warrantyMatch = clean.match(/(?:Warranty)\s*[:\-]?\s*(\d{1,3})\s*(years?|yrs?|months?|mos?)/i);
  const paymentMatch = clean.match(/(?:Payment\s*Terms?)\s*[:\-]\s*([^\n]+)/i);
  const specsMatch = clean.match(/(?:Specifications?|Specs)\s*[:\-]\s*([^\n]+)/i);

  let deliveryDays = null;
  if (deliveryDaysMatch) {
    const val = Number(deliveryDaysMatch[1]);
    deliveryDays = /week/i.test(deliveryDaysMatch[2]) ? val * 7 : val;
  }

  let warrantyMonths = null;
  if (warrantyMatch) {
    const val = Number(warrantyMatch[1]);
    warrantyMonths = /year|yr/i.test(warrantyMatch[2]) ? val * 12 : val;
  }

  let unitPrice = null;
  if (priceMatch) {
    unitPrice = Number(priceMatch[1].replace(/,/g, ''));
  }

  let quantity = qtyMatch ? Number(qtyMatch[1]) : null;
  let taxPercent = taxMatch ? Number(taxMatch[1]) : null;
  let productName = productMatch ? productMatch[1].trim() : null;
  let paymentTerms = paymentMatch ? paymentMatch[1].trim() : null;
  let specifications = specsMatch ? specsMatch[1].trim() : '';

  if (!productName && fallbackFilename) {
    const base = path.basename(fallbackFilename, path.extname(fallbackFilename));
    if (base.length > 3 && !/^\d+$/.test(base)) {
      productName = base.replace(/^\d+-\d+-/, '').replace(/[_-]+/g, ' ').trim();
    }
  }

  const missingFields = [];
  if (!productName) missingFields.push('productName');
  if (unitPrice == null || Number.isNaN(unitPrice)) missingFields.push('unitPrice');
  if (quantity == null || Number.isNaN(quantity)) missingFields.push('quantity');
  if (deliveryDays == null || Number.isNaN(deliveryDays)) missingFields.push('deliveryDays');
  if (warrantyMonths == null) missingFields.push('warrantyMonths');
  if (!paymentTerms) missingFields.push('paymentTerms');
  if (taxPercent == null) missingFields.push('taxPercent');

  return {
    quotationNumber: quoteNoMatch ? quoteNoMatch[1].trim() : `QT-${Date.now().toString().slice(-6)}`,
    productName: productName || 'Unspecified Product',
    category: inferCategory(`${productName || ''} ${clean}`),
    specifications,
    quantity: quantity || 1,
    unitPrice: unitPrice || 0,
    taxPercent: taxPercent ?? 18,
    deliveryDays: deliveryDays || 7,
    warrantyMonths: warrantyMonths ?? 12,
    paymentTerms: paymentTerms || 'Net 30',
    missingFields,
  };
};

const runOcrOnImage = async (filePath) => {
  const Tesseract = require('tesseract.js');
  const { data } = await Tesseract.recognize(filePath, 'eng');
  return data?.text || '';
};

const extractPdfTextFallback = (buffer) => {
  const str = buffer.toString('latin1');
  const lines = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(str)) !== null) {
    let content = match[1];
    try {
      const inflated = zlib.inflateSync(Buffer.from(content, 'latin1'));
      content = inflated.toString('latin1');
    } catch {
      // uncompressed stream
    }

    // Parse BT ... ET text blocks (handles both (...) Tj, <hex> Tj, and [...] TJ kerning arrays)
    const btBlocks = content.match(/BT[\s\S]*?ET/g) || [content];
    for (const block of btBlocks) {
      let line = '';
      const tokenRegex = /\[([\s\S]*?)\]\s*TJ|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|<([0-9a-fA-F]+)>\s*Tj/g;
      let tok;
      while ((tok = tokenRegex.exec(block)) !== null) {
        if (tok[1] !== undefined) {
          const innerRegex = /<([0-9a-fA-F]+)>|\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
          let part;
          while ((part = innerRegex.exec(tok[1])) !== null) {
            if (part[1]) line += Buffer.from(part[1], 'hex').toString('utf8');
            else if (part[2]) line += part[2].replace(/\\([()\\])/g, '$1');
          }
        } else if (tok[2] !== undefined) {
          line += tok[2].replace(/\\([()\\])/g, '$1');
        } else if (tok[3] !== undefined) {
          line += Buffer.from(tok[3], 'hex').toString('utf8');
        }
      }
      const cleaned = line.replace(/[^\x20-\x7E₹]/g, '').trim();
      if (cleaned) lines.push(cleaned);
    }
  }
  return lines.join('\n').trim();
};

const extractQuotationFromFile = async (filePath, mimeType, originalName) => {
  let rawText = '';
  let extractionMethod = 'pdf-text';

  if (mimeType === 'application/pdf') {
    const buffer = fs.readFileSync(filePath);
    try {
      const parsed = await pdfParse(buffer);
      rawText = (parsed.text || '').trim();
    } catch (pdfErr) {
      console.warn('[VendorIQ PDF] pdf-parse warning:', pdfErr.message);
      rawText = extractPdfTextFallback(buffer);
    }
    if (!rawText) {
      rawText = extractPdfTextFallback(buffer);
    }
    if (rawText.length < 25) {
      extractionMethod = 'hybrid';
    }
  } else {
    extractionMethod = 'ocr';
    rawText = await runOcrOnImage(filePath);
  }

  const deterministic = parseQuotationTextDeterministic(rawText, originalName);

  // Optional LLM refinement when API key is configured
  const llmRes = await generateLlmResponse({
    jsonMode: true,
    systemPrompt:
      'You extract structured procurement quotation fields from raw document text. Return JSON with keys: quotationNumber, productName, category (one of Electronics, Raw Materials, Packaging, Logistics, Office Supplies), specifications, quantity (number), unitPrice (number in INR), taxPercent (number), deliveryDays (number), warrantyMonths (number), paymentTerms (string). Use null for genuinely missing fields. Never invent prices.',
    userPrompt: `Filename: ${originalName}\n\nDocument text:\n${rawText.slice(0, 6000)}`,
  });

  let finalData = { ...deterministic };
  if (llmRes.available && llmRes.content && typeof llmRes.content === 'object') {
    const ai = llmRes.content;
    const missing = [];
    finalData = {
      quotationNumber: ai.quotationNumber || deterministic.quotationNumber,
      productName: ai.productName || deterministic.productName,
      category: ['Electronics', 'Raw Materials', 'Packaging', 'Logistics', 'Office Supplies'].includes(ai.category)
        ? ai.category
        : deterministic.category,
      specifications: ai.specifications || deterministic.specifications,
      quantity: Number(ai.quantity) > 0 ? Number(ai.quantity) : deterministic.quantity,
      unitPrice: Number(ai.unitPrice) > 0 ? Number(ai.unitPrice) : deterministic.unitPrice,
      taxPercent: ai.taxPercent != null ? Number(ai.taxPercent) : deterministic.taxPercent,
      deliveryDays: Number(ai.deliveryDays) > 0 ? Number(ai.deliveryDays) : deterministic.deliveryDays,
      warrantyMonths: ai.warrantyMonths != null ? Number(ai.warrantyMonths) : deterministic.warrantyMonths,
      paymentTerms: ai.paymentTerms || deterministic.paymentTerms,
      missingFields: [],
    };
    if (!ai.productName && deterministic.missingFields.includes('productName')) missing.push('productName');
    if (!ai.unitPrice && deterministic.missingFields.includes('unitPrice')) missing.push('unitPrice');
    if (!ai.quantity && deterministic.missingFields.includes('quantity')) missing.push('quantity');
    if (!ai.deliveryDays && deterministic.missingFields.includes('deliveryDays')) missing.push('deliveryDays');
    if (!ai.paymentTerms && deterministic.missingFields.includes('paymentTerms')) missing.push('paymentTerms');
    finalData.missingFields = missing;
  }

  return {
    extracted: finalData,
    rawText,
    extractionMethod,
    llmEnhanced: llmRes.available,
  };
};

const generateSampleQuotationPdfBuffer = (preset = 'laptop-a') => {
  const presets = {
    'laptop-a': {
      vendor: 'Apex Microsystems Pvt Ltd',
      quoteNo: 'QT-APEX-2026-101',
      product: 'Enterprise Engineering Laptop (16GB RAM, 512GB NVMe)',
      specs: 'Intel Core Ultra 7, 16GB DDR5, 512GB SSD, Aluminum Chassis',
      qty: 50,
      unitPrice: 45000,
      tax: 18,
      delivery: '5 days',
      warranty: '2 years',
      payment: 'Net 45',
    },
    'laptop-b': {
      vendor: 'BudgetTech Distributors',
      quoteNo: 'QT-BUDGET-2026-204',
      product: 'Enterprise Engineering Laptop (16GB RAM, 512GB NVMe)',
      specs: 'Core i5 13th Gen, 16GB DDR4, 512GB SSD, Standard Plastic Chassis',
      qty: 50,
      unitPrice: 42000,
      tax: 18,
      delivery: '12 days',
      warranty: '1 year',
      payment: '50% Advance, 50% on Delivery',
    },
    'pcb-c': {
      vendor: 'Kaveri Precision Electronics',
      quoteNo: 'QT-KAV-2026-309',
      product: 'Industrial IoT PCB Controller Board v4',
      specs: '4-layer FR4, ENIG finish, RoHS compliant, automated AOI tested',
      qty: 500,
      unitPrice: 1280,
      tax: 18,
      delivery: '6 days',
      warranty: '24 months',
      payment: 'Net 30',
    },
  };

  const data = presets[preset] || presets['laptop-a'];

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).fillColor('#0F172A').text('COMMERCIAL QUOTATION', { align: 'left' });
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor('#475569').text(`Issued to: NexaTech Manufacturing Pvt. Ltd., Bengaluru`);
    doc.text(`Supplier: ${data.vendor}`);
    doc.text(`Quotation Number: ${data.quoteNo}`);
    doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`);
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#0F172A').text('Quotation Details', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#1E293B');
    doc.text(`Product Name: ${data.product}`);
    doc.text(`Specifications: ${data.specs}`);
    doc.text(`Quantity: ${data.qty}`);
    doc.text(`Unit Price: INR ${data.unitPrice.toLocaleString('en-IN')}`);
    doc.text(`GST: ${data.tax}%`);
    doc.text(`Delivery Timeline: ${data.delivery}`);
    doc.text(`Warranty: ${data.warranty}`);
    doc.text(`Payment Terms: ${data.payment}`);
    doc.moveDown(1);
    const subtotal = data.qty * data.unitPrice;
    const total = Math.round(subtotal * (1 + data.tax / 100));
    doc.fontSize(12).fillColor('#0F172A').text(`Total Payable (incl. GST): INR ${total.toLocaleString('en-IN')}`);
    doc.end();
  });
};

module.exports = {
  extractQuotationFromFile,
  parseQuotationTextDeterministic,
  generateSampleQuotationPdfBuffer,
};
