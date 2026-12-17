const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true,
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    sku: {
      type: String,
      required: [true, 'SKU / product code is required'],
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'Laptops',
    },
    brand: {
      type: String,
      required: [true, 'Brand is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    availableQuantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    minOrderQuantity: {
      type: Number,
      default: 1,
      min: 1,
    },
    estimatedDeliveryDays: {
      type: Number,
      default: 5,
      min: 1,
    },
    imageUrl: {
      type: String,
      default: '',
    },
    stockStatus: {
      type: String,
      enum: ['In Stock', 'Low Stock', 'Out of Stock'],
      default: 'In Stock',
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

productSchema.pre('validate', function (next) {
  const qty = Number(this.availableQuantity || 0);
  const moq = Number(this.minOrderQuantity || 1);
  if (qty <= 0) {
    this.stockStatus = 'Out of Stock';
  } else if (qty <= Math.max(5, moq * 2)) {
    this.stockStatus = 'Low Stock';
  } else {
    this.stockStatus = 'In Stock';
  }
  next();
});

productSchema.index({ vendor: 1, sku: 1 }, { unique: true });

module.exports = mongoose.model('Product', productSchema);
