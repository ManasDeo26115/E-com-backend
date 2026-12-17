const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

/**
 * Generate a signed JWT containing user ID and role.
 * @param {object} user
 * @returns {string}
 */
const signToken = (user) => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new AppError('Server authentication configuration error.', 500);
  }
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    jwtSecret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

/**
 * @desc    Register a new customer user
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = async (req, res, next) => {
  const { name, email, password } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return next(new AppError('An account with this email already exists.', 400));
  }

  // Explicitly force 'customer' role to prevent client-side privilege escalation
  const user = await User.create({
    name,
    email,
    password,
    role: 'customer',
  });

  const token = signToken(user);

  return res.status(201).json({
    success: true,
    message: 'User registered successfully.',
    token,
    user,
  });
};

/**
 * @desc    Authenticate user and return JWT
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res, next) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    return next(new AppError('Invalid email or password.', 401));
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    return next(new AppError('Invalid email or password.', 401));
  }

  const token = signToken(user);

  return res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    token,
    user,
  });
};

/**
 * @desc    Get current logged-in user's profile
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
};

module.exports = { register, login, getMe };
