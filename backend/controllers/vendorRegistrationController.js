const User = require('../models/User');
const Vendor = require('../models/Vendor');
const Notification = require('../models/Notification');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { generateToken, formatUserResponse } = require('./authController');

const toFileUrl = (fileArr) => {
  if (!fileArr || !fileArr[0]) return '';
  return `/uploads/${fileArr[0].filename}`;
};

const parseList = (val) => {
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      // comma separated fallback
    }
    return val.split(',').map((x) => x.trim()).filter(Boolean);
  }
  return [];
};

const registerVendor = async (req, res, next) => {
  try {
    const {
      businessName,
      businessType = 'Private Limited',
      ownerName,
      businessEmail,
      phone,
      altPhone = '',
      address,
      city = '',
      state = '',
      pinCode = '',
      country = 'India',
      productCategories,
      brandsSupplied,
      productsSupplied,
      monthlySupplyCapacity = 0,
      minOrderQuantity = 1,
      businessDescription = '',
      gstNumber = '',
      panNumber = '',
      email,
      password,
      confirmPassword,
    } = req.body;

    const accountEmail = (email || businessEmail || '').toLowerCase().trim();
    const vendorEmail = (businessEmail || email || '').toLowerCase().trim();

    if (!businessName || !ownerName || !vendorEmail || !phone || !address || !accountEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Business name, owner name, email, phone, address, and password are required.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Password and confirm password do not match.',
      });
    }

    const [existingUser, existingVendor] = await Promise.all([
      User.findOne({ email: accountEmail }),
      Vendor.findOne({ email: vendorEmail }),
    ]);

    if (existingUser || existingVendor) {
      return res.status(409).json({
        success: false,
        message: 'A user or vendor account with this email already exists.',
      });
    }

    const files = req.files || {};
    const verificationDocuments = {
      gstCertificateUrl: toFileUrl(files.gstCertificate),
      businessRegistrationUrl: toFileUrl(files.businessRegistration),
      panDocumentUrl: toFileUrl(files.panDocument),
      otherDocumentUrl: toFileUrl(files.otherDocument),
    };

    const missingDocuments = [];
    if (!verificationDocuments.gstCertificateUrl) missingDocuments.push('GST Certificate');
    if (!verificationDocuments.businessRegistrationUrl) missingDocuments.push('Business Registration Certificate');

    const categoriesArr = parseList(productCategories);
    const brandsArr = parseList(brandsSupplied);
    const productsArr = parseList(productsSupplied);

    const vendor = await Vendor.create({
      vendorName: ownerName.trim(),
      ownerName: ownerName.trim(),
      companyName: businessName.trim(),
      businessType: businessType.trim(),
      email: vendorEmail,
      phone: phone.trim(),
      altPhone: altPhone.trim(),
      address: address.trim(),
      city: city.trim(),
      state: state.trim(),
      pinCode: pinCode.trim(),
      country: country.trim(),
      businessCategory: 'Electronics',
      productCategories: categoriesArr,
      brandsSupplied: brandsArr,
      productsSupplied: productsArr,
      monthlySupplyCapacity: Number(monthlySupplyCapacity) || 0,
      minOrderQuantity: Number(minOrderQuantity) || 1,
      businessDescription: businessDescription.trim(),
      gstNumber: gstNumber.trim(),
      panNumber: panNumber.trim(),
      verificationDocuments,
      documentsComplete: missingDocuments.length === 0,
      missingDocuments,
      contractExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'Inactive',
      verificationStatus: 'PENDING_APPROVAL',
      accountStatus: 'PENDING_APPROVAL',
      qualityRating: 0,
      reliabilityRating: 0,
      deliveryRating: 0,
      isDemoData: false,
    });

    const user = await User.create({
      name: ownerName.trim(),
      email: accountEmail,
      password,
      role: 'vendor',
      vendorId: vendor._id,
      accountStatus: 'PENDING_APPROVAL',
      company: businessName.trim(),
      department: 'Vendor Portal',
      lastLogin: new Date(),
    });

    vendor.userAccount = user._id;
    await vendor.save();

    await Notification.create({
      category: 'Vendor Registration',
      recipientRole: 'admin',
      vendor: vendor._id,
      vendorName: vendor.companyName,
      title: `New Vendor Registration Pending Approval: ${vendor.companyName}`,
      description: `${ownerName} submitted registration for ${vendor.companyName} (${categoriesArr.join(', ') || 'Electronics'}). Review business profile & verification documents.`,
      severity: 'medium',
      recommendedAction: 'Review registration in Admin Vendor Management and approve or reject.',
      alertDate: new Date(),
    });

    await AgentExecutionLog.create({
      missionCode: 'VENDOR-ONBOARDING',
      agentId: 'risk_agent',
      agentName: 'Vendor Onboarding & Verification',
      eventType: 'APPROVAL_REQUIRED',
      status: 'Awaiting Approval',
      message: `Vendor registration submitted by ${vendor.companyName}. Status set to PENDING_APPROVAL.`,
    });

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      token,
      user: formatUserResponse(user),
      vendor: {
        id: vendor._id,
        companyName: vendor.companyName,
        verificationStatus: vendor.verificationStatus,
        accountStatus: vendor.accountStatus,
      },
      message: 'Vendor registration submitted. Your account is pending Admin approval.',
    });
  } catch (error) {
    next(error);
  }
};

