const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Product = require('../models/Product');
const AppError = require('../utils/AppError');

const roundCurrency = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

/**
 * Check whether the connected MongoDB topology supports multi-document ACID transactions
 * (replica set or sharded mongos cluster).
 * @returns {Promise<boolean>}
 */
const supportsTransactions = async () => {
  try {
    const info = await mongoose.connection.db.admin().command({ hello: 1 });
    return Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    return false;
  }
};

/**
 * Build validated order items and server-calculated total from a user's cart.
 * Ensures every referenced product exists and has sufficient stock.
 * @param {object} cart
 * @returns {Promise<{orderItems: Array<object>, totalAmount: number}>}
 */
const prepareOrderFromCart = async (cart) => {
  if (!cart || !cart.items || cart.items.length === 0) {
    throw new AppError('Cannot place order because your cart is empty.', 400);
  }

  const productIds = cart.items.map((item) => item.product);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const orderItems = [];
  let totalAmount = 0;

  for (const cartItem of cart.items) {
    const product = productMap.get(cartItem.product.toString());
    if (!product) {
      throw new AppError(
        `A product in your cart (${cartItem.product}) is no longer available.`,
        400
      );
    }

    if (product.stock < cartItem.quantity) {
      throw new AppError(
        `Insufficient stock for "${product.name}". Available: ${product.stock}, requested: ${cartItem.quantity}.`,
        400
      );
    }

    const lineTotal = roundCurrency(product.price * cartItem.quantity);
    totalAmount += lineTotal;

    orderItems.push({
      product: product._id,
      name: product.name,
      price: product.price,
      quantity: cartItem.quantity,
    });
  }

  return {
    orderItems,
    totalAmount: roundCurrency(totalAmount),
  };
};

/**
 * Execute stock deduction, order creation, and cart clearing inside a MongoDB transaction.
 */
const placeOrderWithTransaction = async (userId, orderItems, totalAmount) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    for (const item of orderItems) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.product, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { returnDocument: 'after', session }
      );

      if (!updated) {
        throw new AppError(
          `Insufficient stock for "${item.name}" while processing order.`,
          400
        );
      }
    }

    const [order] = await Order.create(
      [
        {
          customerId: userId,
          items: orderItems,
          totalAmount,
          status: 'Pending',
        },
      ],
      { session }
    );

    await Cart.findOneAndUpdate(
      { user: userId },
      { $set: { items: [] } },
      { session }
    );

    await session.commitTransaction();
    return order;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
};

/**
 * Execute atomic conditional stock deductions with compensating rollback on standalone MongoDB
 * where multi-document transactions are unavailable.
 */
const placeOrderAtomicallyWithRollback = async (userId, orderItems, totalAmount) => {
  const deductedItems = [];

  try {
    for (const item of orderItems) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.product, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { returnDocument: 'after' }
      );

      if (!updated) {
        throw new AppError(
          `Insufficient stock for "${item.name}" while processing order.`,
          400
        );
      }

      deductedItems.push({ product: item.product, quantity: item.quantity });
    }

    const order = await Order.create({
      customerId: userId,
      items: orderItems,
      totalAmount,
      status: 'Pending',
    });

    await Cart.findOneAndUpdate({ user: userId }, { $set: { items: [] } });
    return order;
  } catch (err) {
    // Roll back any already-deducted inventory so partial updates never persist
    for (const deducted of deductedItems) {
      await Product.updateOne(
        { _id: deducted.product },
        { $inc: { stock: deducted.quantity } }
      );
    }
    throw err;
  }
};

/**
 * @desc    Place an order from the authenticated user's cart
 * @route   POST /api/orders
 * @access  Private
 */
const placeOrder = async (req, res) => {
  const cart = await Cart.findOne({ user: req.user._id });
  const { orderItems, totalAmount } = await prepareOrderFromCart(cart);

  const canUseTransactions = await supportsTransactions();
  const order = canUseTransactions
    ? await placeOrderWithTransaction(req.user._id, orderItems, totalAmount)
    : await placeOrderAtomicallyWithRollback(req.user._id, orderItems, totalAmount);

  return res.status(201).json({
    success: true,
    message: 'Order placed successfully.',
    order,
  });
};

/**
 * @desc    View logged-in customer's own order history
 * @route   GET /api/orders/my-orders
 * @access  Private
 */
const getMyOrders = async (req, res) => {
  const orders = await Order.find({ customerId: req.user._id }).sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    count: orders.length,
    orders,
  });
};

/**
 * @desc    View all orders (Admin only, optional ?status= filter)
 * @route   GET /api/orders
 * @access  Private (Admin)
 */
const getAllOrders = async (req, res, next) => {
  const { status } = req.query;
  const filter = {};

  if (status) {
    if (!Order.ORDER_STATUSES.includes(status)) {
      return next(
        new AppError(
          `Invalid status filter. Allowed values: ${Order.ORDER_STATUSES.join(', ')}`,
          400
        )
      );
    }
    filter.status = status;
  }

  const orders = await Order.find(filter)
    .populate('customerId', 'name email role')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    count: orders.length,
    orders,
  });
};

/**
 * @desc    View single order details (owner or Admin)
 * @route   GET /api/orders/:id
 * @access  Private
 */
const getOrderById = async (req, res, next) => {
  const order = await Order.findById(req.params.id).populate(
    'customerId',
    'name email role'
  );

  if (!order) {
    return next(new AppError('Order not found.', 404));
  }

  const isOwner = order.customerId._id.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    return next(new AppError('Access denied. You can only view your own orders.', 403));
  }

  return res.status(200).json({
    success: true,
    order,
  });
};

/**
 * @desc    Update order status
 * @route   PATCH /api/orders/:id/status
 * @access  Private (Admin)
 */
const updateOrderStatus = async (req, res, next) => {
  const { status } = req.body;

  const order = await Order.findByIdAndUpdate(
    req.params.id,
    { status },
    { returnDocument: 'after', runValidators: true }
  );

  if (!order) {
    return next(new AppError('Order not found.', 404));
  }

  return res.status(200).json({
    success: true,
    message: `Order status updated to "${order.status}".`,
    order,
  });
};

module.exports = {
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
};
