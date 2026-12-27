import mongoose from 'mongoose'

const orderItemSchema = new mongoose.Schema({
  dish: { type: mongoose.Schema.Types.ObjectId, ref: 'Dish', required: true },
  dishName: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
}, { _id: false })

const orderSchema = new mongoose.Schema({
  confirmationId: { type: String, required: true, unique: true, select: false },
  cart: { type: mongoose.Schema.Types.ObjectId, ref: 'Cart', required: true },
  cartRevision: { type: Number, required: true, min: 0 },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
  items: { type: [orderItemSchema], required: true, validate: items => items.length > 0 },
  subtotalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  deliveryFeePaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  totalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  status: {
    type: String,
    enum: ['placed', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
    default: 'placed',
    index: true,
  },
}, { timestamps: true })

orderSchema.index({ user: 1, createdAt: -1 })
orderSchema.index({ cart: 1, cartRevision: 1 }, { unique: true })

export default mongoose.models.Order || mongoose.model('Order', orderSchema)
