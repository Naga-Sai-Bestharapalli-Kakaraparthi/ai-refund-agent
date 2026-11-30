require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const config = require("../config");
const User = require("../models/User");
const Order = require("../models/Order");

async function seed() {
  await mongoose.connect(config.MONGO_URI);

  await User.deleteMany({ email: "test@example.com" });
  await Order.deleteMany({});

  const passwordHash = await bcrypt.hash("password123", 10);
  const user = await User.create({
    email: "test@example.com",
    passwordHash,
    name: "Test User",
  });

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  const orders = await Order.insertMany([
    {
      orderNumber: "ORD-1001",
      userId: user._id,
      items: [{ sku: "SKU-A", name: "Wireless Mouse", quantity: 1, unitPricePaise: 50000 }],
      totalAmountPaise: 50000,
      status: "delivered",
      deliveredAt: new Date(now - 2 * day),
    },
    {
      orderNumber: "ORD-1002",
      userId: user._id,
      items: [{ sku: "SKU-B", name: "Mechanical Keyboard", quantity: 1, unitPricePaise: 250000 }],
      totalAmountPaise: 250000,
      status: "delivered",
      deliveredAt: new Date(now - 3 * day),
    },
    {
      orderNumber: "ORD-1003",
      userId: user._id,
      items: [{ sku: "SKU-C", name: "USB-C Hub", quantity: 1, unitPricePaise: 150000 }],
      totalAmountPaise: 150000,
      status: "shipped",
      shippedAt: new Date(now - 1 * day),
    },
    {
      orderNumber: "ORD-1004",
      userId: user._id,
      items: [{ sku: "SKU-D", name: "Monitor Stand", quantity: 1, unitPricePaise: 80000 }],
      totalAmountPaise: 80000,
      status: "delivered",
      deliveredAt: new Date(now - 20 * day),
    },
  ]);

  const token = jwt.sign(
    { sub: user._id.toString(), email: user.email },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES_IN }
  );

  console.log("\n═══ Seeded ═══");
  console.log("User:", user.email, "/ password123");
  console.log("Orders:", orders.map((o) => `${o.orderNumber} ${o.status} ₹${o.totalAmountPaise / 100}`).join(", "));
  console.log("\nJWT (paste into Authorization: Bearer <token>):\n");
  console.log(token);
  console.log("\n");

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
