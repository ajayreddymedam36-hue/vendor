const mongoose = require('mongoose');

const shipmentSchema = new mongoose.Schema(
  {
    purchaseOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      required: true,
      index: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true,
    },
    courierName: {
      type: String,
      required: [true, 'Courier company name is required'],
      trim: true,
    },
    trackingNumber: {
      type: String,
      required: [true, 'Tracking number is required'],
      trim: true,
    },
    trackingUrl: {
      type: String,
      default: '',
      trim: true,
    },
    dispatchDate: {
      type: Date,
      default: Date.now,
    },
    expectedDeliveryDate: {
      type: Date,
      required: true,
    },
    actualDeliveryDate: {
      type: Date,
      default: null,
    },
    shipmentStatus: {
      type: String,
      enum: ['READY_FOR_DISPATCH', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'DELAYED'],
      default: 'DISPATCHED',
    },
    documentUrl: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      default: '',
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Shipment', shipmentSchema);
