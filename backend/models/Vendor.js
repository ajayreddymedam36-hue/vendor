const mongoose = require('mongoose');

const vendorSchema = new mongoose.Schema(
  {
    vendorName: {
      type: String,
      required: [true, 'Vendor contact name is required'],
      trim: true,
    },
    ownerName: {
      type: String,
      trim: true,
      default: '',
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
    },
    businessType: {
      type: String,
      trim: true,
      default: 'Private Limited',
    },
    email: {
      type: String,
      required: [true, 'Vendor email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid vendor email'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    altPhone: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pinCode: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: 'India' },
    businessCategory: {
      type: String,
      required: [true, 'Business category is required'],
      enum: ['Electronics', 'Raw Materials', 'Packaging', 'Logistics', 'Office Supplies'],
      default: 'Electronics',
    },
    productCategories: {
      type: [String],
      default: [],
    },
    brandsSupplied: {
      type: [String],
      default: [],
    },
    productsSupplied: {
      type: [String],
      default: [],
    },
    monthlySupplyCapacity: {
      type: Number,
      default: 0,
      min: 0,
    },
    minOrderQuantity: {
      type: Number,
      default: 1,
      min: 1,
    },
    businessDescription: {
      type: String,
      default: '',
    },
    registrationDate: {
      type: Date,
      default: Date.now,
    },
    contractExpiry: {
      type: Date,
      required: [true, 'Contract expiry date is required'],
    },
    paymentTerms: {
      type: String,
      default: 'Net 30',
      trim: true,
    },
    deliveryStats: {
      totalDeliveries: { type: Number, default: 0 },
      onTimeDeliveries: { type: Number, default: 0 },
      avgDelayDays: { type: Number, default: 0 },
    },
    qualityRating: {
      type: Number,
      min: 0,
      max: 100,
      default: 80,
    },
    reliabilityRating: {
      type: Number,
      min: 0,
      max: 100,
      default: 80,
    },
    deliveryRating: {
      type: Number,
      min: 0,
      max: 100,
      default: 80,
    },
    status: {
      type: String,
      enum: ['Active', 'Probation', 'Inactive', 'Blacklisted'],
      default: 'Active',
    },
    documentsComplete: {
      type: Boolean,
      default: true,
    },
    missingDocuments: {
      type: [String],
      default: [],
    },
    gstNumber: {
      type: String,
      trim: true,
      default: '',
    },
    panNumber: {
      type: String,
      trim: true,
      default: '',
    },
    verificationDocuments: {
      gstCertificateUrl: { type: String, default: '' },
      businessRegistrationUrl: { type: String, default: '' },
      panDocumentUrl: { type: String, default: '' },
      otherDocumentUrl: { type: String, default: '' },
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'],
      default: 'APPROVED',
    },
    accountStatus: {
      type: String,
      enum: ['ACTIVE', 'PENDING_APPROVAL', 'REJECTED', 'SUSPENDED'],
      default: 'ACTIVE',
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    bankDetails: {
      bankName: { type: String, default: '' },
      accountHolder: { type: String, default: '' },
      accountNumberMasked: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
    },
    userAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

vendorSchema.index({ businessCategory: 1, status: 1 });
vendorSchema.index({ companyName: 'text', vendorName: 'text', productsSupplied: 'text' });

module.exports = mongoose.model('Vendor', vendorSchema);
