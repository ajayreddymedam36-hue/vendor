const PurchaseOrder = require('../models/PurchaseOrder');
const Vendor = require('../models/Vendor');
const PerformanceRecord = require('../models/PerformanceRecord');
const Notification = require('../models/Notification');
const Shipment = require('../models/Shipment');

const getPurchaseOrders = async (req, res, next) => {
  try {
    const { status = '', vendorId = '', search = '' } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (vendorId) filter.vendor = vendorId;
    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ poNumber: regex }, { 'items.productName': regex }];
    }

    const pos = await PurchaseOrder.find(filter)
      .populate('vendor', 'companyName vendorName email phone address businessCategory paymentTerms')
      .populate('approvedBy', 'name role')
      .populate('quotation', 'quotationNumber')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: pos });
  } catch (error) {
    next(error);
  }
};

const getPurchaseOrderById = async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id)
      .populate('vendor')
      .populate('approvedBy', 'name email role')
      .populate('createdBy', 'name email role')
      .populate('quotation')
      .lean();

    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase order not found.' });
    }
    const shipment = await Shipment.findOne({ purchaseOrder: po._id }).lean();
    res.json({ success: true, data: { ...po, shipment } });
  } catch (error) {
    next(error);
  }
};

const createPurchaseOrder = async (req, res, next) => {
  try {
    const { vendor, quotation, items, expectedDeliveryDate, paymentTerms, shippingAddress, notes, status } = req.body;

    const vendorDoc = await Vendor.findById(vendor);
    if (!vendorDoc) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    // Enforce human approval workflow: POs created start as Draft or Pending Approval unless explicitly approved by authorized role
    const initialStatus = status === 'Draft' ? 'Draft' : 'Pending Approval';

    const po = await PurchaseOrder.create({
      poNumber: `PO-NT-${Date.now().toString().slice(-6)}`,
      vendor: vendorDoc._id,
      quotation: quotation || null,
      items,
      expectedDeliveryDate,
      paymentTerms: paymentTerms || vendorDoc.paymentTerms,
      shippingAddress:
        shippingAddress || 'NexaTech Manufacturing Plant 2, Peenya Industrial Area, Bengaluru 560058',
      status: initialStatus,
      createdBy: req.user._id,
      notes: notes || '',
      isDemoData: false,
    });

    const populated = await PurchaseOrder.findById(po._id)
      .populate('vendor', 'companyName vendorName email phone address businessCategory')
      .lean();

    res.status(201).json({
      success: true,
      data: populated,
      message: `Purchase Order ${po.poNumber} created (${initialStatus}).`,
    });
  } catch (error) {
    next(error);
  }
};

