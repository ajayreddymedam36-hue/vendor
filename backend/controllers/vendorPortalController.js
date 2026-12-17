const PurchaseOrder = require('../models/PurchaseOrder');
const Quotation = require('../models/Quotation');
const Product = require('../models/Product');
const Shipment = require('../models/Shipment');
const Invoice = require('../models/Invoice');
const Notification = require('../models/Notification');
const PerformanceRecord = require('../models/PerformanceRecord');
const SupportTicket = require('../models/SupportTicket');
const Vendor = require('../models/Vendor');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { extractQuotationFromFile } = require('../services/quotationExtractor');

// Status normalization helpers so legacy & new statuses aggregate accurately
const isNewStatus = (s) => ['NEW', 'Approved', 'Ordered'].includes(s);
const isAcceptedStatus = (s) => s === 'ACCEPTED';
const isProcessingStatus = (s) => ['PROCESSING', 'READY_FOR_DISPATCH'].includes(s);
const isTransitStatus = (s) => ['DISPATCHED', 'IN_TRANSIT', 'Shipped'].includes(s);
const isDeliveredStatus = (s) => ['DELIVERED', 'Delivered', 'COMPLETED'].includes(s);
const isCancelledStatus = (s) => ['CANCELLED', 'Cancelled', 'REJECTED'].includes(s);

const computeVendorPerformanceMetrics = async (vendor, orders, perfRecords) => {
  const totalOrders = orders.length;
  const deliveredOrders = orders.filter((o) => isDeliveredStatus(o.status));
  const rejectedOrders = orders.filter((o) => o.status === 'REJECTED');
  const activeOrFulfilled = orders.filter((o) => !['Draft', 'Pending Approval'].includes(o.status));

  const fulfilledCount = deliveredOrders.length;
  const completionRate = activeOrFulfilled.length
    ? Math.round((fulfilledCount / activeOrFulfilled.length) * 100)
    : 0;
  const rejectionRate = activeOrFulfilled.length
    ? Math.round((rejectedOrders.length / activeOrFulfilled.length) * 100)
    : 0;

  let onTimeDeliveryRate = 0;
  let avgDeliveryDays = 0;
  let avgQualityRating = vendor.qualityRating || 0;

  if (perfRecords.length > 0) {
    const onTimeCount = perfRecords.filter((p) => p.onTimeDelivery).length;
    onTimeDeliveryRate = Math.round((onTimeCount / perfRecords.length) * 100);
    avgQualityRating = Math.round(
      perfRecords.reduce((s, p) => s + (p.qualityScore || 0), 0) / perfRecords.length
    );
  } else if (deliveredOrders.length > 0) {
    const onTimeDelivered = deliveredOrders.filter((o) => (o.deliveryDelayDays || 0) === 0).length;
    onTimeDeliveryRate = Math.round((onTimeDelivered / deliveredOrders.length) * 100);
  }

  if (deliveredOrders.length > 0) {
    const durations = deliveredOrders
      .filter((o) => o.actualDeliveryDate && o.createdAt)
      .map((o) =>
        Math.max(1, Math.round((new Date(o.actualDeliveryDate) - new Date(o.createdAt)) / (1000 * 60 * 60 * 24)))
      );
    if (durations.length > 0) {
      avgDeliveryDays = Number((durations.reduce((s, d) => s + d, 0) / durations.length).toFixed(1));
    }
  }

  const reliability = vendor.reliabilityRating || onTimeDeliveryRate || 0;
  const performanceScore =
    perfRecords.length > 0 || deliveredOrders.length > 0
      ? Math.round(avgQualityRating * 0.35 + reliability * 0.35 + onTimeDeliveryRate * 0.3)
      : 0;

  return {
    totalOrders,
    fulfilledOrders: fulfilledCount,
    onTimeDeliveryRate,
    avgDeliveryDays,
    avgQualityRating,
    reliabilityRating: reliability,
    completionRate,
    rejectionRate,
    performanceScore,
    hasSufficientData: perfRecords.length > 0 || deliveredOrders.length > 0,
  };
};

