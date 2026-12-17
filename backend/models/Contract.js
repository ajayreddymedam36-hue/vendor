const mongoose = require('mongoose');

const contractSchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
    },
    contractNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    annualValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentTerms: {
      type: String,
      default: 'Net 30',
    },
    autoRenew: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['Active', 'Expiring Soon', 'Expired', 'Renewed'],
      default: 'Active',
    },
    documentVerified: {
      type: Boolean,
      default: true,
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

contractSchema.index({ vendor: 1, endDate: 1 });

module.exports = mongoose.model('Contract', contractSchema);
