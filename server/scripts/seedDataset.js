import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectDatabase, disconnectDatabase } from '../src/config/database.js'
import Restaurant from '../src/models/Restaurant.js'
import Dish from '../src/models/Dish.js'

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const defaultDatasetDirectory = path.resolve(scriptDirectory, '../../data/twiggy_genie_v1')
const datasetDirectory = path.resolve(process.argv[2] || defaultDatasetDirectory)

async function readArray(filename) {
  const filePath = path.join(datasetDirectory, filename)
  const contents = await import('node:fs/promises').then(fs => fs.readFile(filePath, 'utf8'))
  const value = JSON.parse(contents)
  if (!Array.isArray(value)) throw new Error(`${filename} must contain a JSON array.`)
  return value
}

function requireText(value, field, recordId) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${recordId} is missing ${field}.`)
  }
  return value.trim()
}

function uniqueIds(records, field, label) {
  const ids = new Set()
  for (const record of records) {
    const id = requireText(record[field], field, label)
    if (ids.has(id)) throw new Error(`Duplicate ${label} id: ${id}.`)
    ids.add(id)
  }
  return ids
}

function validateDataset(restaurants, dishes, intents) {
  if (restaurants.length !== 120) throw new Error(`Expected 120 restaurants; found ${restaurants.length}.`)
  if (dishes.length !== 3000) throw new Error(`Expected 3000 dishes; found ${dishes.length}.`)
  if (intents.length !== 40) throw new Error(`Expected 40 sample intents; found ${intents.length}.`)

  const restaurantIds = uniqueIds(restaurants, 'id', 'restaurant')
  uniqueIds(dishes, 'id', 'dish')

  for (const restaurant of restaurants) {
    requireText(restaurant.name, 'name', restaurant.id)
    requireText(restaurant.city, 'city', restaurant.id)
    requireText(restaurant.cuisine, 'cuisine', restaurant.id)
    if (typeof restaurant.is_open !== 'boolean') throw new Error(`${restaurant.id} has an invalid is_open value.`)
    if (!Number.isFinite(restaurant.lat) || !Number.isFinite(restaurant.lng)) {
      throw new Error(`${restaurant.id} has invalid coordinates.`)
    }
  }

  for (const dish of dishes) {
    requireText(dish.name, 'name', dish.id)
    if (!restaurantIds.has(dish.restaurant_id)) throw new Error(`${dish.id} refers to unknown restaurant ${dish.restaurant_id}.`)
    if (!['veg', 'egg', 'nonveg'].includes(dish.veg_type)) throw new Error(`${dish.id} has unknown veg_type ${dish.veg_type}.`)
    if (!Number.isInteger(dish.spice_level) || dish.spice_level < 0 || dish.spice_level > 5) {
      throw new Error(`${dish.id} has invalid spice_level.`)
    }
    if (!Number.isFinite(dish.price) || dish.price < 0) throw new Error(`${dish.id} has invalid price.`)
    if (!Number.isSafeInteger(Math.round(dish.price * 100))) throw new Error(`${dish.id} price is outside the safe paise range.`)
    if (!Array.isArray(dish.allergens)) throw new Error(`${dish.id} allergens must be a JSON array.`)
  }

  return restaurantIds
}

const [restaurantRows, dishRows, intentRows] = await Promise.all([
  readArray('restaurants.json'),
  readArray('dishes.json'),
  readArray('intents.json'),
])
const restaurantIds = validateDataset(restaurantRows, dishRows, intentRows)

await connectDatabase()
try {
  const restaurantOperations = restaurantRows.map(row => ({
    updateOne: {
      filter: { datasetId: row.id },
      update: {
        $set: {
          datasetId: row.id,
          name: row.name,
          city: row.city,
          cuisine: row.cuisine,
          cuisines: [row.cuisine],
          description: row.description || '',
          location: { latitude: row.lat, longitude: row.lng },
          rating: row.rating,
          isOpen: row.is_open,
          availability: row.open_hours,
          openHours: row.open_hours,
          priceBand: row.price_band,
          sourceData: row,
        },
      },
      upsert: true,
    },
  }))
  await Restaurant.bulkWrite(restaurantOperations, { ordered: true })

  const storedRestaurants = await Restaurant.find({ datasetId: { $in: [...restaurantIds] } })
    .select('_id datasetId')
    .lean()
  const restaurantObjectIds = new Map(storedRestaurants.map(restaurant => [restaurant.datasetId, restaurant._id]))
  if (restaurantObjectIds.size !== restaurantRows.length) {
    throw new Error(`Loaded ${restaurantObjectIds.size} restaurants; expected ${restaurantRows.length}.`)
  }

  const categoryMap = { veg: 'veg', egg: 'eggetarian', nonveg: 'nonveg' }
  const dishOperations = dishRows.map(row => ({
    updateOne: {
      filter: { datasetId: row.id },
      update: {
        $set: {
          datasetId: row.id,
          restaurant: restaurantObjectIds.get(row.restaurant_id),
          name: row.name,
          dietCategory: categoryMap[row.veg_type],
          jainFriendly: Boolean(row.jain_friendly),
          spiceLevel: row.spice_level,
          allergens: row.allergens.map(allergen => String(allergen).trim().toLowerCase()),
          pricePaise: Math.round(row.price * 100),
          preparationTimeMinutes: row.prep_minutes,
          rating: row.rating,
          sourceData: row,
        },
      },
      upsert: true,
    },
  }))
  await Dish.bulkWrite(dishOperations, { ordered: true })

  console.log(`Seeded ${restaurantRows.length} restaurants and ${dishRows.length} dishes from ${datasetDirectory}.`)
  console.log(`${intentRows.length} sample intents are available in data/twiggy_genie_v1/intents.json for the evaluation phase.`)
} finally {
  await disconnectDatabase()
}
