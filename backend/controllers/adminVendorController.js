const Vendor = require('../models/Vendor');
const User = require('../models/User');
const PurchaseOrder = require('../models/PurchaseOrder');
const Quotation = require('../models/Quotation');
const PerformanceRecord = require('../models/PerformanceRecord');
const RiskAssessment = require('../models/RiskAssessment');
const Notification = require('../models/Notification');
const Invoice = require('../models/Invoice');
const Shipment = require('../models/Shipment');
const SupportTicket = require('../models/SupportTicket');
const AgentExecutionLog = require('../models/AgentExecutionLog');

const getAdminVendors = async (req, res, next) => {
  try {
    const { accountStatus = 'All', verificationStatus = 'All', search = '' } = req.query;
    const filter = {};
    if (accountStatus && accountStatus !== 'All') filter.accountStatus = accountStatus;
    if (verificationStatus && verificationStatus !== 'All') filter.verificationStatus = verificationStatus;
    if (search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      filter.$or = [{ companyName: rx }, { vendorName: rx }, { ownerName: rx }, { email: rx }];
    }

    const [vendors, counts] = await Promise.all([
      Vendor.find(filter).sort({ createdAt: -1 }).lean(),
      Promise.all([
        Vendor.countDocuments(),
        Vendor.countDocuments({ accountStatus: 'PENDING_APPROVAL' }),
        Vendor.countDocuments({ accountStatus: 'ACTIVE' }),
        Vendor.countDocuments({ accountStatus: 'REJECTED' }),
        Vendor.countDocuments({ accountStatus: 'SUSPENDED' }),
      ]),
    ]);

    res.json({
      success: true,
      data: vendors,
      summary: {
        total: counts[0],
        pending: counts[1],
        active: counts[2],
        rejected: counts[3],
        suspended: counts[4],
      },
    });
  } catch (error) {
    next(error);
  }
};

const getPendingVendorRegistrations = async (req, res, next) => {
  try {
    const pending = await Vendor.find({
      $or: [{ verificationStatus: 'PENDING_APPROVAL' }, { accountStatus: 'PENDING_APPROVAL' }],
    })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: pending });
  } catch (error) {
    next(error);
  }
};

const getAdminVendorDetails = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.params.id).lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const [orders, quotations, perfRecords, risks, invoices, shipments, notifications, tickets] = await Promise.all([
      PurchaseOrder.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
      Quotation.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
      PerformanceRecord.find({ vendor: vendor._id }).sort({ recordDate: -1 }).lean(),
      RiskAssessment.find({ vendor: vendor._id }).sort({ evaluatedAt: -1 }).lean(),
      Invoice.find({ vendor: vendor._id }).populate('purchaseOrder', 'poNumber').sort({ invoiceDate: -1 }).lean(),
      Shipment.find({ vendor: vendor._id }).populate('purchaseOrder', 'poNumber').sort({ createdAt: -1 }).lean(),
      Notification.find({ vendor: vendor._id }).sort({ alertDate: -1 }).limit(20).lean(),
      SupportTicket.find({ vendor: vendor._id }).sort({ updatedAt: -1 }).lean(),
    ]);

    res.json({
      success: true,
      data: {
        vendor,
        orders,
        quotations,
        perfRecords,
        risks,
        invoices,
        shipments,
        notifications,
        tickets,
      },
    });
  } catch (error) {
    next(error);
  }
};

const approveVendorRegistration = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    vendor.verificationStatus = 'APPROVED';
    vendor.accountStatus = 'ACTIVE';
    vendor.status = 'Active';
    vendor.rejectionReason = '';
    if (vendor.qualityRating === 0) vendor.qualityRating = 80;
    if (vendor.reliabilityRating === 0) vendor.reliabilityRating = 80;
    if (vendor.deliveryRating === 0) vendor.deliveryRating = 80;
    await vendor.save();

    await User.updateMany(
      { vendorId: vendor._id, role: 'vendor' },
      { accountStatus: 'ACTIVE', rejectionReason: '' }
    );

    await Notification.create({
      category: 'Vendor Registration',
      recipientRole: 'vendor',
      vendor: vendor._id,
      vendorName: vendor.companyName,
      title: 'Vendor Registration Approved!',
      description: `Welcome to VendorIQ! Your account for ${vendor.companyName} has been verified and approved by Admin.`,
      severity: 'low',
      recommendedAction: 'Sign in to your Vendor Dashboard to view orders and manage inventory.',
      alertDate: new Date(),
    });

    await AgentExecutionLog.create({
      missionCode: 'ADMIN-VENDOR-REVIEW',
      agentId: 'execution_agent',
      agentName: 'Admin Governance',
      eventType: 'APPROVAL_DECIDED',
      status: 'Completed',
      message: `Admin ${req.user.name} approved vendor registration for ${vendor.companyName}.`,
    });

    res.json({
      success: true,
      data: vendor,
      message: `${vendor.companyName} approved and granted Vendor Portal access.`,
    });
  } catch (error) {
    next(error);
  }
};

