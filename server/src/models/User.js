import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 100 },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    unique: true,
    sparse: true,
    maxlength: 254,
  },
  passwordHash: { type: String, select: false },
  diet: {
    type: String,
    enum: ['veg', 'jain', 'eggetarian', 'nonveg'],
    default: 'veg',
  },
  allergens: { type: [{ type: String, trim: true, lowercase: true }], default: [] },
  city: { type: String, trim: true, maxlength: 100 },
  address: { type: String, trim: true, maxlength: 300 },
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
  budgetPaise: { type: Number, min: 0, validate: Number.isSafeInteger },
}, { timestamps: true })

userSchema.index({ city: 1 })

export default mongoose.models.User || mongoose.model('User', userSchema)
