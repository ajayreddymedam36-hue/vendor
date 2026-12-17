const mongoose = require('mongoose');

const monitoringConfigSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      default: 'NexaTech Manufacturing',
      unique: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    intervalMinutes: {
      type: Number,
      default: 15,
      min: 1,
      max: 1440,
    },
    rules: {
      contractRenewalWindowDays: { type: Number, default: 30 },
      priceSpikeThresholdPercent: { type: Number, default: 10 },
      minPerformanceScoreThreshold: { type: Number, default: 72 },
      complaintsSpikeThreshold: { type: Number, default: 2 },
      checkDelayedPOs: { type: Boolean, default: true },
    },
    lastRunAt: {
      type: Date,
      default: null,
    },
    lastRunSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MonitoringConfig', monitoringConfigSchema);