const updatePurchaseOrderStatus = async (req, res, next) => {
  try {
    const { status, actualDeliveryDate, approvalNotes, qualityRatingOnDelivery = 88 } = req.body;
    const po = await PurchaseOrder.findById(req.params.id).populate('vendor');

    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase order not found.' });
    }

    const validStatuses = [
      'Draft',
      'Pending Approval',
      'Approved',
      'Ordered',
      'Shipped',
      'Delivered',
      'Delayed',
      'Cancelled',
      'NEW',
      'ACCEPTED',
      'PROCESSING',
      'READY_FOR_DISPATCH',
      'DISPATCHED',
      'IN_TRANSIT',
      'DELIVERED',
      'COMPLETED',
      'REJECTED',
      'CANCELLED',
    ];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid purchase order status.' });
    }

    const prevStatus = po.status;
    po.status = status;
    if (approvalNotes) po.approvalNotes = approvalNotes;

    po.statusHistory.push({
      previousStatus: prevStatus,
      newStatus: status,
      updatedBy: req.user._id,
      updatedByName: req.user.name,
      updatedByRole: req.user.role,
      remarks: approvalNotes || `Status updated by ${req.user.role}`,
      timestamp: new Date(),
    });

    if (status === 'Approved' || status === 'Ordered' || status === 'NEW') {
      po.approvedBy = req.user._id;
      await Notification.create({
        category: 'New PO',
        recipientRole: 'vendor',
        vendor: po.vendor._id,
        vendorName: po.vendor.companyName,
        title: `New Purchase Order Received: ${po.poNumber}`,
        description: `NexaTech Manufacturing issued ${po.poNumber} for ₹${Number(po.totalValue).toLocaleString('en-IN')}. Please review and accept.`,
        severity: 'medium',
        recommendedAction: 'Open New Orders in Vendor Portal to accept or reject.',
        alertDate: new Date(),
      });
    }

    if (status === 'Cancelled' || status === 'CANCELLED') {
      await Notification.create({
        category: 'Order Change',
        recipientRole: 'vendor',
        vendor: po.vendor._id,
        vendorName: po.vendor.companyName,
        title: `Purchase Order Cancelled: ${po.poNumber}`,
        description: `${po.poNumber} was cancelled by the procurement team.`,
        severity: 'high',
        recommendedAction: 'Halt any dispatch for this PO.',
        alertDate: new Date(),
      });
    }

    if (status === 'Delivered' || status === 'Delayed') {
      const deliveredAt = actualDeliveryDate ? new Date(actualDeliveryDate) : new Date();
      po.actualDeliveryDate = deliveredAt;
      const diffMs = deliveredAt.getTime() - new Date(po.expectedDeliveryDate).getTime();
      const delayDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      po.deliveryDelayDays = status === 'Delayed' ? Math.max(1, delayDays) : delayDays;

      const onTime = po.deliveryDelayDays === 0 && status === 'Delivered';

      await PerformanceRecord.create({
        vendor: po.vendor._id,
        purchaseOrder: po._id,
        recordDate: deliveredAt,
        onTimeDelivery: onTime,
        deliveryDelayDays: po.deliveryDelayDays,
        qualityScore: Number(qualityRatingOnDelivery) || 85,
        reliabilityScore: onTime ? 92 : Math.max(45, 85 - po.deliveryDelayDays * 5),
        complaintsCount: onTime ? 0 : 1,
        notes: `Auto-recorded from PO ${po.poNumber} (${status})`,
      });

      // Update vendor delivery stats
      const vendor = await Vendor.findById(po.vendor._id);
      if (vendor) {
        const total = (vendor.deliveryStats?.totalDeliveries || 0) + 1;
        const onTimeCount = (vendor.deliveryStats?.onTimeDeliveries || 0) + (onTime ? 1 : 0);
        const prevAvgDelay = vendor.deliveryStats?.avgDelayDays || 0;
        const newAvgDelay = Number(
          (((prevAvgDelay * (total - 1)) + po.deliveryDelayDays) / total).toFixed(1)
        );
        vendor.deliveryStats = {
          totalDeliveries: total,
          onTimeDeliveries: onTimeCount,
          avgDelayDays: newAvgDelay,
        };
        vendor.deliveryRating = Math.round((onTimeCount / total) * 100);
        await vendor.save();
      }

      if (!onTime) {
        await Notification.create({
          category: 'PO Delay',
          vendor: po.vendor._id,
          vendorName: po.vendor.companyName,
          title: `PO ${po.poNumber} Delivered Late (${po.deliveryDelayDays}d)`,
          description: `${po.vendor.companyName} delivered PO ${po.poNumber} ${po.deliveryDelayDays} day(s) past expected date.`,
          severity: po.deliveryDelayDays >= 5 ? 'high' : 'medium',
          recommendedAction: 'Review SLA compliance with vendor and update reliability score.',
          alertDate: new Date(),
        });
      }
    }

    await po.save();
    const updated = await PurchaseOrder.findById(po._id)
      .populate('vendor', 'companyName vendorName email phone address businessCategory')
      .populate('approvedBy', 'name role')
      .lean();

    res.json({
      success: true,
      data: updated,
      message: `Purchase Order ${po.poNumber} updated to ${status}.`,
    });
  } catch (error) {
    next(error);
  }
};

const deletePurchaseOrder = async (req, res, next) => {
  try {
    const deleted = await PurchaseOrder.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Purchase order not found.' });
    }
    res.json({ success: true, message: 'Purchase order deleted.' });
  } catch (error) {
    next(error);
  }
};

const reviewOrderChangeRequest = async (req, res, next) => {
  try {
    const { decision, reviewNotes = '' } = req.body;
    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'Decision must be Approved or Rejected.' });
    }
    const po = await PurchaseOrder.findById(req.params.id).populate('vendor');
    if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found.' });

    const cr = po.changeRequests.id(req.params.reqId);
    if (!cr) return res.status(404).json({ success: false, message: 'Change request not found.' });

    cr.status = decision;
    cr.reviewedBy = req.user._id;
    cr.reviewNotes = reviewNotes;
    cr.reviewedAt = new Date();

    if (decision === 'Approved' && po.items.length > 0) {
      if (cr.requestedUnitPrice != null) po.items[0].unitPrice = cr.requestedUnitPrice;
      if (cr.requestedQuantity != null) po.items[0].quantity = cr.requestedQuantity;
    }

    await po.save();

    await Notification.create({
      category: 'Order Change',
      recipientRole: 'vendor',
      vendor: po.vendor._id,
      vendorName: po.vendor.companyName,
      title: `PO Change Request ${decision}: ${po.poNumber}`,
      description: `Your change request on ${po.poNumber} was ${decision.toLowerCase()}. ${reviewNotes}`.trim(),
      severity: decision === 'Rejected' ? 'medium' : 'low',
      recommendedAction: 'Review updated order terms in My Orders.',
      alertDate: new Date(),
    });

    res.json({ success: true, data: po, message: `Change request ${decision.toLowerCase()}.` });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  deletePurchaseOrder,
  reviewOrderChangeRequest,
};
