const mongoose = require("mongoose");

const refundAuditLogSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    amountPaise: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true },
    approvedByToken: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

refundAuditLogSchema.pre("updateOne", function () { throw new Error("Audit logs are immutable"); });
refundAuditLogSchema.pre("deleteOne", function () { throw new Error("Audit logs are immutable"); });

module.exports = mongoose.model("RefundAuditLog", refundAuditLogSchema);
