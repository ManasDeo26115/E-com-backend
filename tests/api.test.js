const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key';
process.env.JWT_EXPIRES_IN = '1d';

const app = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Cart = require('../src/models/Cart');
const Order = require('../src/models/Order');

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/ecommerce_test_db';

describe('E-Commerce Backend API', () => {
  let adminToken;
  let customerToken;
  let secondCustomerToken;
  let createdProductId;
  let limitedStockProductId;

  before(async () => {
    await mongoose.connect(TEST_MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Cart.deleteMany({}),
      Order.deleteMany({}),
    ]);

    // Seed admin directly in DB (public /register always forces customer role)
    await User.create({
      name: 'Admin Tester',
      email: 'admin@test.com',
      password: 'Password123!',
      role: 'admin',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@test.com',
      password: 'Password123!',
    });
    adminToken = adminLogin.body.token;

    // Register primary customer via API
    const customerReg = await request(app).post('/api/auth/register').send({
      name: 'Customer One',
      email: 'customer1@test.com',
      password: 'Password123!',
      role: 'admin', // Attempt privilege escalation — must be ignored
    });
    assert.equal(customerReg.status, 201);
    assert.equal(customerReg.body.user.role, 'customer');
    customerToken = customerReg.body.token;

    // Register secondary customer
    const customer2Reg = await request(app).post('/api/auth/register').send({
      name: 'Customer Two',
      email: 'customer2@test.com',
      password: 'Password123!',
    });
    secondCustomerToken = customer2Reg.body.token;

    // Seed products via Admin endpoint
    const prod1 = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Wireless Headphones',
        description: 'High fidelity Bluetooth audio headphones',
        price: 150,
        category: 'Electronics',
        stock: 10,
        imageUrl: 'https://example.com/headphones.jpg',
      });
    createdProductId = prod1.body.product._id;

    const prod2 = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Ceramic Mug',
        description: 'Minimalist stoneware coffee mug',
        price: 25,
        category: 'Home',
        stock: 2,
      });
    limitedStockProductId = prod2.body.product._id;
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
  });

  describe('Health & Root', () => {
    it('returns 200 on root and health endpoints', async () => {
      const rootRes = await request(app).get('/');
      assert.equal(rootRes.status, 200);
      assert.equal(rootRes.body.success, true);

      const healthRes = await request(app).get('/api/health');
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.body.status, 'ok');
    });
  });

  describe('Authentication & RBAC', () => {
    it('rejects duplicate email registration with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Duplicate User',
        email: 'customer1@test.com',
        password: 'Password123!',
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    });

    it('rejects invalid login credentials with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'customer1@test.com',
        password: 'WrongPassword!',
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    it('returns 401 for protected routes without token', async () => {
      const res = await request(app).get('/api/cart');
      assert.equal(res.status, 401);
    });

    it('returns 403 when customer attempts admin-only product creation', async () => {
      const res = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          name: 'Unauthorized Item',
          description: 'Should fail',
          price: 10,
          category: 'Test',
          stock: 5,
        });
      assert.equal(res.status, 403);
    });
  });

  describe('Products (CRUD, Search & Filter)', () => {
    it('lists products publicly and supports search, category, and price range filters', async () => {
      const allRes = await request(app).get('/api/products');
      assert.equal(allRes.status, 200);
      assert.equal(allRes.body.products.length, 2);

      const searchRes = await request(app).get('/api/products?search=bluetooth');
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.products.length, 1);
      assert.equal(searchRes.body.products[0].name, 'Wireless Headphones');

      const catRes = await request(app).get('/api/products?category=home');
      assert.equal(catRes.status, 200);
      assert.equal(catRes.body.products.length, 1);
      assert.equal(catRes.body.products[0].name, 'Ceramic Mug');

      const priceRes = await request(app).get('/api/products?minPrice=100&maxPrice=200');
      assert.equal(priceRes.status, 200);
      assert.equal(priceRes.body.products.length, 1);
      assert.equal(priceRes.body.products[0].price, 150);
    });

    it('gets single product by ID and returns 404 for unknown valid ObjectId', async () => {
      const okRes = await request(app).get(`/api/products/${createdProductId}`);
      assert.equal(okRes.status, 200);
      assert.equal(okRes.body.product.name, 'Wireless Headphones');

      const missingId = new mongoose.Types.ObjectId();
      const notFoundRes = await request(app).get(`/api/products/${missingId}`);
      assert.equal(notFoundRes.status, 404);
    });

    it('allows admin to update and delete a product', async () => {
      const updateRes = await request(app)
        .put(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ price: 175, stock: 15 });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.body.product.price, 175);
      assert.equal(updateRes.body.product.stock, 15);

      const deleteRes = await request(app)
        .delete(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(deleteRes.status, 200);

      const getDeleted = await request(app).get(`/api/products/${createdProductId}`);
      assert.equal(getDeleted.status, 404);
    });
  });

  describe('Shopping Cart', () => {
    it('adds items, increments quantity, validates stock, computes server total, updates, and removes', async () => {
      // Add 2 headphones ($150 each = $300)
      const add1 = await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: createdProductId, quantity: 2 });
      assert.equal(add1.status, 200);
      assert.equal(add1.body.cart.totalAmount, 300);

      // Add 1 more headphone -> quantity becomes 3 ($450)
      const add2 = await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: createdProductId, quantity: 1 });
      assert.equal(add2.status, 200);
      assert.equal(add2.body.cart.items[0].quantity, 3);
      assert.equal(add2.body.cart.totalAmount, 450);

      // Exceeding stock fails with 400
      const overStock = await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: createdProductId, quantity: 20 });
      assert.equal(overStock.status, 400);

      // Update quantity to 0 removes item
      const zeroUpdate = await request(app)
        .patch(`/api/cart/${createdProductId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ quantity: 0 });
      assert.equal(zeroUpdate.status, 200);
      assert.equal(zeroUpdate.body.cart.items.length, 0);
      assert.equal(zeroUpdate.body.cart.totalAmount, 0);

      // Add mug and delete it directly
      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: limitedStockProductId, quantity: 1 });

      const removeRes = await request(app)
        .delete(`/api/cart/${limitedStockProductId}`)
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(removeRes.status, 200);
      assert.equal(removeRes.body.cart.items.length, 0);
    });
  });

  describe('Order Placement, Stock Reduction & Admin Status Updates', () => {
    it('places order, reduces stock atomically, clears cart, and updates status', async () => {
      // Customer 1 adds 2 headphones ($300) and 1 mug ($25) -> total $325
      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: createdProductId, quantity: 2 });

      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: limitedStockProductId, quantity: 1 });

      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`);

      assert.equal(orderRes.status, 201);
      assert.equal(orderRes.body.order.totalAmount, 325);
      assert.equal(orderRes.body.order.status, 'Pending');
      assert.equal(orderRes.body.order.items.length, 2);

      // Cart must be cleared
      const cartAfter = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(cartAfter.body.cart.items.length, 0);

      // Stock must be reduced (10 -> 8, 2 -> 1)
      const p1After = await request(app).get(`/api/products/${createdProductId}`);
      const p2After = await request(app).get(`/api/products/${limitedStockProductId}`);
      assert.equal(p1After.body.product.stock, 8);
      assert.equal(p2After.body.product.stock, 1);

      // Customer sees their order history
      const myOrdersRes = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(myOrdersRes.status, 200);
      assert.equal(myOrdersRes.body.orders.length, 1);

      // Customer cannot update order status (403)
      const orderId = orderRes.body.order._id;
      const forbiddenStatus = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ status: 'Shipped' });
      assert.equal(forbiddenStatus.status, 403);

      // Admin updates order status
      const adminStatus = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Shipped' });
      assert.equal(adminStatus.status, 200);
      assert.equal(adminStatus.body.order.status, 'Shipped');
    });

    it('aborts order placement without partial stock reduction if stock becomes insufficient', async () => {
      // Customer 1 & Customer 2 both add all 2 remaining mugs to their carts
      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: createdProductId, quantity: 3 });

      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: limitedStockProductId, quantity: 2 });

      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${secondCustomerToken}`)
        .send({ productId: limitedStockProductId, quantity: 2 });

      // Customer 2 checks out first, consuming all 2 mugs
      const firstOrder = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${secondCustomerToken}`);
      assert.equal(firstOrder.status, 201);

      // Customer 1 attempts checkout — must fail and NOT deduct headphones stock (still 10)
      const failedOrder = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(failedOrder.status, 400);

      const headphonesCheck = await request(app).get(`/api/products/${createdProductId}`);
      assert.equal(headphonesCheck.body.product.stock, 10);
    });
  });
});
