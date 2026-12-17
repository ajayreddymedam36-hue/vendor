const mongoose = require('mongoose');

const riskIndicatorSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      required: true,
    },
    description: { type: String, required: true },
    metricValue: { type: String, default: '' },
  },
  { _id: false }
);

const riskAssessmentSchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: [true, 'Vendor reference is required'],
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    riskCategory: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      required: true,
    },
    isPreliminary: {
      type: Boolean,
      default: false,
    },
    historyCount: {
      type: Number,
      default: 0,
    },
    indicators: {
      type: [riskIndicatorSchema],
      default: [],
    },
    explanation: {
      type: String,
      required: true,
    },
    recommendedAction: {
      type: String,
      required: true,
    },
    evaluatedAt: {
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

riskAssessmentSchema.index({ vendor: 1, evaluatedAt: -1 });

module.exports = mongoose.model('RiskAssessment', riskAssessmentSchema);
