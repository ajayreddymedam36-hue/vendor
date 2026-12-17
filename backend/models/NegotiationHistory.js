const mongoose = require('mongoose');

const negotiationHistorySchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: [true, 'Vendor reference is required'],
    },
    quotation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quotation',
      default: null,
    },
    productName: {
      type: String,
      default: '',
    },
    currentPrice: {
      type: Number,
      required: [true, 'Current quotation price is required'],
      min: 0,
    },
    targetPrice: {
      type: Number,
      required: [true, 'Target price is required'],
      min: 0,
    },
    previousPrice: {
      type: Number,
      default: null,
    },
    tone: {
      type: String,
      enum: ['Collaborative', 'Firm & Data-Driven', 'Long-Term Partnership'],
      default: 'Collaborative',
    },
    generatedMessage: {
      type: String,
      required: true,
    },
    finalMessage: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['Draft', 'Saved', 'Confirmed & Sent'],
      default: 'Draft',
    },
    confirmedByUser: {
      type: Boolean,
      default: false,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

negotiationHistorySchema.index({ vendor: 1, createdAt: -1 });

module.exports = mongoose.model('NegotiationHistory', negotiationHistorySchema);
