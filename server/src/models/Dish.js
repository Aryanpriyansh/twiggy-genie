import mongoose from 'mongoose'

const dishSchema = new mongoose.Schema({
  datasetId: { type: String, required: true, unique: true, trim: true },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: true,
    index: true,
  },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, default: '' },
  cuisine: { type: String, trim: true },
  dietCategory: {
    type: String,
    enum: ['veg', 'eggetarian', 'nonveg'],
    required: true,
  },
  jainFriendly: { type: Boolean, default: false },
  spiceLevel: { type: Number, min: 0, max: 5 },
  allergens: { type: [{ type: String, trim: true, lowercase: true }], default: [] },
  pricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  preparationTimeMinutes: { type: Number, min: 0 },
  rating: { type: Number, min: 0, max: 5 },
  sourceData: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, minimize: false })

dishSchema.index({ restaurant: 1, name: 1 })
dishSchema.index({ dietCategory: 1, jainFriendly: 1, pricePaise: 1 })

export default mongoose.models.Dish || mongoose.model('Dish', dishSchema)
