import mongoose from 'mongoose'

const orderStatusEventSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: ['placed', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
    required: true,
  },
  message: { type: String, trim: true, maxlength: 500 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false }, minimize: false })

orderStatusEventSchema.index({ order: 1, createdAt: 1 })
orderStatusEventSchema.index({ user: 1, createdAt: -1 })

export default mongoose.models.OrderStatusEvent || mongoose.model('OrderStatusEvent', orderStatusEventSchema)
