require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const User = require('./src/models/User');
const Product = require('./src/models/Product');
const Cart = require('./src/models/Cart');
const Order = require('./src/models/Order');

const sampleUsers = [
  {
    name: 'Admin User',
    email: 'admin@example.com',
    password: 'AdminPassword123!',
    role: 'admin',
  },
  {
    name: 'Jane Customer',
    email: 'customer@example.com',
    password: 'CustomerPassword123!',
    role: 'customer',
  },
];

const sampleProducts = [
  {
    name: 'Wireless Noise-Canceling Headphones',
    description: 'Over-ear Bluetooth 5.3 headphones with active noise cancellation and 35-hour battery life.',
    price: 199.99,
    category: 'Electronics',
    stock: 25,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
  },
  {
    name: 'Mechanical Gaming Keyboard',
    description: 'Compact 75% hot-swappable mechanical keyboard with tactile switches and aluminum frame.',
    price: 129.5,
    category: 'Electronics',
    stock: 40,
    imageUrl: 'https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?w=800',
  },
  {
    name: '4K USB-C Monitor 27"',
    description: 'IPS UHD display with 99% sRGB color accuracy and 65W USB-C power delivery.',
    price: 389.0,
    category: 'Electronics',
    stock: 12,
    imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=800',
  },
  {
    name: 'Minimalist Leather Backpack',
    description: 'Full-grain leather commuter backpack with padded 16-inch laptop sleeve.',
    price: 149.0,
    category: 'Accessories',
    stock: 18,
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',
  },
  {
    name: 'Insulated Stainless Steel Bottle',
    description: 'Double-wall vacuum insulated 32oz bottle that keeps drinks cold for 24 hours.',
    price: 34.99,
    category: 'Lifestyle',
    stock: 60,
    imageUrl: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=800',
  },
  {
    name: 'Ergonomic Mesh Office Chair',
    description: 'Adjustable lumbar support, breathable mesh backrest, and 3D armrests.',
    price: 279.0,
    category: 'Furniture',
    stock: 10,
    imageUrl: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=800',
  },
  {
    name: 'Smart Fitness Watch',
    description: 'Water-resistant fitness tracker with heart-rate monitoring, GPS, and 7-day battery.',
    price: 159.95,
    category: 'Wearables',
    stock: 30,
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800',
  },
  {
    name: 'Ceramic Pour-Over Coffee Dripper',
    description: 'Handcrafted stoneware coffee dripper designed for clean, balanced extraction.',
    price: 28.0,
    category: 'Home',
    stock: 45,
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800',
  },
];

const seedDatabase = async () => {
  try {
    await connectDB();

    console.log('Clearing existing collections...');
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Cart.deleteMany({}),
      Order.deleteMany({}),
    ]);

    console.log('Creating users...');
    // Use User.create so the pre-save bcrypt password-hashing hook runs
    const createdUsers = await User.create(sampleUsers);

    console.log('Creating sample products...');
    const createdProducts = await Product.insertMany(sampleProducts);

    console.log(`Seeded ${createdUsers.length} users and ${createdProducts.length} products.`);
    console.log('\nTest Credentials:');
    console.log('  Admin    -> email: admin@example.com    | password: AdminPassword123!');
    console.log('  Customer -> email: customer@example.com | password: CustomerPassword123!');
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

seedDatabase();
