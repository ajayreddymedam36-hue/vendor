const User = require('../models/User');
const Vendor = require('../models/Vendor');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const PerformanceRecord = require('../models/PerformanceRecord');
const RiskAssessment = require('../models/RiskAssessment');
const Notification = require('../models/Notification');
const Contract = require('../models/Contract');
const NegotiationHistory = require('../models/NegotiationHistory');
const ProcurementMission = require('../models/ProcurementMission');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const ApprovalRequest = require('../models/ApprovalRequest');
const AgentMemory = require('../models/AgentMemory');
const MonitoringConfig = require('../models/MonitoringConfig');
const Product = require('../models/Product');
const Shipment = require('../models/Shipment');
const Invoice = require('../models/Invoice');
const SupportTicket = require('../models/SupportTicket');
const { evaluateVendorRisk } = require('../services/riskEngine');

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const seedDemoData = async ({ forceReset = false } = {}) => {
  if (forceReset) {
    await Promise.all([
      User.deleteMany({}),
      Vendor.deleteMany({}),
      Quotation.deleteMany({}),
      PurchaseOrder.deleteMany({}),
      PerformanceRecord.deleteMany({}),
      RiskAssessment.deleteMany({}),
      Notification.deleteMany({}),
      Contract.deleteMany({}),
      NegotiationHistory.deleteMany({}),
      ProcurementMission.deleteMany({}),
      AgentExecutionLog.deleteMany({}),
      ApprovalRequest.deleteMany({}),
      AgentMemory.deleteMany({}),
      MonitoringConfig.deleteMany({}),
      Product.deleteMany({}),
      Shipment.deleteMany({}),
      Invoice.deleteMany({}),
      SupportTicket.deleteMany({}),
    ]);
  } else {
    const existingVendors = await Vendor.countDocuments();
    const existingUsers = await User.countDocuments();
    if (existingVendors > 0 && existingUsers > 0) {
      return { seeded: false, message: 'Database already populated.' };
    }
  }

  // 1. Seed Users (Admin & Procurement Manager)
  const adminUser = await User.create({
    name: 'Vikram Deshmukh',
    email: 'admin@nexatech.in',
    password: 'Admin@123',
    role: 'admin',
    company: 'NexaTech Manufacturing',
    department: 'Operations & Governance',
    lastLogin: new Date(),
  });

  const managerUser = await User.create({
    name: 'Ananya Sharma',
    email: 'manager@nexatech.in',
    password: 'Manager@123',
    role: 'procurement_manager',
    company: 'NexaTech Manufacturing',
    department: 'Strategic Procurement',
    lastLogin: new Date(),
  });

  // 2. Seed 10 Realistic Vendors across 5 Categories
  const vendorsData = [
    {
      vendorName: 'Rajesh Kulkarni',
      companyName: 'Apex Microsystems Pvt Ltd',
      email: 'sales@apexmicrosystems.in',
      phone: '+91 98450 11234',
      address: 'Electronic City Phase 1, Bengaluru, Karnataka 560100',
      businessCategory: 'Electronics',
      productsSupplied: ['Enterprise Engineering Laptop', 'Industrial IoT PCB Controller v4', 'Smart Edge Gateway'],
      registrationDate: daysAgo(540),
      contractExpiry: daysFromNow(220),
      paymentTerms: 'Net 45',
      deliveryStats: { totalDeliveries: 18, onTimeDeliveries: 17, avgDelayDays: 0.3 },
      qualityRating: 95,
      reliabilityRating: 94,
      deliveryRating: 93,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '29AABCA4512F1Z5',
      notes: 'Tier-1 strategic electronics supplier with ISO 9001 certification.',
      isDemoData: true,
    },
    {
      vendorName: 'Suresh Nair',
      companyName: 'BudgetTech Distributors',
      email: 'orders@budgettech.co.in',
      phone: '+91 98201 44521',
      address: 'Lamington Road, Grant Road East, Mumbai, Maharashtra 400007',
      businessCategory: 'Electronics',
      productsSupplied: ['Enterprise Engineering Laptop', 'Workstation Monitors', 'USB-C Docking Stations'],
      registrationDate: daysAgo(410),
      contractExpiry: daysFromNow(18), // expiring soon
      paymentTerms: '50% Advance',
      deliveryStats: { totalDeliveries: 12, onTimeDeliveries: 7, avgDelayDays: 4.8 },
      qualityRating: 72,
      reliabilityRating: 62,
      deliveryRating: 61,
      status: 'Probation',
      documentsComplete: false,
      missingDocuments: ['MSME Registration Certificate', 'ISO Quality Audit'],
      gstNumber: '27AAFCB8821K1Z9',
      notes: 'Lowest unit pricing but repeated delivery delays and rising warranty claims.',
      isDemoData: true,
    },
    {
      vendorName: 'Meera Iyer',
      companyName: 'Vertex IT Systems',
      email: 'enterprise@vertexit.in',
      phone: '+91 98802 77310',
      address: 'Tidel Park Road, Taramani, Chennai, Tamil Nadu 600113',
      businessCategory: 'Electronics',
      productsSupplied: ['Enterprise Engineering Laptop', 'Server Rack Blades', 'Network Switches'],
      registrationDate: daysAgo(320),
      contractExpiry: daysFromNow(145),
      paymentTerms: 'Net 30',
      deliveryStats: { totalDeliveries: 14, onTimeDeliveries: 13, avgDelayDays: 0.6 },
      qualityRating: 89,
      reliabilityRating: 88,
      deliveryRating: 91,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '33AAACV9910M1Z2',
      notes: 'Fastest hardware fulfillment in South India.',
      isDemoData: true,
    },
    {
      vendorName: 'Arvind Patel',
      companyName: 'Kaveri Precision Electronics',
      email: 'b2b@kaveriprecision.in',
      phone: '+91 99001 56420',
      address: 'Bhosari MIDC Sector 7, Pune, Maharashtra 411026',
      businessCategory: 'Electronics',
      productsSupplied: ['Industrial IoT PCB Controller v4', 'Thermal Sensor Array', 'Power Relay Modules'],
      registrationDate: daysAgo(620),
      contractExpiry: daysFromNow(190),
      paymentTerms: 'Net 30',
      deliveryStats: { totalDeliveries: 20, onTimeDeliveries: 19, avgDelayDays: 0.2 },
      qualityRating: 96,
      reliabilityRating: 95,
      deliveryRating: 94,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '27AAACK3321P1Z8',
      notes: 'Automated AOI tested PCB partner with <0.5% defect rate.',
      isDemoData: true,
    },
    {
      vendorName: 'Ramesh Agarwal',
      companyName: 'Bharat Steel & Alloys',
      email: 'quotes@bharatsteel.in',
      phone: '+91 98111 23490',
      address: 'GIDC Vatva Phase IV, Ahmedabad, Gujarat 382445',
      businessCategory: 'Raw Materials',
      productsSupplied: ['SS304 Industrial Fasteners Kit', 'Cold Rolled Steel Sheets', 'Aluminum Extrusion Bars'],
      registrationDate: daysAgo(480),
      contractExpiry: daysFromNow(110),
      paymentTerms: 'Net 45',
      deliveryStats: { totalDeliveries: 16, onTimeDeliveries: 14, avgDelayDays: 1.1 },
      qualityRating: 91,
      reliabilityRating: 89,
      deliveryRating: 87,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '24AAACB7712L1Z4',
      notes: 'Consistent metallurgical test reports on all steel lots.',
      isDemoData: true,
    },
    {
      vendorName: 'Harish Verma',
      companyName: 'ABC Supplies',
      email: 'dispatch@abcsupplies.in',
      phone: '+91 97654 88120',
      address: 'Chakan Industrial Estate, Pune, Maharashtra 410501',
      businessCategory: 'Raw Materials',
      productsSupplied: ['SS304 Industrial Fasteners Kit', 'Industrial Lubricants', 'Copper Busbars'],
      registrationDate: daysAgo(390),
      contractExpiry: daysAgo(12), // expired!
      paymentTerms: 'Net 15',
      deliveryStats: { totalDeliveries: 15, onTimeDeliveries: 8, avgDelayDays: 5.4 },
      qualityRating: 66,
      reliabilityRating: 58,
      deliveryRating: 54,
      status: 'Probation',
      documentsComplete: false,
      missingDocuments: ['Annual Tax Clearance', 'Updated Liability Insurance'],
      gstNumber: '27AAACA1198D1Z1',
      notes: 'Escalated due to 15%+ price hikes, expired contract, and rising defect complaints.',
      isDemoData: true,
    },
    {
      vendorName: 'Kavita Reddy',
      companyName: 'GreenPack Solutions',
      email: 'sales@greenpack.in',
      phone: '+91 98490 33219',
      address: 'Jeedimetla Industrial Area, Hyderabad, Telangana 500055',
      businessCategory: 'Packaging',
      productsSupplied: ['5-Ply Corrugated Export Cartons', 'Anti-Static Bubble Rolls', 'Biodegradable Void Fill'],
      registrationDate: daysAgo(290),
      contractExpiry: daysFromNow(240),
      paymentTerms: 'Net 30',
      deliveryStats: { totalDeliveries: 14, onTimeDeliveries: 13, avgDelayDays: 0.5 },
      qualityRating: 92,
      reliabilityRating: 91,
      deliveryRating: 92,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '36AAACG6543N1Z7',
      notes: 'FSC-certified eco packaging supplier.',
      isDemoData: true,
    },
    {
      vendorName: 'Deepak Joshi',
      companyName: 'Deccan Packaging Co',
      email: 'info@deccanpack.in',
      phone: '+91 98230 66712',
      address: 'Bommasandra Industrial Area, Bengaluru, Karnataka 560099',
      businessCategory: 'Packaging',
      productsSupplied: ['5-Ply Corrugated Export Cartons', 'Wooden Shipping Pallets', 'BOPP Packing Tape'],
      registrationDate: daysAgo(45), // newer vendor for preliminary risk demo
      contractExpiry: daysFromNow(310),
      paymentTerms: 'Net 30',
      deliveryStats: { totalDeliveries: 2, onTimeDeliveries: 2, avgDelayDays: 0 },
      qualityRating: 82,
      reliabilityRating: 80,
      deliveryRating: 85,
      status: 'Active',
      documentsComplete: false,
      missingDocuments: ['Bank Mandate Form'],
      gstNumber: '29AAACD4092Q1Z3',
      notes: 'Recently onboarded backup packaging vendor (limited performance history).',
      isDemoData: true,
    },
    {
      vendorName: 'Prakash Menon',
      companyName: 'SwiftLine Freight & Logistics',
      email: 'ops@swiftlinefreight.in',
      phone: '+91 98400 91827',
      address: 'Sriperumbudur Logistics Park, Chennai, Tamil Nadu 602105',
      businessCategory: 'Logistics',
      productsSupplied: ['Dedicated 32ft Container Fleet', 'Express Air Cargo Pan-India', 'Cold-Chain Transit'],
      registrationDate: daysAgo(510),
      contractExpiry: daysFromNow(24), // expiring soon
      paymentTerms: 'Net 30',
      deliveryStats: { totalDeliveries: 22, onTimeDeliveries: 19, avgDelayDays: 1.3 },
      qualityRating: 87,
      reliabilityRating: 86,
      deliveryRating: 86,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '33AAACS5521R1Z6',
      notes: 'Primary inter-state freight carrier with GPS telemetry.',
      isDemoData: true,
    },
    {
      vendorName: 'Neha Kapoor',
      companyName: 'Metro Office & Ergonomics',
      email: 'corporate@metrooffice.in',
      phone: '+91 98102 55390',
      address: 'Okhla Industrial Estate Phase III, New Delhi 110020',
      businessCategory: 'Office Supplies',
      productsSupplied: ['Ergonomic Mesh Chairs', 'A4 Copy Paper Cartons', 'Laser Printer Toners'],
      registrationDate: daysAgo(370),
      contractExpiry: daysFromNow(160),
      paymentTerms: 'Net 30',
      deliveryStats: { totalDeliveries: 11, onTimeDeliveries: 10, avgDelayDays: 0.7 },
      qualityRating: 86,
      reliabilityRating: 88,
      deliveryRating: 89,
      status: 'Active',
      documentsComplete: true,
      missingDocuments: [],
      gstNumber: '07AAACM2290H1Z1',
      notes: 'Standard office consumables and ergonomic workstation partner.',
      isDemoData: true,
    },
  ];

  const vendors = await Vendor.insertMany(vendorsData);
  const vMap = {};
  vendors.forEach((v) => {
    vMap[v.companyName] = v;
  });

  // 3. Seed 16 Quotations (4 rich comparison groups + historical quotes for price spike detection)
  const quotationsData = [
    // Group 1: Enterprise Engineering Laptop (50 units) - Matches prompt example!
    {
      quotationNumber: 'QT-APX-2026-01',
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      productName: 'Enterprise Engineering Laptop',
      category: 'Electronics',
      specifications: 'Core Ultra 7, 16GB DDR5, 512GB NVMe SSD, 14" FHD+ IPS, Aluminum Chassis',
      quantity: 50,
      unitPrice: 45000,
      taxPercent: 18,
      deliveryDays: 5,
      warrantyMonths: 24,
      paymentTerms: 'Net 45',
      status: 'Pending Review',
      comparisonGroup: 'Enterprise Engineering Laptop',
      extractedFromPdf: true,
      extractionMethod: 'pdf-text',
      pdfFilename: 'Apex_Laptop_Quotation_2026.pdf',
      isDemoData: true,
      createdAt: daysAgo(3),
    },
    {
      quotationNumber: 'QT-BDG-2026-02',
      vendor: vMap['BudgetTech Distributors']._id,
      productName: 'Enterprise Engineering Laptop',
      category: 'Electronics',
      specifications: 'Core i5 13th Gen, 16GB DDR4, 512GB SSD, Standard Chassis',
      quantity: 50,
      unitPrice: 42000,
      taxPercent: 18,
      deliveryDays: 12,
      warrantyMonths: 12,
      paymentTerms: '50% Advance',
      status: 'Pending Review',
      comparisonGroup: 'Enterprise Engineering Laptop',
      extractedFromPdf: true,
      extractionMethod: 'pdf-text',
      pdfFilename: 'BudgetTech_Laptop_Quote.pdf',
      isDemoData: true,
      createdAt: daysAgo(3),
    },
    {
      quotationNumber: 'QT-VTX-2026-03',
      vendor: vMap['Vertex IT Systems']._id,
      productName: 'Enterprise Engineering Laptop',
      category: 'Electronics',
      specifications: 'Core i7 13th Gen, 16GB DDR5, 512GB NVMe SSD, Pro Chassis',
      quantity: 50,
      unitPrice: 44000,
      taxPercent: 18,
      deliveryDays: 4,
      warrantyMonths: 24,
      paymentTerms: 'Net 30',
      status: 'Pending Review',
      comparisonGroup: 'Enterprise Engineering Laptop',
      extractedFromPdf: true,
      extractionMethod: 'pdf-text',
      pdfFilename: 'Vertex_Laptop_Offer.pdf',
      isDemoData: true,
      createdAt: daysAgo(2),
    },

    // Group 2: Industrial IoT PCB Controller v4 (500 units)
    {
      quotationNumber: 'QT-KAV-2026-04',
      vendor: vMap['Kaveri Precision Electronics']._id,
      productName: 'Industrial IoT PCB Controller v4',
      category: 'Electronics',
      specifications: '4-layer FR4, ENIG surface finish, AOI tested, RoHS compliant',
      quantity: 500,
      unitPrice: 1280,
      taxPercent: 18,
      deliveryDays: 6,
      warrantyMonths: 24,
      paymentTerms: 'Net 30',
      status: 'Reviewed',
      comparisonGroup: 'Industrial IoT PCB Controller v4',
      extractedFromPdf: true,
      extractionMethod: 'pdf-text',
      isDemoData: true,
      createdAt: daysAgo(6),
    },
    {
      quotationNumber: 'QT-APX-2026-05',
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      productName: 'Industrial IoT PCB Controller v4',
      category: 'Electronics',
      specifications: '4-layer FR4, HASL lead-free, batch tested',
      quantity: 500,
      unitPrice: 1360,
      taxPercent: 18,
      deliveryDays: 7,
      warrantyMonths: 24,
      paymentTerms: 'Net 45',
      status: 'Reviewed',
      comparisonGroup: 'Industrial IoT PCB Controller v4',
      isDemoData: true,
      createdAt: daysAgo(6),
    },
    {
      quotationNumber: 'QT-BDG-2026-06',
      vendor: vMap['BudgetTech Distributors']._id,
      productName: 'Industrial IoT PCB Controller v4',
      category: 'Electronics',
      specifications: '4-layer FR4, standard QC',
      quantity: 500,
      unitPrice: 1190,
      taxPercent: 18,
      deliveryDays: 14,
      warrantyMonths: 6,
      paymentTerms: '50% Advance',
      status: 'Pending Review',
      comparisonGroup: 'Industrial IoT PCB Controller v4',
      missingFields: ['warrantyTermsDetail'],
      isDemoData: true,
      createdAt: daysAgo(5),
    },

    // Group 3: SS304 Industrial Fasteners Kit (1000 units) - includes ABC Supplies price spike!
    {
      quotationNumber: 'QT-ABC-2026-HIST',
      vendor: vMap['ABC Supplies']._id,
      productName: 'SS304 Industrial Fasteners Kit',
      category: 'Raw Materials',
      specifications: 'M6-M12 Stainless Steel 304 Grade Assortment (100 pcs/kit)',
      quantity: 1000,
      unitPrice: 340,
      taxPercent: 18,
      deliveryDays: 8,
      warrantyMonths: 12,
      paymentTerms: 'Net 15',
      status: 'Approved',
      comparisonGroup: 'SS304 Fasteners Historical',
      isDemoData: true,
      createdAt: daysAgo(75),
    },
    {
      quotationNumber: 'QT-ABC-2026-07',
      vendor: vMap['ABC Supplies']._id,
      productName: 'SS304 Industrial Fasteners Kit',
      category: 'Raw Materials',
      specifications: 'M6-M12 Stainless Steel 304 Grade Assortment (100 pcs/kit)',
      quantity: 1000,
      unitPrice: 395, // +16.2% spike!
      taxPercent: 18,
      deliveryDays: 11,
      warrantyMonths: 6,
      paymentTerms: 'Net 15',
      status: 'Pending Review',
      comparisonGroup: 'SS304 Industrial Fasteners Kit',
      isDemoData: true,
      createdAt: daysAgo(4),
    },
    {
      quotationNumber: 'QT-BHR-2026-08',
      vendor: vMap['Bharat Steel & Alloys']._id,
      productName: 'SS304 Industrial Fasteners Kit',
      category: 'Raw Materials',
      specifications: 'M6-M12 SS304 DIN Certified + Lab Test Certificate',
      quantity: 1000,
      unitPrice: 355,
      taxPercent: 18,
      deliveryDays: 5,
      warrantyMonths: 18,
      paymentTerms: 'Net 45',
      status: 'Reviewed',
      comparisonGroup: 'SS304 Industrial Fasteners Kit',
      isDemoData: true,
      createdAt: daysAgo(4),
    },

    // Group 4: 5-Ply Corrugated Export Cartons (2000 units)
    {
      quotationNumber: 'QT-GRN-2026-09',
      vendor: vMap['GreenPack Solutions']._id,
      productName: '5-Ply Corrugated Export Cartons',
      category: 'Packaging',
      specifications: '600x400x400mm, 180 GSM Kraft, Moisture-Resistant Coating',
      quantity: 2000,
      unitPrice: 74,
      taxPercent: 12,
      deliveryDays: 4,
      warrantyMonths: 6,
      paymentTerms: 'Net 30',
      status: 'Approved',
      comparisonGroup: '5-Ply Corrugated Export Cartons',
      isDemoData: true,
      createdAt: daysAgo(12),
    },
    {
      quotationNumber: 'QT-DEC-2026-10',
      vendor: vMap['Deccan Packaging Co']._id,
      productName: '5-Ply Corrugated Export Cartons',
      category: 'Packaging',
      specifications: '600x400x400mm, 160 GSM Kraft Standard',
      quantity: 2000,
      unitPrice: 71,
      taxPercent: 12,
      deliveryDays: 6,
      warrantyMonths: 3,
      paymentTerms: 'Net 30',
      status: 'Pending Review',
      comparisonGroup: '5-Ply Corrugated Export Cartons',
      missingFields: ['moistureSpec'],
      isDemoData: true,
      createdAt: daysAgo(10),
    },

    // Additional individual quotations (total = 16)
    {
      quotationNumber: 'QT-SWF-2026-11',
      vendor: vMap['SwiftLine Freight & Logistics']._id,
      productName: 'Dedicated 32ft Container Fleet (BLR-DEL)',
      category: 'Logistics',
      specifications: 'GPS-tracked FTL transit, SLA 72 hrs',
      quantity: 12,
      unitPrice: 54000,
      taxPercent: 12,
      deliveryDays: 3,
      warrantyMonths: 0,
      paymentTerms: 'Net 30',
      status: 'Approved',
      comparisonGroup: 'Interstate Freight Contract',
      isDemoData: true,
      createdAt: daysAgo(18),
    },
    {
      quotationNumber: 'QT-MET-2026-12',
      vendor: vMap['Metro Office & Ergonomics']._id,
      productName: 'Ergonomic Mesh Chairs',
      category: 'Office Supplies',
      specifications: 'Lumbar support, 3D armrests, BIFMA certified',
      quantity: 40,
      unitPrice: 7800,
      taxPercent: 18,
      deliveryDays: 6,
      warrantyMonths: 36,
      paymentTerms: 'Net 30',
      status: 'Approved',
      comparisonGroup: 'Workspace Seating Upgrade',
      isDemoData: true,
      createdAt: daysAgo(25),
    },
    {
      quotationNumber: 'QT-BHR-2026-13',
      vendor: vMap['Bharat Steel & Alloys']._id,
      productName: 'Cold Rolled Steel Sheets (2mm)',
      category: 'Raw Materials',
      specifications: 'IS 513 Grade D, 1250x2500mm sheets',
      quantity: 200,
      unitPrice: 3150,
      taxPercent: 18,
      deliveryDays: 6,
      warrantyMonths: 12,
      paymentTerms: 'Net 45',
      status: 'Approved',
      comparisonGroup: 'Cold Rolled Steel Sheets',
      isDemoData: true,
      createdAt: daysAgo(35),
    },
    {
      quotationNumber: 'QT-VTX-2026-14',
      vendor: vMap['Vertex IT Systems']._id,
      productName: 'Workstation 27" QHD Monitors',
      category: 'Electronics',
      specifications: '27" IPS QHD, USB-C 65W PD, Height Adjustable',
      quantity: 35,
      unitPrice: 19500,
      taxPercent: 18,
      deliveryDays: 5,
      warrantyMonths: 36,
      paymentTerms: 'Net 30',
      status: 'Pending Review',
      comparisonGroup: 'Workstation Monitors',
      isDemoData: true,
      createdAt: daysAgo(7),
    },
    {
      quotationNumber: 'QT-BDG-2026-15',
      vendor: vMap['BudgetTech Distributors']._id,
      productName: 'Workstation 27" QHD Monitors',
      category: 'Electronics',
      specifications: '27" VA QHD, HDMI/DP only',
      quantity: 35,
      unitPrice: 18200,
      taxPercent: 18,
      deliveryDays: 11,
      warrantyMonths: 12,
      paymentTerms: '50% Advance',
      status: 'Pending Review',
      comparisonGroup: 'Workstation Monitors',
      isDemoData: true,
      createdAt: daysAgo(7),
    },
  ];

  // Calculate totalAmount explicitly before insertMany (insertMany skips pre-validate unless constructed)
  const quotations = [];
  for (const qd of quotationsData) {
    const qDoc = new Quotation(qd);
    await qDoc.save();
    quotations.push(qDoc);
  }

  // 4. Seed 11 Purchase Orders spread over last 5 months
  const poSpecs = [
    {
      poNumber: 'PO-NT-260101',
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      items: [{ productName: 'Smart Edge Gateway', category: 'Electronics', quantity: 25, unitPrice: 18500, taxPercent: 18 }],
      expectedDeliveryDate: daysAgo(125),
      actualDeliveryDate: daysAgo(126),
      deliveryDelayDays: 0,
      status: 'Delivered',
      createdAt: daysAgo(135),
    },
    {
      poNumber: 'PO-NT-260102',
      vendor: vMap['Bharat Steel & Alloys']._id,
      items: [{ productName: 'Cold Rolled Steel Sheets (2mm)', category: 'Raw Materials', quantity: 200, unitPrice: 3150, taxPercent: 18 }],
      expectedDeliveryDate: daysAgo(98),
      actualDeliveryDate: daysAgo(98),
      deliveryDelayDays: 0,
      status: 'Delivered',
      createdAt: daysAgo(108),
    },
    {
      poNumber: 'PO-NT-260103',
      vendor: vMap['ABC Supplies']._id,
      items: [{ productName: 'SS304 Industrial Fasteners Kit', category: 'Raw Materials', quantity: 800, unitPrice: 340, taxPercent: 18 }],
      expectedDeliveryDate: daysAgo(72),
      actualDeliveryDate: daysAgo(66),
      deliveryDelayDays: 6,
      status: 'Delayed',
      createdAt: daysAgo(84),
    },
    {
      poNumber: 'PO-NT-260104',
      vendor: vMap['Kaveri Precision Electronics']._id,
      items: [{ productName: 'Industrial IoT PCB Controller v4', category: 'Electronics', quantity: 400, unitPrice: 1280, taxPercent: 18 }],
      expectedDeliveryDate: daysAgo(55),
      actualDeliveryDate: daysAgo(56),
      deliveryDelayDays: 0,
      status: 'Delivered',
      createdAt: daysAgo(64),
    },
    {
      poNumber: 'PO-NT-260105',
      vendor: vMap['GreenPack Solutions']._id,
      items: [{ productName: '5-Ply Corrugated Export Cartons', category: 'Packaging', quantity: 2500, unitPrice: 74, taxPercent: 12 }],
      expectedDeliveryDate: daysAgo(40),
      actualDeliveryDate: daysAgo(40),
      deliveryDelayDays: 0,
      status: 'Delivered',
      createdAt: daysAgo(48),
    },
    {
      poNumber: 'PO-NT-260106',
      vendor: vMap['BudgetTech Distributors']._id,
      items: [{ productName: 'USB-C Docking Stations', category: 'Electronics', quantity: 60, unitPrice: 4200, taxPercent: 18 }],
      expectedDeliveryDate: daysAgo(28),
      actualDeliveryDate: daysAgo(22),
      deliveryDelayDays: 6,
      status: 'Delayed',
      createdAt: daysAgo(38),
    },
    {
      poNumber: 'PO-NT-260107',
      vendor: vMap['Metro Office & Ergonomics']._id,
      items: [{ productName: 'Ergonomic Mesh Chairs', category: 'Office Supplies', quantity: 40, unitPrice: 7800, taxPercent: 18 }],
      expectedDeliveryDate: daysAgo(15),
      actualDeliveryDate: daysAgo(15),
      deliveryDelayDays: 0,
      status: 'Delivered',
      createdAt: daysAgo(24),
    },
    {
      poNumber: 'PO-NT-260108',
      vendor: vMap['SwiftLine Freight & Logistics']._id,
      items: [{ productName: 'Dedicated 32ft Container Fleet (BLR-DEL)', category: 'Logistics', quantity: 10, unitPrice: 54000, taxPercent: 12 }],
      expectedDeliveryDate: daysAgo(8),
      actualDeliveryDate: daysAgo(8),
      deliveryDelayDays: 0,
      status: 'Delivered',
      createdAt: daysAgo(14),
    },
    {
      poNumber: 'PO-NT-260109',
      vendor: vMap['Vertex IT Systems']._id,
      items: [{ productName: 'Network Switches 24-Port PoE', category: 'Electronics', quantity: 15, unitPrice: 28500, taxPercent: 18 }],
      expectedDeliveryDate: daysFromNow(4),
      status: 'Shipped',
      createdAt: daysAgo(6),
    },
    {
      poNumber: 'PO-NT-260110',
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      items: [{ productName: 'Enterprise Engineering Laptop', category: 'Electronics', quantity: 50, unitPrice: 45000, taxPercent: 18 }],
      expectedDeliveryDate: daysFromNow(7),
      status: 'Pending Approval',
      createdAt: daysAgo(1),
    },
    {
      poNumber: 'PO-NT-260111',
      vendor: vMap['Bharat Steel & Alloys']._id,
      items: [{ productName: 'SS304 Industrial Fasteners Kit', category: 'Raw Materials', quantity: 1000, unitPrice: 355, taxPercent: 18 }],
      expectedDeliveryDate: daysFromNow(6),
      status: 'Approved',
      approvedBy: adminUser._id,
      createdAt: daysAgo(2),
    },
  ];

  for (const spec of poSpecs) {
    const po = new PurchaseOrder({
      ...spec,
      createdBy: managerUser._id,
      approvedBy: spec.approvedBy || (spec.status !== 'Pending Approval' ? adminUser._id : null),
      isDemoData: true,
    });
    await po.save();
  }

  // 5. Seed 32 Performance Records (with clear historical trends!)
  const perfRecords = [];
  const addPerf = (vendorName, entries) => {
    entries.forEach((e) => {
      perfRecords.push({
        vendor: vMap[vendorName]._id,
        recordDate: daysAgo(e.daysAgo),
        onTimeDelivery: e.delay === 0,
        deliveryDelayDays: e.delay,
        qualityScore: e.quality,
        reliabilityScore: e.reliability,
        defectRatePercent: e.defect || 0.5,
        complaintsCount: e.complaints || 0,
        notes: e.notes || '',
        isDemoData: true,
      });
    });
  };

  addPerf('Apex Microsystems Pvt Ltd', [
    { daysAgo: 150, delay: 0, quality: 94, reliability: 93, complaints: 0, notes: 'Q2 hardware lot passed QA' },
    { daysAgo: 115, delay: 0, quality: 95, reliability: 94, complaints: 0, notes: 'On-time delivery' },
    { daysAgo: 80, delay: 1, quality: 95, reliability: 93, complaints: 0, notes: 'Minor 1-day customs clearance delay' },
    { daysAgo: 45, delay: 0, quality: 96, reliability: 95, complaints: 0, notes: 'Zero defects across 100 units' },
    { daysAgo: 12, delay: 0, quality: 96, reliability: 95, complaints: 0, notes: 'Priority fulfillment ahead of schedule' },
  ]);

  addPerf('BudgetTech Distributors', [
    { daysAgo: 140, delay: 2, quality: 78, reliability: 70, complaints: 1, notes: 'Late dispatch by 2 days' },
    { daysAgo: 105, delay: 5, quality: 74, reliability: 64, complaints: 2, notes: 'Missing power adapters in 3 boxes' },
    { daysAgo: 65, delay: 6, quality: 70, reliability: 60, complaints: 2, notes: 'Delayed shipment & QA rework' },
    { daysAgo: 22, delay: 6, quality: 68, reliability: 56, complaints: 3, notes: 'Repeated SLA breach on dock delivery' },
  ]);

  addPerf('Vertex IT Systems', [
    { daysAgo: 130, delay: 0, quality: 88, reliability: 87, complaints: 0 },
    { daysAgo: 90, delay: 0, quality: 89, reliability: 88, complaints: 0 },
    { daysAgo: 50, delay: 1, quality: 90, reliability: 89, complaints: 0 },
    { daysAgo: 18, delay: 0, quality: 90, reliability: 90, complaints: 0 },
  ]);

  addPerf('Kaveri Precision Electronics', [
    { daysAgo: 145, delay: 0, quality: 95, reliability: 94, complaints: 0 },
    { daysAgo: 100, delay: 0, quality: 96, reliability: 95, complaints: 0 },
    { daysAgo: 56, delay: 0, quality: 97, reliability: 96, complaints: 0 },
    { daysAgo: 16, delay: 0, quality: 96, reliability: 95, complaints: 0 },
  ]);

  addPerf('Bharat Steel & Alloys', [
    { daysAgo: 135, delay: 0, quality: 90, reliability: 88, complaints: 0 },
    { daysAgo: 98, delay: 0, quality: 91, reliability: 90, complaints: 0 },
    { daysAgo: 55, delay: 2, quality: 91, reliability: 89, complaints: 0 },
    { daysAgo: 20, delay: 0, quality: 92, reliability: 90, complaints: 0 },
  ]);

  addPerf('ABC Supplies', [
    { daysAgo: 145, delay: 1, quality: 76, reliability: 72, complaints: 1, notes: 'Initial fastener batch acceptable' },
    { daysAgo: 105, delay: 4, quality: 70, reliability: 64, complaints: 2, notes: 'Thread tolerance complaints' },
    { daysAgo: 66, delay: 6, quality: 64, reliability: 56, complaints: 3, notes: '6-day delay & 4% defect rate' },
    { daysAgo: 25, delay: 7, quality: 58, reliability: 48, complaints: 4, notes: 'Severe quality decline & late delivery' },
  ]);

  addPerf('GreenPack Solutions', [
    { daysAgo: 120, delay: 0, quality: 91, reliability: 90, complaints: 0 },
    { daysAgo: 75, delay: 0, quality: 92, reliability: 91, complaints: 0 },
    { daysAgo: 40, delay: 0, quality: 93, reliability: 92, complaints: 0 },
  ]);

  // Deccan Packaging Co deliberately has ONLY 1 record -> triggers Preliminary Risk Assessment!
  addPerf('Deccan Packaging Co', [
    { daysAgo: 14, delay: 0, quality: 82, reliability: 80, complaints: 0, notes: 'Trial batch delivered on time' },
  ]);

  addPerf('SwiftLine Freight & Logistics', [
    { daysAgo: 110, delay: 0, quality: 88, reliability: 87, complaints: 0 },
    { daysAgo: 60, delay: 3, quality: 85, reliability: 83, complaints: 1, notes: 'Monsoon highway delay' },
    { daysAgo: 8, delay: 0, quality: 88, reliability: 88, complaints: 0 },
  ]);

  addPerf('Metro Office & Ergonomics', [
    { daysAgo: 95, delay: 0, quality: 86, reliability: 88, complaints: 0 },
    { daysAgo: 15, delay: 0, quality: 87, reliability: 89, complaints: 0 },
  ]);

  await PerformanceRecord.insertMany(perfRecords); // 34 records!

  // 6. Seed Contracts
  const contractsData = [
    {
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      contractNumber: 'CNT-NT-2025-01',
      title: 'Annual Enterprise Hardware & IoT Supply Agreement',
      startDate: daysAgo(145),
      endDate: daysFromNow(220),
      annualValue: 8500000,
      paymentTerms: 'Net 45',
      autoRenew: true,
      status: 'Active',
      isDemoData: true,
    },
    {
      vendor: vMap['BudgetTech Distributors']._id,
      contractNumber: 'CNT-NT-2025-02',
      title: 'IT Peripherals Rate Contract',
      startDate: daysAgo(347),
      endDate: daysFromNow(18),
      annualValue: 3200000,
      paymentTerms: '50% Advance',
      autoRenew: false,
      status: 'Expiring Soon',
      isDemoData: true,
    },
    {
      vendor: vMap['ABC Supplies']._id,
      contractNumber: 'CNT-NT-2025-03',
      title: 'Industrial Fasteners & Consumables MSA',
      startDate: daysAgo(377),
      endDate: daysAgo(12),
      annualValue: 2100000,
      paymentTerms: 'Net 15',
      autoRenew: false,
      status: 'Expired',
      documentVerified: false,
      isDemoData: true,
    },
    {
      vendor: vMap['SwiftLine Freight & Logistics']._id,
      contractNumber: 'CNT-NT-2025-04',
      title: 'Pan-India Dedicated Fleet SLA',
      startDate: daysAgo(341),
      endDate: daysFromNow(24),
      annualValue: 4800000,
      paymentTerms: 'Net 30',
      autoRenew: true,
      status: 'Expiring Soon',
      isDemoData: true,
    },
    {
      vendor: vMap['Kaveri Precision Electronics']._id,
      contractNumber: 'CNT-NT-2025-05',
      title: 'PCB Fabrication & Assembly Agreement',
      startDate: daysAgo(175),
      endDate: daysFromNow(190),
      annualValue: 6400000,
      paymentTerms: 'Net 30',
      autoRenew: true,
      status: 'Active',
      isDemoData: true,
    },
  ];
  await Contract.insertMany(contractsData);

  // 7. Run Deterministic Risk Engine across all 10 vendors to generate authentic RiskAssessments
  for (const v of vendors) {
    const assessment = await evaluateVendorRisk(v._id);
    if (assessment) {
      await RiskAssessment.create({ ...assessment, isDemoData: true });
    }
  }

  // 8. Seed 11 Smart Notifications across all 7 categories
  const notificationsData = [
    {
      category: 'High Risk',
      vendor: vMap['ABC Supplies']._id,
      vendorName: 'ABC Supplies',
      title: 'Critical Risk Escalation: ABC Supplies',
      description: 'Delivery delays increased to 7 days, quality complaints rose sharply, and quotation price spiked +16.2%.',
      severity: 'critical',
      recommendedAction: 'Pause new orders and transition SS304 fastener volume to Bharat Steel & Alloys.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(1),
      isDemoData: true,
    },
    {
      category: 'Price Spike',
      vendor: vMap['ABC Supplies']._id,
      vendorName: 'ABC Supplies',
      title: 'Unusual Price Increase (+16.2%): ABC Supplies',
      description: 'SS304 Industrial Fasteners Kit jumped from ₹340 to ₹395 per unit without raw material index justification.',
      severity: 'high',
      recommendedAction: 'Reject price hike or negotiate back to ₹350/unit benchmark.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(2),
      isDemoData: true,
    },
    {
      category: 'Contract Expiry',
      vendor: vMap['ABC Supplies']._id,
      vendorName: 'ABC Supplies',
      title: 'Expired Contract: ABC Supplies (CNT-NT-2025-03)',
      description: 'Master Supply Agreement expired 12 days ago. Uncontracted orders carry legal & SLA exposure.',
      severity: 'high',
      recommendedAction: 'Hold POs until contract status and QA audit are resolved.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(3),
      isDemoData: true,
    },
    {
      category: 'Delivery Delay',
      vendor: vMap['BudgetTech Distributors']._id,
      vendorName: 'BudgetTech Distributors',
      title: 'Repeated Delivery Delays: BudgetTech Distributors',
      description: '42% of historical shipments arrived late with an average delay of 4.8 days.',
      severity: 'high',
      recommendedAction: 'Prefer Apex Microsystems or Vertex IT Systems for time-critical electronics.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(2),
      isDemoData: true,
    },
    {
      category: 'Contract Expiry',
      vendor: vMap['BudgetTech Distributors']._id,
      vendorName: 'BudgetTech Distributors',
      title: 'Contract Expiring in 18 Days: BudgetTech Distributors',
      description: 'IT Peripherals Rate Contract (CNT-NT-2025-02) expires soon.',
      severity: 'medium',
      recommendedAction: 'Renegotiate SLA penalty clauses before renewal.',
      isRead: true,
      isResolved: false,
      alertDate: daysAgo(4),
      isDemoData: true,
    },
    {
      category: 'Contract Expiry',
      vendor: vMap['SwiftLine Freight & Logistics']._id,
      vendorName: 'SwiftLine Freight & Logistics',
      title: 'Contract Expiring in 24 Days: SwiftLine Freight',
      description: 'Pan-India Dedicated Fleet SLA (CNT-NT-2025-04) is due for renewal.',
      severity: 'medium',
      recommendedAction: 'Lock in annual diesel surcharge cap during renewal.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(3),
      isDemoData: true,
    },
    {
      category: 'Missing Document',
      vendor: vMap['Deccan Packaging Co']._id,
      vendorName: 'Deccan Packaging Co',
      title: 'Missing Compliance Document: Deccan Packaging Co',
      description: 'Bank Mandate Form is pending verification for recently onboarded vendor.',
      severity: 'medium',
      recommendedAction: 'Request signed Bank Mandate Form before releasing bulk POs.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(5),
      isDemoData: true,
    },
    {
      category: 'Missing Document',
      vendor: vMap['BudgetTech Distributors']._id,
      vendorName: 'BudgetTech Distributors',
      title: 'Missing Compliance Docs: BudgetTech Distributors',
      description: 'MSME Registration Certificate and ISO Quality Audit are overdue.',
      severity: 'medium',
      recommendedAction: 'Follow up with vendor compliance desk.',
      isRead: true,
      isResolved: false,
      alertDate: daysAgo(6),
      isDemoData: true,
    },
    {
      category: 'Pending Quotation',
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      vendorName: 'Apex Microsystems Pvt Ltd',
      title: '3 Quotations Ready for Comparison: Enterprise Laptop',
      description: 'Apex Microsystems, Vertex IT, and BudgetTech submitted quotes for 50 laptops.',
      severity: 'low',
      recommendedAction: 'Review AI Recommendation Score (Apex 94.2/100) and approve PO.',
      isRead: false,
      isResolved: false,
      alertDate: daysAgo(1),
      isDemoData: true,
    },
    {
      category: 'PO Delay',
      vendor: vMap['BudgetTech Distributors']._id,
      vendorName: 'BudgetTech Distributors',
      title: 'PO-NT-260106 Delivered 6 Days Late',
      description: 'USB-C Docking Stations arrived 6 days past SLA due date.',
      severity: 'high',
      recommendedAction: 'Log SLA deduction and factor delay into upcoming laptop award.',
      isRead: true,
      isResolved: true,
      resolvedAt: daysAgo(10),
      alertDate: daysAgo(22),
      isDemoData: true,
    },
  ];
  await Notification.insertMany(notificationsData);

  // 9. Seed Negotiation History
  await NegotiationHistory.insertMany([
    {
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      quotation: quotations[0]._id,
      productName: 'Enterprise Engineering Laptop',
      currentPrice: 45000,
      targetPrice: 43500,
      previousPrice: 46200,
      tone: 'Long-Term Partnership',
      generatedMessage:
        'Dear Rajesh Kulkarni,\n\nThank you for your quotation (QT-APX-2026-01) for 50 Enterprise Engineering Laptops at ₹45,000/unit. Given our multi-quarter hardware roadmap at NexaTech Manufacturing, could we optimize the rate toward ₹43,500/unit while retaining the 24-month warranty and 5-day delivery?',
      finalMessage:
        'Dear Rajesh Kulkarni,\n\nThank you for your quotation (QT-APX-2026-01) for 50 Enterprise Engineering Laptops at ₹45,000/unit. Given our multi-quarter hardware roadmap at NexaTech Manufacturing, could we optimize the rate toward ₹43,500/unit while retaining the 24-month warranty and 5-day delivery?',
      status: 'Saved',
      confirmedByUser: false,
      createdBy: managerUser._id,
      isDemoData: true,
    },
    {
      vendor: vMap['ABC Supplies']._id,
      quotation: quotations[7]._id,
      productName: 'SS304 Industrial Fasteners Kit',
      currentPrice: 395,
      targetPrice: 345,
      previousPrice: 340,
      tone: 'Firm & Data-Driven',
      generatedMessage:
        'Dear Harish Verma,\n\nYour latest quotation (QT-ABC-2026-07) reflects a 16.2% increase from ₹340 to ₹395 per unit. Comparable DIN-certified offers are priced near ₹355/unit with faster lead times. Please revise your offer toward ₹345/unit to remain competitive.',
      finalMessage:
        'Dear Harish Verma,\n\nYour latest quotation (QT-ABC-2026-07) reflects a 16.2% increase from ₹340 to ₹395 per unit. Comparable DIN-certified offers are priced near ₹355/unit with faster lead times. Please revise your offer toward ₹345/unit to remain competitive.',
      status: 'Confirmed & Sent',
      confirmedByUser: true,
      sentAt: daysAgo(2),
      createdBy: adminUser._id,
      isDemoData: true,
    },
  ]);

  // 10. Seed Persistent Agent Memory
  await AgentMemory.insertMany([
    {
      company: 'NexaTech Manufacturing',
      scope: 'organization',
      memoryType: 'vendor_preference',
      vendor: vMap['Apex Microsystems Pvt Ltd']._id,
      vendorName: 'Apex Microsystems Pvt Ltd',
      category: 'Electronics',
      productName: 'Enterprise Engineering Laptop',
      title: 'Preferred Strategic Hardware Supplier: Apex Microsystems',
      summary:
        'Consistently delivered 94%+ quality and 93%+ on-time SLA across 18 orders. Preferred for mission-critical engineering hardware when reliability outweighs marginal discount.',
      structuredData: { preferredPaymentTerms: 'Net 45', minWarrantyMonths: 24 },
      confidence: 95,
      createdBy: managerUser._id,
    },
    {
      company: 'NexaTech Manufacturing',
      scope: 'organization',
      memoryType: 'performance_insight',
      vendor: vMap['BudgetTech Distributors']._id,
      vendorName: 'BudgetTech Distributors',
      category: 'Electronics',
      productName: 'Enterprise Engineering Laptop',
      title: 'Caution: BudgetTech Lowest-Price Trap History',
      summary:
        'Despite quoting lowest unit pricing, BudgetTech incurred 4.8-day average delays and 42% late delivery rate across 12 deliveries, plus missing compliance docs.',
      structuredData: { delayRatePercent: 42, status: 'Probation' },
      confidence: 92,
      createdBy: adminUser._id,
    },
    {
      company: 'NexaTech Manufacturing',
      scope: 'organization',
      memoryType: 'approved_recommendation',
      vendor: vMap['Kaveri Precision Electronics']._id,
      vendorName: 'Kaveri Precision Electronics',
      category: 'Electronics',
      productName: 'Industrial IoT PCB Controller v4',
      title: 'Approved PCB Fabrication Partner (Kaveri Precision)',
      summary:
        'Automated AOI testing (<0.5% defect rate) approved by operations leadership for production IoT controller batches.',
      structuredData: { unitPriceBenchmark: 1280 },
      confidence: 94,
      createdBy: adminUser._id,
    },
  ]);

  // 11. Seed Proactive Monitoring Config & Initial Pending Approval Request for PO-NT-260110
  await MonitoringConfig.create({
    company: 'NexaTech Manufacturing',
    enabled: true,
    intervalMinutes: 15,
    rules: {
      contractRenewalWindowDays: 30,
      priceSpikeThresholdPercent: 10,
      minPerformanceScoreThreshold: 72,
      complaintsSpikeThreshold: 2,
      checkDelayedPOs: true,
    },
    lastRunAt: daysAgo(1),
    lastRunSummary: { triggeredBy: 'initial-seed', findingsCount: 4 },
  });

  const pendingPo = await PurchaseOrder.findOne({ poNumber: 'PO-NT-260110' }).lean();
  if (pendingPo) {
    await ApprovalRequest.create({
      requestCode: 'APR-260110',
      actionType: 'Purchase Order Approval',
      agentResponsible: 'Procurement Execution Agent',
      title: `Approve PO ${pendingPo.poNumber} — Apex Microsystems Pvt Ltd (50 × Enterprise Engineering Laptop)`,
      description: `Requires procurement manager authorization to commit ₹${Number(
        pendingPo.totalValue
      ).toLocaleString('en-IN')} (incl. GST).`,
      supportingEvidence: {
        poNumber: pendingPo.poNumber,
        vendorName: 'Apex Microsystems Pvt Ltd',
        totalValue: pendingPo.totalValue,
      },
      estimatedFinancialImpact: pendingPo.totalValue,
      targetModel: 'PurchaseOrder',
      targetId: pendingPo._id,
      status: 'Pending',
      requestedBy: managerUser._id,
      company: 'NexaTech Manufacturing',
    });
  }

  // 12. Seed Demo Vendor Portal: ABC Electronics (Approved) + Horizon Tech (Pending Approval) + Apex Vendor Login
  const abcVendor = await Vendor.create({
    vendorName: 'Rohan Malhotra',
    ownerName: 'Rohan Malhotra',
    companyName: 'ABC Electronics',
    businessType: 'Private Limited',
    email: 'vendor@abcelectronics.in',
    phone: '+91 98455 77110',
    altPhone: '+91 80 4112 9090',
    address: 'Plot 42, SP Road Electronics Hub, Bengaluru',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560002',
    country: 'India',
    businessCategory: 'Electronics',
    productCategories: ['Laptops', 'Monitors', 'Keyboards and Mice', 'Printers', 'Computer Accessories', 'Networking Equipment'],
    brandsSupplied: ['Dell', 'HP', 'Lenovo', 'Logitech', 'LG', 'TP-Link'],
    productsSupplied: [
      'Business Pro Laptop 14"',
      'UltraSharp 27" 4K Monitor',
      'Wireless Mechanical Keyboard & Mouse Kit',
      'Enterprise LaserJet Duplex Printer',
      'Managed Gigabit 24-Port Switch',
      'USB-C 100W Multi-Port Dock',
    ],
    monthlySupplyCapacity: 1500,
    minOrderQuantity: 5,
    businessDescription: 'Authorized enterprise IT hardware & electronics distributor serving South & West India.',
    registrationDate: daysAgo(240),
    contractExpiry: daysFromNow(290),
    paymentTerms: 'Net 30',
    deliveryStats: { totalDeliveries: 10, onTimeDeliveries: 9, avgDelayDays: 0.4 },
    qualityRating: 91,
    reliabilityRating: 90,
    deliveryRating: 90,
    status: 'Active',
    verificationStatus: 'APPROVED',
    accountStatus: 'ACTIVE',
    documentsComplete: true,
    missingDocuments: [],
    gstNumber: '29AAACA9942E1Z7',
    panNumber: 'AAACA9942E',
    verificationDocuments: {
      gstCertificateUrl: 'verified-demo-gst-abc.pdf',
      businessRegistrationUrl: 'verified-demo-reg-abc.pdf',
      panDocumentUrl: 'verified-demo-pan-abc.pdf',
    },
    bankDetails: {
      bankName: 'HDFC Bank Ltd',
      accountHolder: 'ABC Electronics Pvt Ltd',
      accountNumberMasked: 'XXXX XXXX 4821',
      ifscCode: 'HDFC0000142',
    },
    isDemoData: true,
  });

  const abcVendorUser = await User.create({
    name: 'Rohan Malhotra',
    email: 'vendor@abcelectronics.in',
    password: 'Vendor@123',
    role: 'vendor',
    vendorId: abcVendor._id,
    accountStatus: 'ACTIVE',
    company: 'ABC Electronics',
    department: 'Vendor Portal',
    lastLogin: new Date(),
  });
  abcVendor.userAccount = abcVendorUser._id;
  await abcVendor.save();

  // Secondary approved vendor account for Apex Microsystems (to test strict vendor-to-vendor isolation)
  const apexV = vMap['Apex Microsystems Pvt Ltd'];
  const apexVendorUser = await User.create({
    name: apexV.vendorName,
    email: 'vendor@apexmicrosystems.in',
    password: 'Vendor@123',
    role: 'vendor',
    vendorId: apexV._id,
    accountStatus: 'ACTIVE',
    company: apexV.companyName,
    department: 'Vendor Portal',
  });
  apexV.userAccount = apexVendorUser._id;
  await apexV.save();

  // Pending vendor registration for Admin Approval demo
  const pendingVendor = await Vendor.create({
    vendorName: 'Siddharth Rao',
    ownerName: 'Siddharth Rao',
    companyName: 'Horizon Tech Supplies',
    businessType: 'LLP',
    email: 'pending@horizontech.in',
    phone: '+91 97401 33221',
    address: 'Madhapur Cyber Towers Lane, Hyderabad',
    city: 'Hyderabad',
    state: 'Telangana',
    pinCode: '500081',
    country: 'India',
    businessCategory: 'Electronics',
    productCategories: ['Laptops', 'Monitors', 'Electronic Components'],
    brandsSupplied: ['Asus', 'Acer', 'Samsung'],
    productsSupplied: ['Commercial Displays', 'Workstation Laptops'],
    monthlySupplyCapacity: 400,
    minOrderQuantity: 10,
    businessDescription: 'Regional IT hardware and commercial display supplier applying for VendorIQ onboarding.',
    contractExpiry: daysFromNow(365),
    gstNumber: '36AABCH5512Q1Z2',
    panNumber: 'AABCH5512Q',
    status: 'Inactive',
    verificationStatus: 'PENDING_APPROVAL',
    accountStatus: 'PENDING_APPROVAL',
    documentsComplete: false,
    missingDocuments: ['GST Certificate'],
    qualityRating: 0,
    reliabilityRating: 0,
    deliveryRating: 0,
    isDemoData: true,
  });

  const pendingVendorUser = await User.create({
    name: 'Siddharth Rao',
    email: 'pending@horizontech.in',
    password: 'Vendor@123',
    role: 'vendor',
    vendorId: pendingVendor._id,
    accountStatus: 'PENDING_APPROVAL',
    company: 'Horizon Tech Supplies',
    department: 'Vendor Portal',
  });
  pendingVendor.userAccount = pendingVendorUser._id;
  await pendingVendor.save();

  // Seed 8 Products & Inventory for ABC Electronics
  await Product.insertMany([
    {
      vendor: abcVendor._id,
      productName: 'Business Pro Laptop 14"',
      sku: 'ABC-LPT-1401',
      category: 'Laptops',
      brand: 'Dell',
      description: '14-inch FHD IPS, Core i7 13th Gen, 16GB DDR5, 512GB NVMe SSD',
      availableQuantity: 145,
      unitPrice: 46500,
      minOrderQuantity: 5,
      estimatedDeliveryDays: 4,
      isDemoData: true,
    },
    {
      vendor: abcVendor._id,
      productName: 'UltraSharp 27" 4K Monitor',
      sku: 'ABC-MON-2704',
      category: 'Monitors',
      brand: 'LG',
      description: '27-inch 4K UHD IPS Monitor with USB-C 65W PD & Height Stand',
      availableQuantity: 82,
      unitPrice: 21500,
      minOrderQuantity: 5,
      estimatedDeliveryDays: 5,
      isDemoData: true,
    },
    {
      vendor: abcVendor._id,
      productName: 'Wireless Mechanical Keyboard & Mouse Kit',
      sku: 'ABC-KEY-3012',
      category: 'Keyboards and Mice',
      brand: 'Logitech',
      description: 'Dual-mode Bluetooth + 2.4GHz silent tactile combo',
      availableQuantity: 14, // Low stock!
      unitPrice: 3450,
      minOrderQuantity: 10,
      estimatedDeliveryDays: 3,
      isDemoData: true,
    },
    {
      vendor: abcVendor._id,
      productName: 'Enterprise LaserJet Duplex Printer',
      sku: 'ABC-PRT-4410',
      category: 'Printers',
      brand: 'HP',
      description: '40 ppm network duplex monochrome laser printer',
      availableQuantity: 28,
      unitPrice: 24900,
      minOrderQuantity: 2,
      estimatedDeliveryDays: 6,
      isDemoData: true,
    },
    {
      vendor: abcVendor._id,
      productName: 'Managed Gigabit 24-Port Switch',
      sku: 'ABC-NET-2400',
      category: 'Networking Equipment',
      brand: 'TP-Link',
      description: '24-Port Gigabit L2+ Managed PoE+ Rackmount Switch',
      availableQuantity: 0, // Out of stock!
      unitPrice: 18900,
      minOrderQuantity: 4,
      estimatedDeliveryDays: 7,
      isDemoData: true,
    },
    {
      vendor: abcVendor._id,
      productName: 'USB-C 100W Multi-Port Dock',
      sku: 'ABC-ACC-1009',
      category: 'Computer Accessories',
      brand: 'Lenovo',
      description: '11-in-1 Dual 4K HDMI, Gigabit Ethernet, 100W PD Hub',
      availableQuantity: 210,
      unitPrice: 4100,
      minOrderQuantity: 10,
      estimatedDeliveryDays: 3,
      isDemoData: true,
    },
  ]);

  // Seed 20 Sample Orders for ABC Electronics across all statuses & last 5 months
  const abcOrderBlueprints = [
    { num: 'PO-ABC-2601', item: 'Business Pro Laptop 14"', cat: 'Laptops', qty: 15, price: 46500, status: 'DELIVERED', ago: 138, expAgo: 131, actAgo: 131, delay: 0 },
    { num: 'PO-ABC-2602', item: 'UltraSharp 27" 4K Monitor', cat: 'Monitors', qty: 20, price: 21500, status: 'DELIVERED', ago: 122, expAgo: 115, actAgo: 115, delay: 0 },
    { num: 'PO-ABC-2603', item: 'Wireless Mechanical Keyboard & Mouse Kit', cat: 'Keyboards and Mice', qty: 60, price: 3450, status: 'COMPLETED', ago: 108, expAgo: 103, actAgo: 103, delay: 0 },
    { num: 'PO-ABC-2604', item: 'Enterprise LaserJet Duplex Printer', cat: 'Printers', qty: 6, price: 24900, status: 'DELIVERED', ago: 94, expAgo: 88, actAgo: 86, delay: 2 },
    { num: 'PO-ABC-2605', item: 'Managed Gigabit 24-Port Switch', cat: 'Networking Equipment', qty: 10, price: 18900, status: 'COMPLETED', ago: 80, expAgo: 73, actAgo: 73, delay: 0 },
    { num: 'PO-ABC-2606', item: 'USB-C 100W Multi-Port Dock', cat: 'Computer Accessories', qty: 50, price: 4100, status: 'DELIVERED', ago: 68, expAgo: 64, actAgo: 64, delay: 0 },
    { num: 'PO-ABC-2607', item: 'Business Pro Laptop 14"', cat: 'Laptops', qty: 25, price: 46500, status: 'COMPLETED', ago: 54, expAgo: 48, actAgo: 48, delay: 0 },
    { num: 'PO-ABC-2608', item: 'UltraSharp 27" 4K Monitor', cat: 'Monitors', qty: 12, price: 21500, status: 'DELIVERED', ago: 42, expAgo: 36, actAgo: 36, delay: 0 },
    { num: 'PO-ABC-2609', item: 'Enterprise LaserJet Duplex Printer', cat: 'Printers', qty: 4, price: 24900, status: 'CANCELLED', ago: 36, expAgo: 30, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2610', item: 'USB-C 100W Multi-Port Dock', cat: 'Computer Accessories', qty: 40, price: 4100, status: 'DELIVERED', ago: 29, expAgo: 25, actAgo: 25, delay: 0 },
    { num: 'PO-ABC-2611', item: 'Business Pro Laptop 14"', cat: 'Laptops', qty: 18, price: 46500, status: 'IN_TRANSIT', ago: 12, expAgo: -2, actAgo: null, delay: 0, ship: 'BlueDart Express' },
    { num: 'PO-ABC-2612', item: 'Managed Gigabit 24-Port Switch', cat: 'Networking Equipment', qty: 8, price: 18900, status: 'IN_TRANSIT', ago: 10, expAgo: -3, actAgo: null, delay: 0, ship: 'Delhivery B2B' },
    { num: 'PO-ABC-2613', item: 'UltraSharp 27" 4K Monitor', cat: 'Monitors', qty: 16, price: 21500, status: 'DISPATCHED', ago: 8, expAgo: -4, actAgo: null, delay: 0, ship: 'SafeExpress Cargo' },
    { num: 'PO-ABC-2614', item: 'Wireless Mechanical Keyboard & Mouse Kit', cat: 'Keyboards and Mice', qty: 45, price: 3450, status: 'READY_FOR_DISPATCH', ago: 6, expAgo: -5, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2615', item: 'Enterprise LaserJet Duplex Printer', cat: 'Printers', qty: 5, price: 24900, status: 'PROCESSING', ago: 5, expAgo: -5, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2616', item: 'USB-C 100W Multi-Port Dock', cat: 'Computer Accessories', qty: 35, price: 4100, status: 'PROCESSING', ago: 4, expAgo: -6, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2617', item: 'Business Pro Laptop 14"', cat: 'Laptops', qty: 12, price: 46500, status: 'ACCEPTED', ago: 3, expAgo: -7, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2618', item: 'UltraSharp 27" 4K Monitor', cat: 'Monitors', qty: 10, price: 21500, status: 'ACCEPTED', ago: 2, expAgo: -7, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2619', item: 'Business Pro Laptop 14"', cat: 'Laptops', qty: 20, price: 46500, status: 'NEW', ago: 1, expAgo: -6, actAgo: null, delay: 0 },
    { num: 'PO-ABC-2620', item: 'Managed Gigabit 24-Port Switch', cat: 'Networking Equipment', qty: 12, price: 18900, status: 'NEW', ago: 0, expAgo: -7, actAgo: null, delay: 0 },
  ];

  const abcCreatedOrders = [];
  for (const b of abcOrderBlueprints) {
    const expDate = b.expAgo >= 0 ? daysAgo(b.expAgo) : daysFromNow(Math.abs(b.expAgo));
    const poDoc = new PurchaseOrder({
      poNumber: b.num,
      vendor: abcVendor._id,
      items: [{ productName: b.item, category: b.cat, quantity: b.qty, unitPrice: b.price, taxPercent: 18 }],
      expectedDeliveryDate: expDate,
      actualDeliveryDate: b.actAgo != null ? daysAgo(b.actAgo) : null,
      deliveryDelayDays: b.delay,
      status: b.status,
      paymentTerms: 'Net 30',
      createdBy: managerUser._id,
      approvedBy: adminUser._id,
      statusHistory: [
        {
          previousStatus: 'Pending Approval',
          newStatus: 'NEW',
          updatedBy: adminUser._id,
          updatedByName: adminUser.name,
          updatedByRole: 'admin',
          remarks: 'Order approved and issued to ABC Electronics.',
          timestamp: daysAgo(b.ago),
        },
        ...(b.status !== 'NEW'
          ? [
              {
                previousStatus: 'NEW',
                newStatus: b.status,
                updatedBy: abcVendorUser._id,
                updatedByName: 'ABC Electronics',
                updatedByRole: 'vendor',
                remarks: `Status progressed to ${b.status}.`,
                timestamp: daysAgo(Math.max(0, b.ago - 1)),
              },
            ]
          : []),
      ],
      createdAt: daysAgo(b.ago),
      isDemoData: true,
    });
    await poDoc.save();
    abcCreatedOrders.push({ doc: poDoc, spec: b });

    if (b.ship) {
      await Shipment.create({
        purchaseOrder: poDoc._id,
        vendor: abcVendor._id,
        courierName: b.ship,
        trackingNumber: `TRK-${b.num.slice(-4)}889`,
        trackingUrl: '',
        dispatchDate: daysAgo(Math.max(1, b.ago - 2)),
        expectedDeliveryDate: expDate,
        shipmentStatus: b.status === 'DISPATCHED' ? 'DISPATCHED' : 'IN_TRANSIT',
        isDemoData: true,
      });
    }
  }

  // Performance records for ABC Electronics delivered orders
  const abcDelivered = abcCreatedOrders.filter((x) => ['DELIVERED', 'COMPLETED'].includes(x.spec.status));
  await PerformanceRecord.insertMany(
    abcDelivered.map((x) => ({
      vendor: abcVendor._id,
      purchaseOrder: x.doc._id,
      recordDate: x.doc.actualDeliveryDate || new Date(),
      onTimeDelivery: x.spec.delay === 0,
      deliveryDelayDays: x.spec.delay,
      qualityScore: x.spec.delay === 0 ? 92 : 85,
      reliabilityScore: x.spec.delay === 0 ? 91 : 82,
      complaintsCount: 0,
      notes: `Fulfilled ${x.spec.num} (${x.spec.item})`,
      isDemoData: true,
    }))
  );

  // Invoices for ABC Electronics
  await Invoice.insertMany([
    {
      invoiceNumber: 'INV-ABC-2601',
      vendor: abcVendor._id,
      purchaseOrder: abcCreatedOrders[0].doc._id,
      invoiceDate: daysAgo(130),
      invoiceAmount: abcCreatedOrders[0].doc.subtotal,
      taxAmount: abcCreatedOrders[0].doc.taxTotal,
      dueDate: daysAgo(100),
      paymentStatus: 'Paid',
      paymentMethod: 'RTGS Bank Transfer',
      isDemoData: true,
    },
    {
      invoiceNumber: 'INV-ABC-2605',
      vendor: abcVendor._id,
      purchaseOrder: abcCreatedOrders[4].doc._id,
      invoiceDate: daysAgo(72),
      invoiceAmount: abcCreatedOrders[4].doc.subtotal,
      taxAmount: abcCreatedOrders[4].doc.taxTotal,
      dueDate: daysAgo(42),
      paymentStatus: 'Paid',
      paymentMethod: 'NEFT',
      isDemoData: true,
    },
    {
      invoiceNumber: 'INV-ABC-2607',
      vendor: abcVendor._id,
      purchaseOrder: abcCreatedOrders[6].doc._id,
      invoiceDate: daysAgo(45),
      invoiceAmount: abcCreatedOrders[6].doc.subtotal,
      taxAmount: abcCreatedOrders[6].doc.taxTotal,
      dueDate: daysAgo(15),
      paymentStatus: 'Processing',
      paymentMethod: 'NEFT',
      isDemoData: true,
    },
    {
      invoiceNumber: 'INV-ABC-2610',
      vendor: abcVendor._id,
      purchaseOrder: abcCreatedOrders[9].doc._id,
      invoiceDate: daysAgo(24),
      invoiceAmount: abcCreatedOrders[9].doc.subtotal,
      taxAmount: abcCreatedOrders[9].doc.taxTotal,
      dueDate: daysFromNow(6),
      paymentStatus: 'Pending',
      paymentMethod: 'NEFT / RTGS',
      isDemoData: true,
    },
  ]);

  // Quotations & RFQs for ABC Electronics
  await Quotation.create([
    {
      quotationNumber: 'RFQ-NT-2601',
      vendor: abcVendor._id,
      requestedBy: managerUser._id,
      isQuotationRequest: true,
      productName: 'Enterprise Engineering Laptop',
      category: 'Electronics',
      specifications: 'Core i7 / Ultra 7, 16GB RAM, 512GB NVMe SSD, 2-year onsite warranty',
      quantity: 50,
      unitPrice: 0,
      taxPercent: 18,
      deliveryDays: 5,
      status: 'Pending',
      comparisonGroup: 'Enterprise Engineering Laptop',
      validUntil: daysFromNow(10),
      isDemoData: true,
    },
    {
      quotationNumber: 'QT-ABC-EL-01',
      vendor: abcVendor._id,
      productName: 'UltraSharp 27" 4K Monitor',
      category: 'Electronics',
      specifications: '27" 4K UHD IPS, USB-C 65W PD',
      quantity: 25,
      unitPrice: 21200,
      taxPercent: 18,
      deliveryCharges: 1500,
      deliveryDays: 5,
      warrantyMonths: 36,
      paymentTerms: 'Net 30',
      status: 'Submitted',
      comparisonGroup: 'Workstation Monitors',
      isDemoData: true,
    },
  ]);

  // Vendor-specific Notifications for ABC Electronics
  await Notification.insertMany([
    {
      category: 'New PO',
      recipientRole: 'vendor',
      vendor: abcVendor._id,
      vendorName: 'ABC Electronics',
      title: 'New Purchase Order Received: PO-ABC-2620',
      description: 'NexaTech Manufacturing issued PO-ABC-2620 for 12 × Managed Gigabit 24-Port Switch.',
      severity: 'medium',
      recommendedAction: 'Review and accept PO-ABC-2620 in New Orders.',
      alertDate: daysAgo(0),
      isDemoData: true,
    },
    {
      category: 'New PO',
      recipientRole: 'vendor',
      vendor: abcVendor._id,
      vendorName: 'ABC Electronics',
      title: 'New Purchase Order Received: PO-ABC-2619',
      description: 'NexaTech Manufacturing issued PO-ABC-2619 for 20 × Business Pro Laptop 14".',
      severity: 'medium',
      recommendedAction: 'Accept or respond to PO-ABC-2619 within 24 hours.',
      alertDate: daysAgo(1),
      isDemoData: true,
    },
    {
      category: 'Quotation Request',
      recipientRole: 'vendor',
      vendor: abcVendor._id,
      vendorName: 'ABC Electronics',
      title: 'Quotation Request (RFQ-NT-2601): 50 × Enterprise Engineering Laptop',
      description: 'Procurement Manager Ananya Sharma requested a quotation before deadline.',
      severity: 'medium',
      recommendedAction: 'Submit your unit price, taxes, and delivery timeline in Quotations.',
      alertDate: daysAgo(1),
      isDemoData: true,
    },
    {
      category: 'Payment Update',
      recipientRole: 'vendor',
      vendor: abcVendor._id,
      vendorName: 'ABC Electronics',
      title: 'Invoice INV-ABC-2607 Moved to Processing',
      description: 'Payout for INV-ABC-2607 is scheduled in the next NEFT batch.',
      severity: 'low',
      recommendedAction: 'Track payout status in Invoices & Payments.',
      alertDate: daysAgo(2),
      isDemoData: true,
    },
    {
      category: 'Vendor Registration',
      recipientRole: 'admin',
      vendor: pendingVendor._id,
      vendorName: 'Horizon Tech Supplies',
      title: 'Pending Vendor Registration: Horizon Tech Supplies',
      description: 'Siddharth Rao submitted onboarding details for Horizon Tech Supplies.',
      severity: 'medium',
      recommendedAction: 'Review in Admin Vendor Management to approve or reject.',
      alertDate: daysAgo(1),
      isDemoData: true,
    },
  ]);

  // Seed Support Ticket for ABC Electronics
  await SupportTicket.create({
    ticketNumber: 'SUP-260401',
    vendor: abcVendor._id,
    createdBy: abcVendorUser._id,
    subject: 'Update NEFT settlement schedule for Q4 orders',
    category: 'Payment & Invoice',
    priority: 'Medium',
    status: 'In Review',
    messages: [
      {
        senderRole: 'vendor',
        senderName: 'ABC Electronics',
        message: 'Hello team, please confirm when INV-ABC-2607 batch settlement will clear.',
        createdAt: daysAgo(2),
      },
      {
        senderRole: 'admin',
        senderName: 'Vikram Deshmukh',
        message: 'We have queued INV-ABC-2607 under Processing for this Friday NEFT run.',
        createdAt: daysAgo(1),
      },
    ],
  });

  return {
    seeded: true,
    message: 'NexaTech Manufacturing demonstration dataset seeded successfully.',
    counts: {
      vendors: vendors.length,
      quotations: quotations.length,
      purchaseOrders: poSpecs.length,
      performanceRecords: perfRecords.length,
      notifications: notificationsData.length,
    },
  };
};

module.exports = { seedDemoData };
