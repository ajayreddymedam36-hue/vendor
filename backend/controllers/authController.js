const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role, email: user.email, vendorId: user.vendorId || null },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const formatUserResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  vendorId: user.vendorId || null,
  accountStatus: user.accountStatus || 'ACTIVE',
  rejectionReason: user.rejectionReason || '',
  company: user.company,
  department: user.department,
  lastLogin: user.lastLogin,
});

const register = async (req, res, next) => {
  try {
    const { name, email, password, role, company, department } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    const normalizedRole = String(role || '').toLowerCase();
    if (normalizedRole === 'vendor') {
      return res.status(400).json({
        success: false,
        message: 'Please complete the Vendor Registration workflow at /api/vendors/register.',
      });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    const allowedRole = normalizedRole === 'admin' ? 'admin' : 'procurement_manager';

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: allowedRole,
      accountStatus: 'ACTIVE',
      company: company || 'NexaTech Manufacturing',
      department: department || 'Procurement & Supply Chain',
      lastLogin: new Date(),
    });

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email and password.',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (user.accountStatus === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'This account has been suspended by an administrator.',
      });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user);

    res.json({
      success: true,
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res) => {
  res.json({
    success: true,
    user: formatUserResponse(req.user),
  });
};

const updateProfile = async (req, res, next) => {
  try {
    const { name, company, department } = req.body;
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      {
        ...(name ? { name: name.trim() } : {}),
        ...(company ? { company: company.trim() } : {}),
        ...(department ? { department: department.trim() } : {}),
      },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      user: formatUserResponse(updated),
    });
  } catch (error) {
    next(error);
  }
};

const updatePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password (min 6 characters) are required.',
      });
    }
    const user = await User.findById(req.user._id).select('+password');
    const ok = await user.comparePassword(currentPassword);
    if (!ok) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }
    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    next(error);
  }
};

module.exports = { register, login, getMe, updateProfile, updatePassword, generateToken, formatUserResponse };
