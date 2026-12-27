import mongoose from 'mongoose'

const cartItemSchema = new mongoose.Schema({
  dish: { type: mongoose.Schema.Types.ObjectId, ref: 'Dish', required: true },
  quantity: { type: Number, required: true, min: 1, max: 99, validate: Number.isSafeInteger },
}, { _id: false })

const cartSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', default: null },
  items: { type: [cartItemSchema], default: [] },
  revision: { type: Number, default: 0, min: 0 },
  checkoutConfirmationId: { type: String, default: null, select: false },
}, { timestamps: true })

export default mongoose.models.Cart || mongoose.model('Cart', cartSchema)
