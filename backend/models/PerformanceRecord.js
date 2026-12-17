const mongoose = require('mongoose');

const performanceRecordSchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: [true, 'Vendor reference is required'],
    },
    purchaseOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      default: null,
    },
    recordDate: {
      type: Date,
      default: Date.now,
    },
    onTimeDelivery: {
      type: Boolean,
      required: true,
    },
    deliveryDelayDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    qualityScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    reliabilityScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    defectRatePercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    complaintsCount: {
      type: Number,
      default: 0,
      min: 0,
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

performanceRecordSchema.index({ vendor: 1, recordDate: -1 });

module.exports = mongoose.model('PerformanceRecord', performanceRecordSchema);