// 1. VENDOR DASHBOARD
const getVendorDashboard = async (req, res, next) => {
  try {
    const vendorId = req.vendorId;
    const [orders, notifications, perfRecords, vendor] = await Promise.all([
      PurchaseOrder.find({
        vendor: vendorId,
        status: { $nin: ['Draft', 'Pending Approval'] },
      })
        .sort({ createdAt: -1 })
        .lean(),
      Notification.find({
        $or: [{ vendor: vendorId, recipientRole: 'vendor' }, { recipientId: req.user._id }],
      })
        .sort({ alertDate: -1 })
        .limit(10)
        .lean(),
      PerformanceRecord.find({ vendor: vendorId }).sort({ recordDate: -1 }).lean(),
      Vendor.findById(vendorId).lean(),
    ]);

    const kpis = {
      totalOrders: orders.length,
      newOrders: orders.filter((o) => isNewStatus(o.status)).length,
      acceptedOrders: orders.filter((o) => isAcceptedStatus(o.status)).length,
      processingOrders: orders.filter((o) => isProcessingStatus(o.status)).length,
      inTransitOrders: orders.filter((o) => isTransitStatus(o.status)).length,
      deliveredOrders: orders.filter((o) => isDeliveredStatus(o.status)).length,
      cancelledOrders: orders.filter((o) => isCancelledStatus(o.status)).length,
      totalOrderValue: orders
        .filter((o) => !isCancelledStatus(o.status))
        .reduce((s, o) => s + (o.totalValue || 0), 0),
    };

    const statusOverview = [
      { status: 'New Orders', count: kpis.newOrders },
      { status: 'Accepted', count: kpis.acceptedOrders },
      { status: 'Processing', count: orders.filter((o) => o.status === 'PROCESSING' || o.status === 'READY_FOR_DISPATCH').length },
      { status: 'Dispatched', count: orders.filter((o) => o.status === 'DISPATCHED').length },
      { status: 'In Transit', count: orders.filter((o) => o.status === 'IN_TRANSIT' || o.status === 'Shipped').length },
      { status: 'Delivered', count: kpis.deliveredOrders },
      { status: 'Cancelled', count: kpis.cancelledOrders },
    ];

    // Monthly Analytics
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyMap = new Map();
    for (const o of orders) {
      const d = new Date(o.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const month = `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
      if (!monthlyMap.has(key)) {
        monthlyMap.set(key, { key, month, ordersCount: 0, revenue: 0, delivered: 0, pending: 0 });
      }
      const row = monthlyMap.get(key);
      row.ordersCount += 1;
      if (!isCancelledStatus(o.status)) row.revenue += o.totalValue || 0;
      if (isDeliveredStatus(o.status)) row.delivered += 1;
      else if (!isCancelledStatus(o.status)) row.pending += 1;
    }

    const monthlyAnalytics = Array.from(monthlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));
    const statusDistribution = statusOverview.filter((s) => s.count > 0);
    const performance = await computeVendorPerformanceMetrics(vendor, orders, perfRecords);

    res.json({
      success: true,
      data: {
        vendor: {
          id: vendor._id,
          companyName: vendor.companyName,
          ownerName: vendor.ownerName || vendor.vendorName,
          verificationStatus: vendor.verificationStatus,
          accountStatus: vendor.accountStatus,
          isDemoData: vendor.isDemoData,
        },
        kpis,
        statusOverview,
        recentOrders: orders.slice(0, 6),
        monthlyAnalytics,
        statusDistribution,
        notifications,
        performance,
      },
    });
  } catch (error) {
    next(error);
  }
};

// 2. VENDOR ORDERS & TRACKING
const getVendorOrders = async (req, res, next) => {
  try {
    const { status = 'All', search = '', sortBy = 'newest' } = req.query;
    const filter = {
      vendor: req.vendorId,
      status: { $nin: ['Draft', 'Pending Approval'] },
    };

    if (status === 'New') filter.status = { $in: ['NEW', 'Approved', 'Ordered'] };
    else if (status === 'Accepted') filter.status = 'ACCEPTED';
    else if (status === 'Processing') filter.status = { $in: ['PROCESSING', 'READY_FOR_DISPATCH'] };
    else if (status === 'Dispatched') filter.status = 'DISPATCHED';
    else if (status === 'In Transit') filter.status = { $in: ['IN_TRANSIT', 'Shipped'] };
    else if (status === 'Delivered') filter.status = { $in: ['DELIVERED', 'Delivered', 'COMPLETED'] };
    else if (status === 'Cancelled') filter.status = { $in: ['CANCELLED', 'Cancelled', 'REJECTED'] };

    if (search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      filter.$or = [{ poNumber: rx }, { 'items.productName': rx }, { status: rx }];
    }

    let sortObj = { createdAt: -1 };
    if (sortBy === 'amountDesc') sortObj = { totalValue: -1 };
    else if (sortBy === 'amountAsc') sortObj = { totalValue: 1 };
    else if (sortBy === 'deliveryAsc') sortObj = { expectedDeliveryDate: 1 };

    const orders = await PurchaseOrder.find(filter)
      .select('-approvalNotes -notes') // hide internal procurement notes
      .sort(sortObj)
      .lean();

    res.json({ success: true, data: orders });
  } catch (error) {
    next(error);
  }
};

const getVendorOrderById = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findOne({
      _id: req.params.id,
      vendor: req.vendorId,
      status: { $nin: ['Draft', 'Pending Approval'] },
    })
      .select('-approvalNotes -notes')
      .populate('createdBy', 'name email company department')
      .lean();

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found for your vendor account.' });
    }

    const shipment = await Shipment.findOne({ purchaseOrder: order._id, vendor: req.vendorId }).lean();
    const invoices = await Invoice.find({ purchaseOrder: order._id, vendor: req.vendorId }).lean();

    res.json({
      success: true,
      data: { order, shipment, invoices },
    });
  } catch (error) {
    next(error);
  }
};

const acceptVendorOrder = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (!isNewStatus(order.status)) {
      return res.status(400).json({ success: false, message: `Order cannot be accepted from status "${order.status}".` });
    }

    const prev = order.status;
    order.status = 'ACCEPTED';
    order.statusHistory.push({
      previousStatus: prev,
      newStatus: 'ACCEPTED',
      updatedBy: req.user._id,
      updatedByName: req.vendor.companyName,
      updatedByRole: 'vendor',
      remarks: req.body.remarks || 'Order accepted by supplier.',
      timestamp: new Date(),
    });
    await order.save();

    await Notification.create({
      category: 'Order Change',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `Order Accepted: ${order.poNumber} (${req.vendor.companyName})`,
      description: `${req.vendor.companyName} accepted ${order.poNumber} for fulfillment.`,
      severity: 'low',
      recommendedAction: 'Monitor processing and dispatch milestone.',
      alertDate: new Date(),
    });

    await AgentExecutionLog.create({
      missionCode: order.poNumber,
      agentId: 'execution_agent',
      agentName: 'Procurement Execution Agent',
      eventType: 'TOOL_CALL',
      status: 'Completed',
      message: `Vendor ${req.vendor.companyName} accepted PO ${order.poNumber}.`,
    });

    res.json({ success: true, data: order, message: `Order ${order.poNumber} accepted.` });
  } catch (error) {
    next(error);
  }
};

const rejectVendorOrder = async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'A rejection reason is required.' });
    }

    const order = await PurchaseOrder.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (!isNewStatus(order.status)) {
      return res.status(400).json({ success: false, message: `Order cannot be rejected from status "${order.status}".` });
    }

    const prev = order.status;
    order.status = 'REJECTED';
    order.rejectionReason = reason.trim();
    order.statusHistory.push({
      previousStatus: prev,
      newStatus: 'REJECTED',
      updatedBy: req.user._id,
      updatedByName: req.vendor.companyName,
      updatedByRole: 'vendor',
      remarks: reason.trim(),
      timestamp: new Date(),
    });
    await order.save();

    await Notification.create({
      category: 'Order Change',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `Order Rejected: ${order.poNumber} (${req.vendor.companyName})`,
      description: `${req.vendor.companyName} rejected ${order.poNumber}. Reason: ${reason.trim()}`,
      severity: 'high',
      recommendedAction: 'Reassign purchase order to backup vendor via AI Recommendations.',
      alertDate: new Date(),
    });

    await AgentExecutionLog.create({
      missionCode: order.poNumber,
      agentId: 'risk_agent',
      agentName: 'Risk Intelligence Agent',
      eventType: 'PROACTIVE_TRIGGER',
      status: 'Completed',
      message: `Vendor ${req.vendor.companyName} rejected PO ${order.poNumber}: ${reason.trim()}`,
    });

    res.json({ success: true, data: order, message: `Order ${order.poNumber} rejected.` });
  } catch (error) {
    next(error);
  }
};

const ALLOWED_VENDOR_TRANSITIONS = {
  ACCEPTED: ['PROCESSING'],
  PROCESSING: ['READY_FOR_DISPATCH'],
  READY_FOR_DISPATCH: ['DISPATCHED'],
  DISPATCHED: ['IN_TRANSIT', 'DELIVERED'],
  IN_TRANSIT: ['DELIVERED', 'DELAYED'],
  Shipped: ['IN_TRANSIT', 'DELIVERED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED'],
  DELIVERED: ['COMPLETED'],
  Delivered: ['COMPLETED'],
};

const updateVendorOrderStatus = async (req, res, next) => {
  try {
    const { status, remarks = '' } = req.body;
    const order = await PurchaseOrder.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const allowedNext = ALLOWED_VENDOR_TRANSITIONS[order.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from "${order.status}" to "${status}". Allowed: ${
          allowedNext.join(', ') || 'None'
        }`,
      });
    }

    const prev = order.status;
    order.status = status;
    const docUrl = req.file ? `/uploads/${req.file.filename}` : '';

    order.statusHistory.push({
      previousStatus: prev,
      newStatus: status,
      updatedBy: req.user._id,
      updatedByName: req.vendor.companyName,
      updatedByRole: 'vendor',
      remarks,
      documentUrl: docUrl,
      timestamp: new Date(),
    });

    if (status === 'DELIVERED' || status === 'COMPLETED') {
      const now = new Date();
      if (!order.actualDeliveryDate) order.actualDeliveryDate = now;
      const diff = Math.max(
        0,
        Math.ceil((order.actualDeliveryDate - new Date(order.expectedDeliveryDate)) / (1000 * 60 * 60 * 24))
      );
      order.deliveryDelayDays = diff;
      order.deliveryConfirmation = {
        confirmedAt: now,
        receivedBy: req.body.receivedBy || 'NexaTech Receiving Dock',
        remarks: remarks || 'Delivery completed and confirmed.',
        documentUrl: docUrl,
      };

      await Shipment.findOneAndUpdate(
        { purchaseOrder: order._id, vendor: req.vendorId },
        { shipmentStatus: 'DELIVERED', actualDeliveryDate: now }
      );

      // Update PerformanceRecord & Vendor rating when first delivered
      if (status === 'DELIVERED') {
        const onTime = diff === 0;
        await PerformanceRecord.create({
          vendor: req.vendorId,
          purchaseOrder: order._id,
          recordDate: now,
          onTimeDelivery: onTime,
          deliveryDelayDays: diff,
          qualityScore: onTime ? 92 : 84,
          reliabilityScore: onTime ? 93 : Math.max(55, 88 - diff * 4),
          complaintsCount: 0,
          notes: `Auto-updated by Vendor Performance Agent from ${order.poNumber}`,
        });

        const total = (req.vendor.deliveryStats?.totalDeliveries || 0) + 1;
        const onTimeCount = (req.vendor.deliveryStats?.onTimeDeliveries || 0) + (onTime ? 1 : 0);
        req.vendor.deliveryStats = {
          totalDeliveries: total,
          onTimeDeliveries: onTimeCount,
          avgDelayDays: Number(
            ((((req.vendor.deliveryStats?.avgDelayDays || 0) * (total - 1)) + diff) / total).toFixed(1)
          ),
        };
        req.vendor.deliveryRating = Math.round((onTimeCount / total) * 100);
        await req.vendor.save();
      }
    }

    await order.save();

    await Notification.create({
      category: 'Order Change',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `Order ${order.poNumber} Updated → ${status}`,
      description: `${req.vendor.companyName} moved ${order.poNumber} from ${prev} to ${status}.`,
      severity: status === 'DELAYED' ? 'high' : 'low',
      recommendedAction: status === 'DELAYED' ? 'Review delay impact in Procurement Orders.' : 'Track fulfillment progress.',
      alertDate: new Date(),
    });

    res.json({ success: true, data: order, message: `Order ${order.poNumber} updated to ${status}.` });
  } catch (error) {
    next(error);
  }
};