const rejectVendorRegistration = async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'A rejection reason is required.' });
    }

    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    vendor.verificationStatus = 'REJECTED';
    vendor.accountStatus = 'REJECTED';
    vendor.status = 'Inactive';
    vendor.rejectionReason = reason.trim();
    await vendor.save();

    await User.updateMany(
      { vendorId: vendor._id, role: 'vendor' },
      { accountStatus: 'REJECTED', rejectionReason: reason.trim() }
    );

    await Notification.create({
      category: 'Vendor Registration',
      recipientRole: 'vendor',
      vendor: vendor._id,
      vendorName: vendor.companyName,
      title: 'Vendor Registration Requires Updates',
      description: `Your registration was rejected: ${reason.trim()}`,
      severity: 'high',
      recommendedAction: 'Update your business details or documents and resubmit.',
      alertDate: new Date(),
    });

    res.json({
      success: true,
      data: vendor,
      message: `Vendor registration for ${vendor.companyName} rejected.`,
    });
  } catch (error) {
    next(error);
  }
};

const suspendVendorAccount = async (req, res, next) => {
  try {
    const { reason = 'Suspended by administrator.' } = req.body;
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    vendor.accountStatus = 'SUSPENDED';
    vendor.status = 'Inactive';
    vendor.rejectionReason = reason;
    await vendor.save();

    await User.updateMany(
      { vendorId: vendor._id, role: 'vendor' },
      { accountStatus: 'SUSPENDED', rejectionReason: reason }
    );

    res.json({ success: true, data: vendor, message: `${vendor.companyName} suspended.` });
  } catch (error) {
    next(error);
  }
};

const reactivateVendorAccount = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    vendor.verificationStatus = 'APPROVED';
    vendor.accountStatus = 'ACTIVE';
    vendor.status = 'Active';
    vendor.rejectionReason = '';
    await vendor.save();

    await User.updateMany(
      { vendorId: vendor._id, role: 'vendor' },
      { accountStatus: 'ACTIVE', rejectionReason: '' }
    );

    res.json({ success: true, data: vendor, message: `${vendor.companyName} reactivated.` });
  } catch (error) {
    next(error);
  }
};

const updateInvoicePaymentStatus = async (req, res, next) => {
  try {
    const { paymentStatus, paymentMethod } = req.body;
    const inv = await Invoice.findById(req.params.invoiceId).populate('vendor');
    if (!inv) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }
    inv.paymentStatus = paymentStatus;
    if (paymentMethod) inv.paymentMethod = paymentMethod;
    await inv.save();

    await Notification.create({
      category: 'Payment Update',
      recipientRole: 'vendor',
      vendor: inv.vendor._id,
      vendorName: inv.vendor.companyName,
      title: `Invoice ${inv.invoiceNumber} Payment: ${paymentStatus}`,
      description: `Payment status for invoice ${inv.invoiceNumber} (₹${inv.totalAmount.toLocaleString('en-IN')}) updated to ${paymentStatus}.`,
      severity: paymentStatus === 'Failed' || paymentStatus === 'Overdue' ? 'high' : 'low',
      recommendedAction: 'View invoice details in Invoices & Payments.',
      alertDate: new Date(),
    });

    res.json({ success: true, data: inv, message: `Invoice ${inv.invoiceNumber} marked ${paymentStatus}.` });
  } catch (error) {
    next(error);
  }
};

const sendAdminMessageToVendor = async (req, res, next) => {
  try {
    const { title, message, severity = 'medium' } = req.body;
    const vendor = await Vendor.findById(req.params.id).lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const notif = await Notification.create({
      category: 'Admin Message',
      recipientRole: 'vendor',
      vendor: vendor._id,
      vendorName: vendor.companyName,
      title: title || `Message from Admin (${req.user.name})`,
      description: message,
      severity,
      recommendedAction: 'Review message and respond in Support if needed.',
      alertDate: new Date(),
    });

    res.status(201).json({ success: true, data: notif, message: `Message sent to ${vendor.companyName}.` });
  } catch (error) {
    next(error);
  }
};

const replySupportTicketAsAdmin = async (req, res, next) => {
  try {
    const { message, status } = req.body;
    const ticket = await SupportTicket.findById(req.params.ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }
    if (message && message.trim()) {
      ticket.messages.push({
        senderRole: req.user.role,
        senderName: req.user.name,
        message: message.trim(),
      });
    }
    if (status) ticket.status = status;
    await ticket.save();

    res.json({ success: true, data: ticket });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdminVendors,
  getPendingVendorRegistrations,
  getAdminVendorDetails,
  approveVendorRegistration,
  rejectVendorRegistration,
  suspendVendorAccount,
  reactivateVendorAccount,
  updateInvoicePaymentStatus,
  sendAdminMessageToVendor,
  replySupportTicketAsAdmin,
};
