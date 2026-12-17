const Cart = require('../models/Cart');
const Product = require('../models/Product');
const AppError = require('../utils/AppError');

const roundCurrency = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

/**
 * Populate a cart document and compute server-side line subtotals and total amount
 * strictly from current database product prices.
 * @param {import('mongoose').Document|null} cart
 * @returns {Promise<object>}
 */
const formatCartWithServerTotals = async (cart) => {
  if (!cart) {
    return {
      items: [],
      totalItems: 0,
      totalAmount: 0,
    };
  }

  await cart.populate('items.product', 'name price category stock imageUrl');

  // Prune items whose referenced product was deleted
  const validItems = cart.items.filter((item) => item.product !== null);
  if (validItems.length !== cart.items.length) {
    cart.items = validItems.map((item) => ({
      product: item.product._id,
      quantity: item.quantity,
    }));
    await cart.save();
    await cart.populate('items.product', 'name price category stock imageUrl');
  }

  let totalItems = 0;
  let totalAmount = 0;

  const formattedItems = cart.items.map((item) => {
    const unitPrice = item.product.price;
    const subtotal = roundCurrency(unitPrice * item.quantity);
    totalItems += item.quantity;
    totalAmount += subtotal;

    return {
      product: item.product,
      quantity: item.quantity,
      unitPrice,
      subtotal,
    };
  });

  return {
    _id: cart._id,
    user: cart.user,
    items: formattedItems,
    totalItems,
    totalAmount: roundCurrency(totalAmount),
    updatedAt: cart.updatedAt,
  };
};

/**
 * @desc    Add a product to the authenticated user's cart (or increment quantity)
 * @route   POST /api/cart
 * @access  Private
 */
const addToCart = async (req, res, next) => {
  const { productId } = req.body;
  const quantity = req.body.quantity !== undefined ? Number(req.body.quantity) : 1;

  const product = await Product.findById(productId);
  if (!product) {
    return next(new AppError('Product not found.', 404));
  }

  let cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    cart = new Cart({ user: req.user._id, items: [] });
  }

  const existingIndex = cart.items.findIndex(
    (item) => item.product.toString() === productId
  );

  const currentQty = existingIndex > -1 ? cart.items[existingIndex].quantity : 0;
  const desiredQty = currentQty + quantity;

  if (desiredQty > product.stock) {
    return next(
      new AppError(
        `Insufficient stock for "${product.name}". Available: ${product.stock}, requested total: ${desiredQty}.`,
        400
      )
    );
  }

  if (existingIndex > -1) {
    cart.items[existingIndex].quantity = desiredQty;
  } else {
    cart.items.push({ product: product._id, quantity });
  }

  await cart.save();
  const formattedCart = await formatCartWithServerTotals(cart);

  return res.status(200).json({
    success: true,
    message: 'Item added to cart.',
    cart: formattedCart,
  });
};

/**
 * @desc    View the authenticated user's cart with server-calculated total
 * @route   GET /api/cart
 * @access  Private
 */
const getCart = async (req, res) => {
  const cart = await Cart.findOne({ user: req.user._id });
  const formattedCart = await formatCartWithServerTotals(cart);

  return res.status(200).json({
    success: true,
    cart: formattedCart,
  });
};

/**
 * @desc    Update quantity of an item in the cart (removes item if quantity is 0)
 * @route   PATCH /api/cart/:productId
 * @access  Private
 */
const updateCartItemQuantity = async (req, res, next) => {
  const { productId } = req.params;
  const quantity = Number(req.body.quantity);

  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    return next(new AppError('Shopping cart not found.', 404));
  }

  const existingIndex = cart.items.findIndex(
    (item) => item.product.toString() === productId
  );

  if (existingIndex === -1) {
    return next(new AppError('Product not found in cart.', 404));
  }

  if (quantity === 0) {
    cart.items.splice(existingIndex, 1);
    await cart.save();
    const formattedCart = await formatCartWithServerTotals(cart);

    return res.status(200).json({
      success: true,
      message: 'Item removed from cart.',
      cart: formattedCart,
    });
  }

  const product = await Product.findById(productId);
  if (!product) {
    return next(new AppError('Product no longer exists.', 404));
  }

  if (quantity > product.stock) {
    return next(
      new AppError(
        `Insufficient stock for "${product.name}". Available: ${product.stock}, requested: ${quantity}.`,
        400
      )
    );
  }

  cart.items[existingIndex].quantity = quantity;
  await cart.save();

  const formattedCart = await formatCartWithServerTotals(cart);

  return res.status(200).json({
    success: true,
    message: 'Cart updated successfully.',
    cart: formattedCart,
  });
};

/**
 * @desc    Remove a specific item from the cart
 * @route   DELETE /api/cart/:productId
 * @access  Private
 */
const removeFromCart = async (req, res, next) => {
  const { productId } = req.params;

  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    return next(new AppError('Shopping cart not found.', 404));
  }

  const existingIndex = cart.items.findIndex(
    (item) => item.product.toString() === productId
  );

  if (existingIndex === -1) {
    return next(new AppError('Product not found in cart.', 404));
  }

  cart.items.splice(existingIndex, 1);
  await cart.save();

  const formattedCart = await formatCartWithServerTotals(cart);

  return res.status(200).json({
    success: true,
    message: 'Item removed from cart.',
    cart: formattedCart,
  });
};

module.exports = {
  addToCart,
  getCart,
  updateCartItemQuantity,
  removeFromCart,
};