const submitOrderChangeRequest = async (req, res, next) => {
  try {
    const { requestedUnitPrice, requestedQuantity, reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'Reason is required for a change request.' });
    }

    const order = await PurchaseOrder.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    // Vendors cannot alter order.items prices/quantities directly — stored as a pending review request
    order.changeRequests.push({
      requestedBy: req.user._id,
      requestedUnitPrice: requestedUnitPrice ? Number(requestedUnitPrice) : null,
      requestedQuantity: requestedQuantity ? Number(requestedQuantity) : null,
      reason: reason.trim(),
      status: 'Pending',
    });
    await order.save();

    await Notification.create({
      category: 'Order Change',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `PO Change Request: ${order.poNumber} (${req.vendor.companyName})`,
      description: `${req.vendor.companyName} requested a price/quantity modification on ${order.poNumber}: ${reason.trim()}`,
      severity: 'medium',
      recommendedAction: 'Review and approve or reject the change request on the PO details page.',
      alertDate: new Date(),
    });

    res.status(201).json({
      success: true,
      data: order,
      message: 'Change request submitted to the Procurement Manager for review.',
    });
  } catch (error) {
    next(error);
  }
};

const addOrderShipment = async (req, res, next) => {
  try {
    const { courierName, trackingNumber, trackingUrl = '', dispatchDate, expectedDeliveryDate, notes = '' } = req.body;
    if (!courierName || !trackingNumber) {
      return res.status(400).json({ success: false, message: 'Courier company and tracking number are required.' });
    }

    const order = await PurchaseOrder.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const docUrl = req.file ? `/uploads/${req.file.filename}` : '';
    const shipment = await Shipment.findOneAndUpdate(
      { purchaseOrder: order._id, vendor: req.vendorId },
      {
        purchaseOrder: order._id,
        vendor: req.vendorId,
        courierName: courierName.trim(),
        trackingNumber: trackingNumber.trim(),
        trackingUrl: trackingUrl.trim(),
        dispatchDate: dispatchDate ? new Date(dispatchDate) : new Date(),
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : order.expectedDeliveryDate,
        shipmentStatus: 'IN_TRANSIT',
        documentUrl: docUrl,
        notes,
      },
      { upsert: true, new: true, runValidators: true }
    );

    const prev = order.status;
    if (['ACCEPTED', 'PROCESSING', 'READY_FOR_DISPATCH', 'DISPATCHED'].includes(order.status)) {
      order.status = 'IN_TRANSIT';
      order.statusHistory.push({
        previousStatus: prev,
        newStatus: 'IN_TRANSIT',
        updatedBy: req.user._id,
        updatedByName: req.vendor.companyName,
        updatedByRole: 'vendor',
        remarks: `Dispatched via ${courierName.trim()} (Tracking: ${trackingNumber.trim()})`,
        documentUrl: docUrl,
        timestamp: new Date(),
      });
      await order.save();
    }

    await Notification.create({
      category: 'Order Change',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `Shipment Dispatched: ${order.poNumber} via ${courierName.trim()}`,
      description: `Tracking #${trackingNumber.trim()} added by ${req.vendor.companyName}.`,
      severity: 'low',
      recommendedAction: 'Track incoming shipment.',
      alertDate: new Date(),
    });

    res.status(201).json({
      success: true,
      data: { shipment, order },
      message: 'Shipment details recorded and order marked In Transit.',
    });
  } catch (error) {
    next(error);
  }
};

