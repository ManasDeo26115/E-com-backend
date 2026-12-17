# E-Commerce Backend API (Assignment 2)

A production-ready RESTful E-Commerce Backend API built with **Node.js**, **Express.js**, **MongoDB/Mongoose**, and **JWT** authentication with Role-Based Access Control (RBAC).

---

## Tech Stack
- **Runtime & Framework:** Node.js, Express.js (v5)
- **Database:** MongoDB with Mongoose (v9)
- **Auth & Security:** `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `dotenv`
- **Validation:** `express-validator`
- **Testing:** Node.js Test Runner (`node:test`) & Supertest

---

## Project Structure

```text
├── seed.js                      # Database seeder (1 Admin, 1 Customer, 8 Products)
├── .env.example                 # Environment variable template
├── tests/
│   └── api.test.js              # End-to-end integration test suite
└── src/
    ├── app.js                   # Express app, middleware & route mounting
    ├── server.js                # Server entry point & graceful shutdown
    ├── config/
    │   └── db.js                # MongoDB connection setup
    ├── models/
    │   ├── User.js              # User schema with bcrypt pre-save hook
    │   ├── Product.js           # Product schema with text index
    │   ├── Cart.js              # Per-user shopping cart schema
    │   └── Order.js             # Order schema with item price snapshots
    ├── controllers/
    │   ├── authController.js
    │   ├── productController.js
    │   ├── cartController.js
    │   └── orderController.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── productRoutes.js
    │   ├── cartRoutes.js
    │   └── orderRoutes.js
    ├── middleware/
    │   ├── auth.js              # `protect` & `adminOnly` guards
    │   ├── errorHandler.js      # Centralized 404 & JSON error handler
    │   └── validate.js          # Request validation rules
    └── utils/
        └── AppError.js          # Operational error class
```

---

## Setup Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Update `MONGO_URI` and `JWT_SECRET` in `.env` if needed. Ensure MongoDB is running locally (default: `mongodb://127.0.0.1:27017/ecommerce_db`).

3. **Seed the database**
   ```bash
   npm run seed
   ```
   This populates:
   - **Admin:** `admin@example.com` / `AdminPassword123!`
   - **Customer:** `customer@example.com` / `CustomerPassword123!`
   - **8 sample products** across Electronics, Accessories, Lifestyle, Furniture, Wearables, and Home.

4. **Start the server**
   ```bash
   # Development (auto-reload)
   npm run dev

   # Production
   npm start
   ```

5. **Run automated tests**
   ```bash
   npm test
   ```

---

## Deploying to Render (with MongoDB Atlas)

This repository includes a [render.yaml](render.yaml) Blueprint ready for Render.

1. **Configure MongoDB Atlas**
   - In MongoDB Atlas, go to **Security -> Database Access** and ensure your database user has `readWrite` (or `atlasAdmin`) permissions on `ecommerce_db`.
   - Go to **Security -> Network Access** and add `0.0.0.0/0` (Allow Access from Anywhere) so Render's servers can connect.
   - Go to **Database -> Connect -> Drivers** and copy your connection string:
     ```text
     mongodb+srv://<db_username>:<db_password>@<cluster-host>.mongodb.net/ecommerce_db?retryWrites=true&w=majority
     ```
     *(If your password contains special characters such as `@`, `:`, `/`, `#`, or `?`, URL-encode them first.)*

2. **Deploy via Render Blueprint**
   - Push this repository to GitHub (`git push -u origin main`).
   - In the Render Dashboard, select **New + -> Blueprint** and connect your GitHub repository.
   - **Root Directory:** Leave blank (or `.`), since `package.json`, `render.yaml`, and `src/` are at the repository root.
   - Render reads `render.yaml` automatically (`buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /api/health`, auto-generated `JWT_SECRET`).
   - When prompted for `MONGO_URI`, paste your MongoDB Atlas `mongodb+srv://...` connection string (do **not** commit credentials into Git).

3. **Seed Your Atlas Database (Optional)**
   Run the seeder once against your Atlas URI from your local machine:
   ```bash
   MONGO_URI="mongodb+srv://<db_username>:<db_password>@<cluster-host>.mongodb.net/ecommerce_db?retryWrites=true&w=majority" npm run seed
   ```

