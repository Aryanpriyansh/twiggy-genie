import mongoose from 'mongoose'

const restaurantSchema = new mongoose.Schema({
  datasetId: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, default: '' },
  cuisine: { type: String, trim: true },
  cuisines: { type: [{ type: String, trim: true }], default: [] },
  city: { type: String, required: true, trim: true, maxlength: 100 },
  address: { type: String, default: '' },
  location: {
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  isOpen: { type: Boolean, default: false, index: true },
  availability: { type: mongoose.Schema.Types.Mixed, default: null },
  openHours: { type: String, trim: true },
  priceBand: { type: Number, min: 1, max: 4 },
  rating: { type: Number, min: 0, max: 5 },
  sourceData: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, minimize: false })

restaurantSchema.index({ city: 1, isOpen: 1 })
restaurantSchema.index({ name: 'text', cuisines: 'text' })

export default mongoose.models.Restaurant || mongoose.model('Restaurant', restaurantSchema)