const getVendorShipments = async (req, res, next) => {
  try {
    const shipments = await Shipment.find({ vendor: req.vendorId })
      .populate('purchaseOrder', 'poNumber items totalValue status expectedDeliveryDate')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: shipments });
  } catch (error) {
    next(error);
  }
};

// 3. VENDOR QUOTATIONS (Strictly isolated from competitor prices)
const getVendorQuotations = async (req, res, next) => {
  try {
    const quotations = await Quotation.find({ vendor: req.vendorId })
      .select('-recommendationDecision') // never expose internal scoring/decisions vs competitors
      .populate('requestedBy', 'name email company')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: quotations });
  } catch (error) {
    next(error);
  }
};

const submitVendorQuotation = async (req, res, next) => {
  try {
    const {
      productName,
      category = 'Electronics',
      specifications = '',
      quantity,
      unitPrice,
      taxPercent = 18,
      deliveryCharges = 0,
      deliveryDays,
      warrantyMonths = 12,
      paymentTerms = 'Net 30',
      validUntil,
      notes = '',
    } = req.body;

    if (!productName || !quantity || unitPrice == null || !deliveryDays) {
      return res.status(400).json({
        success: false,
        message: 'Product name, quantity, unit price, and delivery timeline are required.',
      });
    }

    const docUrl = req.file ? `/uploads/${req.file.filename}` : '';
    let extractionMeta = {};
    if (req.file) {
      try {
        const ext = await extractQuotationFromFile(req.file.path, req.file.mimetype, req.file.originalname);
        extractionMeta = {
          extractedFromPdf: true,
          extractionMethod: ext.extractionMethod,
          pdfFilename: req.file.originalname,
          rawExtractedText: (ext.rawText || '').slice(0, 4000),
        };
      } catch {
        // fallback cleanly if non-parseable PDF
      }
    }

    const quote = await Quotation.create({
      quotationNumber: `QT-VND-${Date.now().toString().slice(-6)}`,
      vendor: req.vendorId,
      productName: productName.trim(),
      category: ['Electronics', 'Raw Materials', 'Packaging', 'Logistics', 'Office Supplies'].includes(category)
        ? category
        : 'Electronics',
      specifications,
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
      taxPercent: Number(taxPercent),
      deliveryCharges: Number(deliveryCharges) || 0,
      deliveryDays: Number(deliveryDays),
      warrantyMonths: Number(warrantyMonths),
      paymentTerms,
      validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      status: 'Submitted',
      comparisonGroup: productName.trim(),
      documentUrl: docUrl,
      notes,
      ...extractionMeta,
      isDemoData: false,
    });

    await Notification.create({
      category: 'Pending Quotation',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `New Vendor Quotation Submitted: ${quote.quotationNumber}`,
      description: `${req.vendor.companyName} submitted quotation for ${quote.quantity} × ${quote.productName} at ₹${quote.unitPrice.toLocaleString(
        'en-IN'
      )}/unit.`,
      severity: 'low',
      recommendedAction: 'Analyze & compare quotation in AI Quotation Analyzer.',
      alertDate: new Date(),
    });

    res.status(201).json({ success: true, data: quote, message: 'Quotation submitted successfully.' });
  } catch (error) {
    next(error);
  }
};

