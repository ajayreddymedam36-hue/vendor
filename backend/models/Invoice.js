const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true,
    },
    purchaseOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      required: true,
    },
    invoiceDate: {
      type: Date,
      default: Date.now,
    },
    invoiceAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Processing', 'Paid', 'Overdue', 'Failed'],
      default: 'Pending',
    },
    paymentMethod: {
      type: String,
      default: 'NEFT / RTGS Bank Transfer',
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

invoiceSchema.pre('validate', function (next) {
  if (this.invoiceAmount != null) {
    this.totalAmount = Math.round(Number(this.invoiceAmount) + Number(this.taxAmount || 0));
  }
  next();
});

module.exports = mongoose.model('Invoice', invoiceSchema);
