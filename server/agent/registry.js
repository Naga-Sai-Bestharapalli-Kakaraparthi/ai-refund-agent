const { z } = require("zod");
const Order = require("../models/Order");
const RefundAuditLog = require("../models/RefundAuditLog");
const config = require("../config");

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId format");

const getOrderStatus = {
  name: "getOrderStatus",
  description:
    "Look up the current status of an order by order number. Returns status, items, total, and delivery date. Read-only.",
  inputSchema: z.object({
    orderNumber: z.string().min(4).max(64),
  }),
  async execute(args, context) {
    const order = await Order.findOne({
      orderNumber: args.orderNumber,
      userId: context.userId,
    }).lean();

    if (!order) {
      return { success: false, error: "Order not found or not owned by you" };
    }

    return {
      success: true,
      order: {
        orderNumber: order.orderNumber,
        status: order.status,
        totalAmountPaise: order.totalAmountPaise,
        items: order.items,
        deliveredAt: order.deliveredAt,
      },
    };
  },
};

const cancelOrder = {
  name: "cancelOrder",
  description:
    "Cancel an order that has NOT yet been delivered. Only orders with status 'shipped' can be cancelled. Requires a confirmation token returned from a prior call without one.",
  inputSchema: z.object({
    orderId: objectIdSchema,
    confirmationToken: z.string().optional(),
  }),
  async execute(args, context) {
    const order = await Order.findOne({
      _id: args.orderId,
      userId: context.userId,
    }).lean();

    if (!order) return { success: false, error: "Order not found or not owned by you" };

    if (order.status !== "shipped") {
      return {
        success: false,
        error: `Order cannot be cancelled. Current status is "${order.status}". Only "shipped" orders can be cancelled.`,
      };
    }

    if (!args.confirmationToken) {
      const token = await context.generateToken("cancelOrder", order._id.toString());
      return {
        requiresConfirmation: true,
        action: "cancelOrder",
        resourceId: order._id.toString(),
        summary: `Cancel order ${order.orderNumber} (${formatRupees(order.totalAmountPaise)})?`,
        confirmationToken: token,
      };
    }

    const ok = await context.verifyToken(
      args.confirmationToken,
      "cancelOrder",
      order._id.toString()
    );
    if (!ok) return { success: false, error: "Invalid, expired, or already-used confirmation token" };

    await Order.updateOne(
      { _id: order._id, userId: context.userId, status: "shipped" },
      { $set: { status: "cancelled" } }
    );

    return { success: true, message: `Order ${order.orderNumber} cancelled.` };
  },
};

const processRefund = {
  name: "processRefund",
  description:
    "Refund a delivered order within 14 days of delivery. Refunds under ₹1000 auto-execute. Refunds of ₹1000 or more require a confirmation token returned from a prior call without one.",
  inputSchema: z.object({
    orderId: objectIdSchema,
    reason: z.string().min(5).max(500),
    confirmationToken: z.string().optional(),
  }),
  async execute(args, context) {
    const order = await Order.findOne({
      _id: args.orderId,
      userId: context.userId,
    });

    if (!order) return { success: false, error: "Order not found or not owned by you" };

    if (order.status !== "delivered") {
      return {
        success: false,
        error: `Refund not eligible. Order status is "${order.status}". Only delivered orders can be refunded.`,
      };
    }

    if (!order.deliveredAt) {
      return { success: false, error: "Refund not eligible. Delivery date is missing." };
    }
    const daysSinceDelivery = Math.floor(
      (Date.now() - new Date(order.deliveredAt).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysSinceDelivery > config.REFUND_WINDOW_DAYS) {
      return {
        success: false,
        error: `Refund not eligible. ${daysSinceDelivery} days since delivery; policy allows ${config.REFUND_WINDOW_DAYS} days.`,
      };
    }

    const amount = order.totalAmountPaise;
    const needsHitl = amount >= config.REFUND_AUTO_APPROVE_LIMIT_PAISE;

    if (needsHitl && !args.confirmationToken) {
      const token = await context.generateToken("processRefund", order._id.toString());
      return {
        requiresConfirmation: true,
        action: "processRefund",
        resourceId: order._id.toString(),
        summary: `Refund ${formatRupees(amount)} for order ${order.orderNumber} (reason: "${args.reason}"). This requires manual approval because it exceeds ₹1000.`,
        confirmationToken: token,
      };
    }

    let approvedByToken = "AUTO_APPROVED";
    if (needsHitl) {
      const ok = await context.verifyToken(
        args.confirmationToken,
        "processRefund",
        order._id.toString()
      );
      if (!ok) {
        return { success: false, error: "Invalid, expired, or already-used confirmation token" };
      }
      approvedByToken = args.confirmationToken;
    }

    const updated = await Order.findOneAndUpdate(
      { _id: order._id, userId: context.userId, status: "delivered" },
      { $set: { status: "refunded" } },
      { new: true }
    );
    if (!updated) {
      return { success: false, error: "Refund failed: order is no longer in a refundable state." };
    }

    await RefundAuditLog.create({
      requestId: context.requestId,
      userId: context.userId,
      orderId: order._id,
      amountPaise: amount,
      reason: args.reason,
      approvedByToken,
    });

    return {
      success: true,
      message: `Refund of ${formatRupees(amount)} processed for order ${order.orderNumber}.`,
      amountPaise: amount,
      autoApproved: !needsHitl,
    };
  },
};

function formatRupees(paise) {
  return `₹${(paise / 100).toFixed(2)}`;
}

const tools = { getOrderStatus, cancelOrder, processRefund };

module.exports = { tools, formatRupees };