const updateVendorQuotation = async (req, res, next) => {
  try {
    const quote = await Quotation.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!quote) {
      return res.status(404).json({ success: false, message: 'Quotation not found.' });
    }

    if (['Accepted', 'Approved', 'Rejected', 'Expired'].includes(quote.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot edit quotation in status "${quote.status}".`,
      });
    }

    const fields = [
      'productName',
      'specifications',
      'quantity',
      'unitPrice',
      'taxPercent',
      'deliveryCharges',
      'deliveryDays',
      'warrantyMonths',
      'paymentTerms',
      'validUntil',
      'notes',
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) quote[f] = req.body[f];
    }
    if (quote.status === 'Pending') {
      quote.status = 'Submitted';
    }
    if (req.file) {
      quote.documentUrl = `/uploads/${req.file.filename}`;
      quote.pdfFilename = req.file.originalname;
      quote.extractedFromPdf = true;
    }

    await quote.save();

    res.json({ success: true, data: quote, message: 'Quotation updated and submitted.' });
  } catch (error) {
    next(error);
  }
};

const uploadQuotationDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please attach a quotation PDF or image.' });
    }
    const quote = await Quotation.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!quote) {
      return res.status(404).json({ success: false, message: 'Quotation not found.' });
    }

    quote.documentUrl = `/uploads/${req.file.filename}`;
    quote.pdfFilename = req.file.originalname;
    quote.extractedFromPdf = true;

    try {
      const ext = await extractQuotationFromFile(req.file.path, req.file.mimetype, req.file.originalname);
      quote.extractionMethod = ext.extractionMethod;
      quote.rawExtractedText = (ext.rawText || '').slice(0, 4000);
    } catch {
      // keep upload cleanly
    }

    if (quote.status === 'Pending') quote.status = 'Submitted';
    await quote.save();

    res.json({ success: true, data: quote, message: 'Quotation document uploaded.' });
  } catch (error) {
    next(error);
  }
};

// 4. PRODUCTS & INVENTORY
const getVendorProducts = async (req, res, next) => {
  try {
    const { search = '', category = 'All', stockStatus = 'All' } = req.query;
    const filter = { vendor: req.vendorId };
    if (category && category !== 'All') filter.category = category;
    if (stockStatus && stockStatus !== 'All') filter.stockStatus = stockStatus;
    if (search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      filter.$or = [{ productName: rx }, { sku: rx }, { brand: rx }];
    }

    const products = await Product.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: products });
  } catch (error) {
    next(error);
  }
};

const createVendorProduct = async (req, res, next) => {
  try {
    const payload = {
      ...req.body,
      vendor: req.vendorId,
      availableQuantity: Number(req.body.availableQuantity || 0),
      unitPrice: Number(req.body.unitPrice || 0),
      minOrderQuantity: Number(req.body.minOrderQuantity || 1),
      estimatedDeliveryDays: Number(req.body.estimatedDeliveryDays || 5),
      imageUrl: req.file ? `/uploads/${req.file.filename}` : req.body.imageUrl || '',
      isDemoData: false,
    };

    const product = await Product.create(payload);
    res.status(201).json({ success: true, data: product, message: 'Product added to inventory.' });
  } catch (error) {
    next(error);
  }
};

const updateVendorProduct = async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found in your inventory.' });
    }

    const updatable = [
      'productName',
      'sku',
      'category',
      'brand',
      'description',
      'availableQuantity',
      'unitPrice',
      'minOrderQuantity',
      'estimatedDeliveryDays',
    ];
    for (const k of updatable) {
      if (req.body[k] !== undefined) product[k] = req.body[k];
    }
    if (req.file) product.imageUrl = `/uploads/${req.file.filename}`;

    await product.save();
    res.json({ success: true, data: product, message: 'Product updated.' });
  } catch (error) {
    next(error);
  }
};

const deleteVendorProduct = async (req, res, next) => {
  try {
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, vendor: req.vendorId });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Product not found in your inventory.' });
    }
    res.json({ success: true, message: 'Product removed from inventory.' });
  } catch (error) {
    next(error);
  }
};

// 5. INVOICES & PAYMENTS
const getVendorInvoices = async (req, res, next) => {
  try {
    const invoices = await Invoice.find({ vendor: req.vendorId })
      .populate('purchaseOrder', 'poNumber items totalValue status')
      .sort({ invoiceDate: -1 })
      .lean();
    res.json({ success: true, data: invoices });
  } catch (error) {
    next(error);
  }
};

const uploadVendorInvoice = async (req, res, next) => {
  try {
    const { purchaseOrderId, invoiceNumber, invoiceAmount, taxAmount = 0, dueDate, paymentMethod = 'NEFT / RTGS', notes = '' } = req.body;
    if (!purchaseOrderId || !invoiceAmount) {
      return res.status(400).json({ success: false, message: 'Purchase order and invoice amount are required.' });
    }

    const order = await PurchaseOrder.findOne({ _id: purchaseOrderId, vendor: req.vendorId }).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: 'Eligible purchase order not found for your account.' });
    }
    if (['Draft', 'Pending Approval', 'NEW', 'REJECTED', 'CANCELLED', 'Cancelled'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot raise invoice for order in status "${order.status}". Accept & process order first.`,
      });
    }

    const invoice = await Invoice.create({
      invoiceNumber: invoiceNumber?.trim() || `INV-${Date.now().toString().slice(-6)}`,
      vendor: req.vendorId,
      purchaseOrder: order._id,
      invoiceDate: new Date(),
      invoiceAmount: Number(invoiceAmount),
      taxAmount: Number(taxAmount) || 0,
      dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentStatus: 'Pending',
      paymentMethod,
      documentUrl: req.file ? `/uploads/${req.file.filename}` : '',
      notes,
      isDemoData: false,
    });

    await Notification.create({
      category: 'Payment Update',
      recipientRole: 'procurement_manager',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `New Invoice Submitted: ${invoice.invoiceNumber} (${req.vendor.companyName})`,
      description: `Invoice ${invoice.invoiceNumber} for ${order.poNumber} (Total ₹${invoice.totalAmount.toLocaleString(
        'en-IN'
      )}) awaiting payment processing.`,
      severity: 'low',
      recommendedAction: 'Verify delivery confirmation & schedule payout.',
      alertDate: new Date(),
    });

    res.status(201).json({ success: true, data: invoice, message: `Invoice ${invoice.invoiceNumber} uploaded.` });
  } catch (error) {
    next(error);
  }
};

