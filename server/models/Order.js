const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    totalAmountPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["shipped", "delivered", "cancelled", "refunded"],
      required: true,
      index: true,
    },
    deliveredAt: { type: Date, default: null },
    shippedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model("Order", orderSchema);
