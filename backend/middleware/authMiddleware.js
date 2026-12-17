const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Vendor = require('../models/Vendor');

const protect = async (req, res, next) => {
  try {
    let token = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in to access VendorIQ.',
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.',
      });
    }

    if (user.accountStatus === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended. Please contact an administrator.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    });
  }
};

const authorize = (...roles) => {
  const normalized = roles.map((r) => String(r).toLowerCase());
  return (req, res, next) => {
    if (!req.user || !normalized.includes(String(req.user.role).toLowerCase())) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Requires role: ${roles.join(' or ')}.`,
      });
    }
    next();
  };
};

/**
 * Strict Vendor isolation & approval guard.
 * Derives vendorId exclusively from the server-side authenticated User record.
 */
const requireApprovedVendor = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'vendor') {
      return res.status(403).json({
        success: false,
        message: 'Vendor portal access is restricted to approved Vendor accounts.',
      });
    }

    if (req.user.accountStatus !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        code: 'VENDOR_NOT_APPROVED',
        accountStatus: req.user.accountStatus,
        rejectionReason: req.user.rejectionReason || '',
        message:
          req.user.accountStatus === 'PENDING_APPROVAL'
            ? 'Your vendor registration is awaiting Admin approval.'
            : `Vendor account is ${req.user.accountStatus}.`,
      });
    }

    if (!req.user.vendorId) {
      return res.status(403).json({
        success: false,
        message: 'No linked vendor business profile found for this account.',
      });
    }

    const vendor = await Vendor.findById(req.user.vendorId);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: 'Linked vendor record not found.',
      });
    }

    if (vendor.accountStatus !== 'ACTIVE' || vendor.verificationStatus !== 'APPROVED') {
      return res.status(403).json({
        success: false,
        code: 'VENDOR_NOT_APPROVED',
        accountStatus: vendor.accountStatus,
        verificationStatus: vendor.verificationStatus,
        rejectionReason: vendor.rejectionReason || '',
        message: `Vendor profile is ${vendor.accountStatus}. Access to Vendor Dashboard is blocked.`,
      });
    }

    req.vendor = vendor;
    req.vendorId = vendor._id;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { protect, authorize, requireApprovedVendor };
