const Product = require('../models/Product');
const Cart = require('../models/Cart');
const AppError = require('../utils/AppError');

/**
 * Escape special regex characters in user-supplied search/filter strings.
 * @param {string} value
 * @returns {string}
 */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @desc    Create a new product
 * @route   POST /api/products
 * @access  Private (Admin)
 */
const createProduct = async (req, res) => {
  const { name, description, price, category, stock, imageUrl } = req.body;

  const product = await Product.create({
    name,
    description,
    price: Number(price),
    category,
    stock: Number(stock),
    imageUrl: imageUrl || '',
  });

  return res.status(201).json({
    success: true,
    message: 'Product created successfully.',
    product,
  });
};

/**
 * @desc    List products with optional keyword search, category, and price range filters
 * @route   GET /api/products
 * @access  Public
 */
const getProducts = async (req, res, next) => {
  const { search, category, minPrice, maxPrice, page = 1, limit = 20 } = req.query;

  const filter = {};

  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: searchRegex }, { description: searchRegex }];
  }

  if (category && category.trim()) {
    filter.category = new RegExp(`^${escapeRegex(category.trim())}$`, 'i');
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    const min = minPrice !== undefined ? Number(minPrice) : undefined;
    const max = maxPrice !== undefined ? Number(maxPrice) : undefined;

    if (min !== undefined && max !== undefined && min > max) {
      return next(new AppError('minPrice cannot be greater than maxPrice.', 400));
    }

    filter.price = {};
    if (min !== undefined) filter.price.$gte = min;
    if (max !== undefined) filter.price.$lte = max;
  }

  const pageNum = Number(page);
  const limitNum = Number(limit);
  const skip = (pageNum - 1) * limitNum;

  const [products, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
    Product.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    count: products.length,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum) || 1,
    },
    products,
  });
};

/**
 * @desc    Get a single product by ID
 * @route   GET /api/products/:id
 * @access  Public
 */
const getProductById = async (req, res, next) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    return next(new AppError('Product not found.', 404));
  }

  return res.status(200).json({
    success: true,
    product,
  });
};

/**
 * @desc    Update an existing product
 * @route   PUT /api/products/:id
 * @access  Private (Admin)
 */
const updateProduct = async (req, res, next) => {
  const allowedFields = ['name', 'description', 'price', 'category', 'stock', 'imageUrl'];
  const updates = {};

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] =
        field === 'price' || field === 'stock' ? Number(req.body[field]) : req.body[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return next(new AppError('Please provide at least one field to update.', 400));
  }

  const product = await Product.findByIdAndUpdate(req.params.id, updates, {
    returnDocument: 'after',
    runValidators: true,
  });

  if (!product) {
    return next(new AppError('Product not found.', 404));
  }

  return res.status(200).json({
    success: true,
    message: 'Product updated successfully.',
    product,
  });
};

/**
 * @desc    Delete a product
 * @route   DELETE /api/products/:id
 * @access  Private (Admin)
 */
const deleteProduct = async (req, res, next) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) {
    return next(new AppError('Product not found.', 404));
  }

  // Clean up references to the deleted product from any active shopping carts
  await Cart.updateMany({}, { $pull: { items: { product: product._id } } });

  return res.status(200).json({
    success: true,
    message: 'Product deleted successfully.',
  });
};

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
