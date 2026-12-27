import mongoose from 'mongoose'

const confirmationItemSchema = new mongoose.Schema({
  dish: { type: mongoose.Schema.Types.ObjectId, ref: 'Dish', required: true },
  quantity: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
}, { _id: false })

const orderConfirmationSchema = new mongoose.Schema({
  confirmationId: { type: String, required: true, unique: true, select: false },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  cart: { type: mongoose.Schema.Types.ObjectId, ref: 'Cart', required: true },
  cartRevision: { type: Number, required: true, min: 0 },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
  items: { type: [confirmationItemSchema], required: true, validate: items => items.length > 0 },
  totalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  expiresAt: { type: Date, required: true, index: true },
  usedAt: { type: Date, default: null },
  invalidatedAt: { type: Date, default: null },
}, { timestamps: true })

orderConfirmationSchema.index({ user: 1, createdAt: -1 })

export default mongoose.models.OrderConfirmation || mongoose.model('OrderConfirmation', orderConfirmationSchema)