const getRegistrationStatus = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'vendor' || !req.user.vendorId) {
      return res.status(403).json({ success: false, message: 'Vendor account required.' });
    }

    const vendor = await Vendor.findById(req.user.vendorId).lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor record not found.' });
    }

    res.json({
      success: true,
      data: {
        accountStatus: req.user.accountStatus,
        verificationStatus: vendor.verificationStatus,
        rejectionReason: vendor.rejectionReason || req.user.rejectionReason || '',
        vendor,
      },
    });
  } catch (error) {
    next(error);
  }
};

const resubmitRegistration = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'vendor' || !req.user.vendorId) {
      return res.status(403).json({ success: false, message: 'Vendor account required.' });
    }

    const vendor = await Vendor.findById(req.user.vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor record not found.' });
    }

    if (!['REJECTED', 'PENDING_APPROVAL'].includes(vendor.accountStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Only pending or rejected registrations can be resubmitted here.',
      });
    }

    const {
      businessName,
      businessType,
      ownerName,
      phone,
      altPhone,
      address,
      city,
      state,
      pinCode,
      country,
      productCategories,
      brandsSupplied,
      productsSupplied,
      monthlySupplyCapacity,
      minOrderQuantity,
      businessDescription,
      gstNumber,
      panNumber,
    } = req.body;

    if (businessName) vendor.companyName = businessName.trim();
    if (businessType) vendor.businessType = businessType.trim();
    if (ownerName) {
      vendor.ownerName = ownerName.trim();
      vendor.vendorName = ownerName.trim();
    }
    if (phone) vendor.phone = phone.trim();
    if (altPhone !== undefined) vendor.altPhone = altPhone.trim();
    if (address) vendor.address = address.trim();
    if (city !== undefined) vendor.city = city.trim();
    if (state !== undefined) vendor.state = state.trim();
    if (pinCode !== undefined) vendor.pinCode = pinCode.trim();
    if (country !== undefined) vendor.country = country.trim();
    if (productCategories !== undefined) vendor.productCategories = parseList(productCategories);
    if (brandsSupplied !== undefined) vendor.brandsSupplied = parseList(brandsSupplied);
    if (productsSupplied !== undefined) vendor.productsSupplied = parseList(productsSupplied);
    if (monthlySupplyCapacity !== undefined) vendor.monthlySupplyCapacity = Number(monthlySupplyCapacity) || 0;
    if (minOrderQuantity !== undefined) vendor.minOrderQuantity = Number(minOrderQuantity) || 1;
    if (businessDescription !== undefined) vendor.businessDescription = businessDescription.trim();
    if (gstNumber !== undefined) vendor.gstNumber = gstNumber.trim();
    if (panNumber !== undefined) vendor.panNumber = panNumber.trim();

    const files = req.files || {};
    if (files.gstCertificate?.[0]) vendor.verificationDocuments.gstCertificateUrl = toFileUrl(files.gstCertificate);
    if (files.businessRegistration?.[0]) vendor.verificationDocuments.businessRegistrationUrl = toFileUrl(files.businessRegistration);
    if (files.panDocument?.[0]) vendor.verificationDocuments.panDocumentUrl = toFileUrl(files.panDocument);
    if (files.otherDocument?.[0]) vendor.verificationDocuments.otherDocumentUrl = toFileUrl(files.otherDocument);

    const missing = [];
    if (!vendor.verificationDocuments?.gstCertificateUrl) missing.push('GST Certificate');
    if (!vendor.verificationDocuments?.businessRegistrationUrl) missing.push('Business Registration Certificate');
    vendor.missingDocuments = missing;
    vendor.documentsComplete = missing.length === 0;

    vendor.verificationStatus = 'PENDING_APPROVAL';
    vendor.accountStatus = 'PENDING_APPROVAL';
    vendor.rejectionReason = '';
    await vendor.save();

    req.user.accountStatus = 'PENDING_APPROVAL';
    req.user.rejectionReason = '';
    await req.user.save({ validateBeforeSave: false });

    await Notification.create({
      category: 'Vendor Registration',
      recipientRole: 'admin',
      vendor: vendor._id,
      vendorName: vendor.companyName,
      title: `Updated Vendor Registration Resubmitted: ${vendor.companyName}`,
      description: `${vendor.companyName} updated their details/documents and resubmitted for approval.`,
      severity: 'medium',
      recommendedAction: 'Review resubmitted vendor profile in Admin Vendor Management.',
      alertDate: new Date(),
    });

    res.json({
      success: true,
      data: {
        accountStatus: req.user.accountStatus,
        verificationStatus: vendor.verificationStatus,
        vendor,
      },
      message: 'Updated registration resubmitted for Admin review.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerVendor,
  getRegistrationStatus,
  resubmitRegistration,
};