// 6. VENDOR NOTIFICATIONS
const getVendorNotifications = async (req, res, next) => {
  try {
    const filter = {
      $or: [{ vendor: req.vendorId, recipientRole: 'vendor' }, { recipientId: req.user._id }],
    };
    const [list, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ alertDate: -1 }).limit(100).lean(),
      Notification.countDocuments({ ...filter, isRead: false }),
    ]);

    res.json({ success: true, data: list, unreadCount });
  } catch (error) {
    next(error);
  }
};

const markVendorNotificationRead = async (req, res, next) => {
  try {
    const updated = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        $or: [{ vendor: req.vendorId, recipientRole: 'vendor' }, { recipientId: req.user._id }],
      },
      { isRead: true },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

const markAllVendorNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        $or: [{ vendor: req.vendorId, recipientRole: 'vendor' }, { recipientId: req.user._id }],
        isRead: false,
      },
      { isRead: true }
    );
    res.json({ success: true, message: 'All vendor notifications marked as read.' });
  } catch (error) {
    next(error);
  }
};

// 7. VENDOR PROFILE & DOCUMENTS
const getVendorProfile = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.vendorId).select('-notes').lean();
    res.json({ success: true, data: vendor });
  } catch (error) {
    next(error);
  }
};

const updateVendorProfile = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.vendorId);
    const {
      ownerName,
      phone,
      altPhone,
      address,
      city,
      state,
      pinCode,
      country,
      productCategories,
      brandsSupplied,
      productsSupplied,
      monthlySupplyCapacity,
      minOrderQuantity,
      businessDescription,
      gstNumber,
      panNumber,
      bankDetails,
    } = req.body;

    if (ownerName) {
      vendor.ownerName = ownerName.trim();
      vendor.vendorName = ownerName.trim();
    }
    if (phone) vendor.phone = phone.trim();
    if (altPhone !== undefined) vendor.altPhone = altPhone.trim();
    if (address) vendor.address = address.trim();
    if (city !== undefined) vendor.city = city.trim();
    if (state !== undefined) vendor.state = state.trim();
    if (pinCode !== undefined) vendor.pinCode = pinCode.trim();
    if (country !== undefined) vendor.country = country.trim();
    if (Array.isArray(productCategories)) vendor.productCategories = productCategories;
    if (Array.isArray(brandsSupplied)) vendor.brandsSupplied = brandsSupplied;
    if (Array.isArray(productsSupplied)) vendor.productsSupplied = productsSupplied;
    if (monthlySupplyCapacity !== undefined) vendor.monthlySupplyCapacity = Number(monthlySupplyCapacity) || 0;
    if (minOrderQuantity !== undefined) vendor.minOrderQuantity = Number(minOrderQuantity) || 1;
    if (businessDescription !== undefined) vendor.businessDescription = businessDescription;

    let criticalChange = false;
    if (gstNumber !== undefined && gstNumber !== vendor.gstNumber) {
      vendor.gstNumber = gstNumber.trim();
      criticalChange = true;
    }
    if (panNumber !== undefined && panNumber !== vendor.panNumber) {
      vendor.panNumber = panNumber.trim();
      criticalChange = true;
    }
    if (bankDetails && typeof bankDetails === 'object') {
      vendor.bankDetails = { ...vendor.bankDetails, ...bankDetails };
    }

    await vendor.save();

    if (criticalChange) {
      await Notification.create({
        category: 'Vendor Registration',
        recipientRole: 'admin',
        vendor: vendor._id,
        vendorName: vendor.companyName,
        title: `Vendor Tax/Compliance Info Updated: ${vendor.companyName}`,
        description: `${vendor.companyName} updated GST/PAN details. Please re-verify compliance documents.`,
        severity: 'medium',
        recommendedAction: 'Review updated compliance fields in Admin Vendor Management.',
        alertDate: new Date(),
      });
    }

    res.json({ success: true, data: vendor, message: 'Business profile updated.' });
  } catch (error) {
    next(error);
  }
};

