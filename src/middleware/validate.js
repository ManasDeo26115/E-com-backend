const { body, param, query, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');
const Order = require('../models/Order');

/**
 * Middleware that inspects express-validator results and forwards a 400 AppError if invalid.
 */
const validateRequest = (req, _res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const formattedErrors = result.array({ onlyFirstError: true }).map((err) => ({
      field: err.path,
      message: err.msg,
    }));
    return next(new AppError('Validation failed', 400, formattedErrors));
  }
  return next();
};

const registerValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  validateRequest,
];

const loginValidation = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  validateRequest,
];

const mongoIdParamValidation = (paramName = 'id') => [
  param(paramName).isMongoId().withMessage(`Invalid ${paramName} format`),
  validateRequest,
];

const productCreateValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Product name is required')
    .isLength({ max: 200 })
    .withMessage('Product name cannot exceed 200 characters'),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Product description is required')
    .isLength({ max: 2000 })
    .withMessage('Product description cannot exceed 2000 characters'),
  body('price')
    .notEmpty()
    .withMessage('Product price is required')
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number'),
  body('category').trim().notEmpty().withMessage('Product category is required'),
  body('stock')
    .notEmpty()
    .withMessage('Product stock is required')
    .isInt({ min: 0 })
    .withMessage('Stock must be a non-negative integer'),
  body('imageUrl')
    .optional({ values: 'falsy' })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('imageUrl must be a valid http/https URL'),
  validateRequest,
];

const productUpdateValidation = [
  param('id').isMongoId().withMessage('Invalid id format'),
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product name cannot be empty')
    .isLength({ max: 200 })
    .withMessage('Product name cannot exceed 200 characters'),
  body('description')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product description cannot be empty')
    .isLength({ max: 2000 })
    .withMessage('Product description cannot exceed 2000 characters'),
  body('price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number'),
  body('category')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product category cannot be empty'),
  body('stock')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Stock must be a non-negative integer'),
  body('imageUrl')
    .optional({ values: 'falsy' })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('imageUrl must be a valid http/https URL'),
  validateRequest,
];

const productQueryValidation = [
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('minPrice must be a non-negative number'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('maxPrice must be a non-negative number'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
  validateRequest,
];

const addToCartValidation = [
  body('productId')
    .notEmpty()
    .withMessage('productId is required')
    .isMongoId()
    .withMessage('Invalid productId format'),
  body('quantity')
    .optional()
    .isInt({ min: 1 })
    .withMessage('quantity must be a positive integer'),
  validateRequest,
];

const updateCartValidation = [
  param('productId').isMongoId().withMessage('Invalid productId format'),
  body('quantity')
    .exists({ checkNull: true })
    .withMessage('quantity is required')
    .isInt({ min: 0 })
    .withMessage('quantity must be an integer greater than or equal to 0'),
  validateRequest,
];

const updateOrderStatusValidation = [
  param('id').isMongoId().withMessage('Invalid id format'),
  body('status')
    .trim()
    .notEmpty()
    .withMessage('status is required')
    .isIn(Order.ORDER_STATUSES)
    .withMessage(`status must be one of: ${Order.ORDER_STATUSES.join(', ')}`),
  validateRequest,
];

module.exports = {
  validateRequest,
  registerValidation,
  loginValidation,
  mongoIdParamValidation,
  productCreateValidation,
  productUpdateValidation,
  productQueryValidation,
  addToCartValidation,
  updateCartValidation,
  updateOrderStatusValidation,
};
