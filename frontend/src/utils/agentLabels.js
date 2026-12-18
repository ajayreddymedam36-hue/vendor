const TOOL_LABELS = {
  searchVendors: 'Supplier Directory Search',
  getVendorHistory: 'Historical Performance Lookup',
  analyzeQuotation: 'Quotation Document Analysis',
  compareQuotations: 'Multi-Vendor Quote Comparison',
  calculateVendorScore: 'Weighted Supplier Scoring',
  assessVendorRisk: 'Supplier Risk Evaluation',
  calculatePotentialSavings: 'Cost Savings Analysis',
  generateNegotiationMessage: 'Negotiation Proposal Drafting',
  createPurchaseOrderDraft: 'Purchase Order Preparation',
  createNotification: 'Procurement Alert Dispatch',
  updatePurchaseOrderStatus: 'Order Status Update',
};

const EVENT_LABELS = {
  PLAN_CREATED: 'Plan Created',
  AGENT_STARTED: 'Started',
  TOOL_CALL: 'Action Completed',
  HANDOFF: 'Result Shared',
  RETRY: 'Retried',
  AGENT_COMPLETED: 'Completed',
  AGENT_FAILED: 'Attention Needed',
  APPROVAL_REQUIRED: 'Awaiting Approval',
  APPROVAL_DECIDED: 'Decision Recorded',
  MISSION_COMPLETED: 'Mission Finished',
  PROACTIVE_TRIGGER: 'Automated Check',
  MEMORY_RECALLED: 'Memory Recalled',
  MEMORY_RETAINED: 'Memory Retained',
  MEMORY_FALLBACK: 'Memory Fallback',
};

const EVIDENCE_KEY_LABELS = {
  poNumber: 'PO Number',
  vendorName: 'Vendor',
  vendorScore: 'VendorIQ Score',
  riskCategory: 'Risk Level',
  riskScore: 'Risk Score',
  unitPrice: 'Unit Price',
  quantity: 'Quantity',
  totalValue: 'Total Value',
  expectedDeliveryDate: 'Expected Delivery',
  currentPrice: 'Current Price',
  targetPrice: 'Target Price',
  projectedSavings: 'Projected Savings',
  leveragePoints: 'Key Leverage',
};

export const formatToolLabel = (toolName) =>
  TOOL_LABELS[toolName] || String(toolName || '').replace(/([A-Z])/g, ' $1').trim();

export const formatEventLabel = (eventType) =>
  EVENT_LABELS[eventType] || String(eventType || '').replace(/_/g, ' ');

export const formatEvidenceKey = (key) =>
  EVIDENCE_KEY_LABELS[key] ||
  String(key || '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();

export const cleanLogMessage = (msg = '') =>
  String(msg)
    .replace(/\b([a-z]+[A-Z][a-zA-Z]*)\(\)/g, (_, fn) => formatToolLabel(fn))
    .replace(/executed\s+/gi, 'completed ');
