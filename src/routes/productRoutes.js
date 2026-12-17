const express = require('express');
const {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { protect, adminOnly } = require('../middleware/auth');
const {
  productCreateValidation,
  productUpdateValidation,
  productQueryValidation,
  mongoIdParamValidation,
} = require('../middleware/validate');

const router = express.Router();

router.get('/', productQueryValidation, getProducts);
router.get('/:id', mongoIdParamValidation('id'), getProductById);

router.post('/', protect, adminOnly, productCreateValidation, createProduct);
router.put('/:id', protect, adminOnly, productUpdateValidation, updateProduct);
router.delete('/:id', protect, adminOnly, mongoIdParamValidation('id'), deleteProduct);

module.exports = router;
