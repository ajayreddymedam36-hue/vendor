const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: [
        'Delivery Delay',
        'High Risk',
        'Contract Expiry',
        'Price Spike',
        'Pending Quotation',
        'PO Delay',
        'Missing Document',
        'New PO',
        'Order Change',
        'Quotation Request',
        'Quotation Decision',
        'Payment Update',
        'Vendor Registration',
        'Admin Message',
        'Delivery Reminder',
      ],
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recipientRole: {
      type: String,
      enum: ['all', 'admin', 'procurement_manager', 'vendor'],
      default: 'all',
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      default: null,
    },
    vendorName: {
      type: String,
      default: 'System',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    recommendedAction: {
      type: String,
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    isResolved: {
      type: Boolean,
      default: false,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    alertDate: {
      type: Date,
      default: Date.now,
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ isResolved: 1, isRead: 1, alertDate: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
