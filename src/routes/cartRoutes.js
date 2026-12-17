const express = require('express');
const {
  addToCart,
  getCart,
  updateCartItemQuantity,
  removeFromCart,
} = require('../controllers/cartController');
const { protect } = require('../middleware/auth');
const {
  addToCartValidation,
  updateCartValidation,
  mongoIdParamValidation,
} = require('../middleware/validate');

const router = express.Router();

// All cart routes require authentication
router.use(protect);

router.post('/', addToCartValidation, addToCart);
router.get('/', getCart);
router.patch('/:productId', updateCartValidation, updateCartItemQuantity);
router.delete('/:productId', mongoIdParamValidation('productId'), removeFromCart);

module.exports = router;