4. **Verify the Live Service**
   Once Render finishes deploying, verify:
   - `GET https://<your-render-service>.onrender.com/`
   - `GET https://<your-render-service>.onrender.com/api/health`

---

## API Endpoints Summary

| Domain | Method & Path | Access | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public | API health check |
| **Auth** | `POST /api/auth/register` | Public | Register a new customer account |
| **Auth** | `POST /api/auth/login` | Public | Log in and receive JWT |
| **Auth** | `GET /api/auth/me` | Private | Get current user profile |
| **Products** | `GET /api/products` | Public | List/search/filter (`?search=`, `?category=`, `?minPrice=`, `?maxPrice=`, `?page=`, `?limit=`) |
| **Products** | `GET /api/products/:id` | Public | Get single product details |
| **Products** | `POST /api/products` | Admin | Create a product |
| **Products** | `PUT /api/products/:id` | Admin | Update a product |
| **Products** | `DELETE /api/products/:id` | Admin | Delete a product |
| **Cart** | `POST /api/cart` | Private | Add item / increment quantity |
| **Cart** | `GET /api/cart` | Private | View cart with server-calculated totals |
| **Cart** | `PATCH /api/cart/:productId` | Private | Update item quantity (`0` removes item) |
| **Cart** | `DELETE /api/cart/:productId` | Private | Remove item from cart |
| **Orders** | `POST /api/orders` | Private | Place order from cart (atomic stock reduction + cart clear) |
| **Orders** | `GET /api/orders/my-orders` | Private | View logged-in customer's order history |
| **Orders** | `GET /api/orders` | Admin | View all orders (supports `?status=`) |
| **Orders** | `GET /api/orders/:id` | Owner / Admin | View single order details |
| **Orders** | `PATCH /api/orders/:id/status` | Admin | Update order status (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`) |

---

## End-to-End `curl` Testing Walkthrough

Set the base URL:
```bash
BASE_URL="http://localhost:5000/api"
```

### 1. Register a New Customer
```bash
curl -X POST "$BASE_URL/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alex Rivera",
    "email": "alex@example.com",
    "password": "Password123!"
  }'
```

### 2. Log In as Customer & Admin
```bash
# Customer login
CUSTOMER_TOKEN=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@example.com","password":"CustomerPassword123!"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).token")

# Admin login
ADMIN_TOKEN=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"AdminPassword123!"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).token")
```

### 3. Browse, Search & Filter Products
```bash
# List all products
curl "$BASE_URL/products"

# Filter by keyword, category, and price range
curl "$BASE_URL/products?search=keyboard&category=Electronics&minPrice=50&maxPrice=200"
```

### 4. Admin Creates a Product
```bash
curl -X POST "$BASE_URL/products" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "USB-C Docking Station",
    "description": "12-in-1 dual 4K HDMI USB-C hub with 100W pass-through charging.",
    "price": 89.99,
    "category": "Electronics",
    "stock": 15,
    "imageUrl": "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800"
  }'
```

### 5. Add Item to Cart & View Server-Calculated Total
Replace `<PRODUCT_ID>` with an `_id` from `GET /api/products`:
```bash
curl -X POST "$BASE_URL/cart" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"productId":"<PRODUCT_ID>","quantity":2}'

curl "$BASE_URL/cart" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

### 6. Update Cart Quantity or Remove Item
```bash
# Update quantity to 1 (set to 0 to remove)
curl -X PATCH "$BASE_URL/cart/<PRODUCT_ID>" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"quantity":1}'
```

### 7. Place an Order (Stock Reduced & Cart Cleared)
```bash
curl -X POST "$BASE_URL/orders" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

### 8. Verify Reduced Stock & Customer Order History
```bash
curl "$BASE_URL/products/<PRODUCT_ID>"

curl "$BASE_URL/orders/my-orders" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

### 9. Admin Updates Order Status
Replace `<ORDER_ID>` with the `_id` returned when placing the order:
```bash
curl -X PATCH "$BASE_URL/orders/<ORDER_ID>/status" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"Shipped"}'
```