const updateVendorDocuments = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.vendorId);
    const files = req.files || {};
    let uploadedAny = false;

    if (files.gstCertificate?.[0]) {
      vendor.verificationDocuments.gstCertificateUrl = `/uploads/${files.gstCertificate[0].filename}`;
      uploadedAny = true;
    }
    if (files.businessRegistration?.[0]) {
      vendor.verificationDocuments.businessRegistrationUrl = `/uploads/${files.businessRegistration[0].filename}`;
      uploadedAny = true;
    }
    if (files.panDocument?.[0]) {
      vendor.verificationDocuments.panDocumentUrl = `/uploads/${files.panDocument[0].filename}`;
      uploadedAny = true;
    }
    if (files.otherDocument?.[0]) {
      vendor.verificationDocuments.otherDocumentUrl = `/uploads/${files.otherDocument[0].filename}`;
      uploadedAny = true;
    }

    if (!uploadedAny) {
      return res.status(400).json({ success: false, message: 'Please attach at least one document to upload.' });
    }

    const missing = [];
    if (!vendor.verificationDocuments?.gstCertificateUrl) missing.push('GST Certificate');
    if (!vendor.verificationDocuments?.businessRegistrationUrl) missing.push('Business Registration Certificate');
    vendor.missingDocuments = missing;
    vendor.documentsComplete = missing.length === 0;
    await vendor.save();

    await Notification.create({
      category: 'Vendor Registration',
      recipientRole: 'admin',
      vendor: vendor._id,
      vendorName: vendor.companyName,
      title: `Verification Documents Updated: ${vendor.companyName}`,
      description: `${vendor.companyName} uploaded updated compliance documents for Admin review.`,
      severity: 'medium',
      recommendedAction: 'Inspect updated verification files in Admin Vendor Management.',
      alertDate: new Date(),
    });

    res.json({ success: true, data: vendor, message: 'Documents uploaded and flagged for Admin verification.' });
  } catch (error) {
    next(error);
  }
};

