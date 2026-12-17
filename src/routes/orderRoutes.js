const express = require('express');
const {
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
} = require('../controllers/orderController');
const { protect, adminOnly } = require('../middleware/auth');
const {
  mongoIdParamValidation,
  updateOrderStatusValidation,
} = require('../middleware/validate');

const router = express.Router();

// All order routes require authentication
router.use(protect);

router.post('/', placeOrder);
router.get('/my-orders', getMyOrders);
router.get('/', adminOnly, getAllOrders);
router.get('/:id', mongoIdParamValidation('id'), getOrderById);
router.patch('/:id/status', adminOnly, updateOrderStatusValidation, updateOrderStatus);

module.exports = router;