// 8. VENDOR PERFORMANCE ANALYTICS (Connected to Vendor Performance Agent; never exposes internal company secrets)
const getVendorPerformanceAnalytics = async (req, res, next) => {
  try {
    const [orders, perfRecords, vendor] = await Promise.all([
      PurchaseOrder.find({
        vendor: req.vendorId,
        status: { $nin: ['Draft', 'Pending Approval'] },
      }).lean(),
      PerformanceRecord.find({ vendor: req.vendorId }).sort({ recordDate: 1 }).lean(),
      Vendor.findById(req.vendorId).lean(),
    ]);

    const metrics = await computeVendorPerformanceMetrics(vendor, orders, perfRecords);

    const improvements = [];
    if (metrics.hasSufficientData) {
      if (metrics.onTimeDeliveryRate < 85) {
        improvements.push('Improve on-time dispatch adherence to raise your On-Time Delivery Rate above 85%.');
      }
      if (metrics.avgQualityRating < 85) {
        improvements.push('Strengthen pre-dispatch QA inspections to reduce defects and boost Quality Rating.');
      }
      if (metrics.rejectionRate > 5) {
        improvements.push('Keep inventory synced so incoming orders are accepted consistently without rejections.');
      }
      if (!vendor.documentsComplete) {
        improvements.push(`Upload missing verification documents: ${vendor.missingDocuments.join(', ')}.`);
      }
    }

    const explanation = metrics.hasSufficientData
      ? `Vendor Performance Agent evaluated ${perfRecords.length} delivery record(s) and ${metrics.fulfilledOrders} fulfilled order(s): On-Time Rate ${metrics.onTimeDeliveryRate}%, Avg Quality ${metrics.avgQualityRating}/100, Completion Rate ${metrics.completionRate}%.`
      : 'Insufficient fulfilled order history to compute a full historical performance score yet.';

    const historySeries = perfRecords.map((p) => ({
      date: new Date(p.recordDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      qualityScore: p.qualityScore,
      reliabilityScore: p.reliabilityScore,
      delayDays: p.deliveryDelayDays,
      onTime: p.onTimeDelivery,
      notes: p.notes,
    }));

    res.json({
      success: true,
      data: {
        metrics,
        explanation,
        improvements,
        historySeries,
        documentsComplete: vendor.documentsComplete,
        missingDocuments: vendor.missingDocuments || [],
      },
    });
  } catch (error) {
    next(error);
  }
};

// 9. VENDOR SUPPORT TICKETS
const getVendorSupportTickets = async (req, res, next) => {
  try {
    const tickets = await SupportTicket.find({ vendor: req.vendorId }).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: tickets });
  } catch (error) {
    next(error);
  }
};

const createVendorSupportTicket = async (req, res, next) => {
  try {
    const { subject, category = 'General', priority = 'Medium', message } = req.body;
    if (!subject || !message) {
      return res.status(400).json({ success: false, message: 'Subject and message are required.' });
    }

    const ticket = await SupportTicket.create({
      ticketNumber: `SUP-${Date.now().toString().slice(-6)}`,
      vendor: req.vendorId,
      createdBy: req.user._id,
      subject: subject.trim(),
      category,
      priority,
      status: 'Open',
      messages: [
        {
          senderRole: 'vendor',
          senderName: req.vendor.companyName,
          message: message.trim(),
        },
      ],
    });

    await Notification.create({
      category: 'Admin Message',
      recipientRole: 'admin',
      vendor: req.vendorId,
      vendorName: req.vendor.companyName,
      title: `New Vendor Support Ticket: ${ticket.ticketNumber}`,
      description: `${req.vendor.companyName} opened "${ticket.subject}" (${priority} priority).`,
      severity: priority === 'High' ? 'high' : 'low',
      recommendedAction: 'Respond via Admin Vendor Management.',
      alertDate: new Date(),
    });

    res.status(201).json({ success: true, data: ticket, message: `Support ticket ${ticket.ticketNumber} created.` });
  } catch (error) {
    next(error);
  }
};

const replyVendorSupportTicket = async (req, res, next) => {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Reply message is required.' });
    }
    const ticket = await SupportTicket.findOne({ _id: req.params.id, vendor: req.vendorId });
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    ticket.messages.push({
      senderRole: 'vendor',
      senderName: req.vendor.companyName,
      message: message.trim(),
    });
    await ticket.save();

    res.json({ success: true, data: ticket });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getVendorDashboard,
  getVendorOrders,
  getVendorOrderById,
  acceptVendorOrder,
  rejectVendorOrder,
  updateVendorOrderStatus,
  submitOrderChangeRequest,
  addOrderShipment,
  getVendorShipments,
  getVendorQuotations,
  submitVendorQuotation,
  updateVendorQuotation,
  uploadQuotationDocument,
  getVendorProducts,
  createVendorProduct,
  updateVendorProduct,
  deleteVendorProduct,
  getVendorInvoices,
  uploadVendorInvoice,
  getVendorNotifications,
  markVendorNotificationRead,
  markAllVendorNotificationsRead,
  getVendorProfile,
  updateVendorProfile,
  updateVendorDocuments,
  getVendorPerformanceAnalytics,
  getVendorSupportTickets,
  createVendorSupportTicket,
  replyVendorSupportTicket,
};
