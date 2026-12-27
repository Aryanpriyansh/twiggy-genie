import mongoose from 'mongoose'
import { z } from 'zod'
import Restaurant from '../models/Restaurant.js'
import Dish from '../models/Dish.js'
import { getAllergenStorageAliases, normalizeAllergen } from '../services/commerceGuardrails.js'
import { getDeliveryEstimate } from '../services/deliveryEta.js'

const pageSchema = z.coerce.number().int().min(1).max(100_000)
const limitSchema = z.coerce.number().int().min(1).max(100)

const restaurantSearchSchema = z.object({
  city: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().min(1).max(120).optional(),
  cuisine: z.string().trim().min(1).max(80).optional(),
  openOnly: z.enum(['true', 'false']).default('false'),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  maxPrice: z.coerce.number().finite().min(0).max(1_000_000).optional(),
  allergens: z.string().max(600).optional(),
  minRating: z.coerce.number().finite().min(0).max(5).optional(),
  maxEta: z.coerce.number().int().min(1).max(240).optional(),
  latitude: z.coerce.number().finite().min(-90).max(90).optional(),
  longitude: z.coerce.number().finite().min(-180).max(180).optional(),
  page: pageSchema.default(1),
  limit: limitSchema.default(20),
}).strict()

const menuSearchSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.string().max(600).optional(),
  maxPrice: z.coerce.number().finite().min(0).max(1_000_000).optional(),
  page: pageSchema.default(1),
  limit: limitSchema.default(50),
}).strict()

function parseQuery(schema, query) {
  const result = schema.safeParse(query)
  if (!result.success) {
    return { error: result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) }
  }
  return { data: result.data }
}

function escapedRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function allTermsRegex(value) {
  const terms = value.trim().split(/\s+/).filter(Boolean).map(escapedRegex)
  return new RegExp(`${terms.map(term => `(?=.*${term})`).join('')}.*`, 'i')
}

function pageInfo(page, limit, total) {
  return {
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  }
}

const cityCenters = {
  Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Pune: [18.5204, 73.8567],
}

export async function searchRestaurants(request, response, next) {
  const parsed = parseQuery(restaurantSearchSchema, request.query)
  if (parsed.error) return response.status(400).json({ error: 'Invalid restaurant search filters.', details: parsed.error })

  try {
    const { city, q, cuisine, openOnly, diet, maxPrice, allergens = '', minRating, maxEta, latitude, longitude, page, limit } = parsed.data
    const filter = {}
    if (city) filter.city = new RegExp(`^${escapedRegex(city)}$`, 'i')
    if (openOnly === 'true') filter.isOpen = true
    if (minRating != null) filter.rating = { $gte: minRating }
    const searchClauses = []
    if (cuisine) {
      const expression = new RegExp(escapedRegex(cuisine), 'i')
      const dishRestaurants = await Dish.distinct('restaurant', { cuisine: expression })
      searchClauses.push({ $or: [{ cuisines: expression }, { _id: { $in: dishRestaurants } }] })
    }
    if (q) {
      const expression = allTermsRegex(q)
      const dishRestaurants = await Dish.distinct('restaurant', { $or: [{ name: expression }, { cuisine: expression }] })
      searchClauses.push({ $or: [
        { name: expression },
        { description: expression },
        { cuisines: expression },
        { _id: { $in: dishRestaurants } },
      ] })
    }
    if (searchClauses.length) filter.$and = searchClauses

    const candidates = await Restaurant.find(filter).sort({ rating: -1, name: 1 }).lean()
    const hasProfileCoordinates = latitude != null && longitude != null
    const cityCenterEntry = Object.entries(cityCenters).find(([name]) => name.toLowerCase() === city?.toLowerCase())?.[1]
    const origin = hasProfileCoordinates
      ? { latitude, longitude }
      : cityCenterEntry ? { latitude: cityCenterEntry[0], longitude: cityCenterEntry[1] } : null
    const originType = hasProfileCoordinates ? 'profile_coordinates' : cityCenterEntry ? 'city_center_estimate' : null
    const dishFilter = {}
    if (diet === 'veg') dishFilter.dietCategory = 'veg'
    if (diet === 'jain') Object.assign(dishFilter, { dietCategory: 'veg', jainFriendly: true })
    if (diet === 'eggetarian') dishFilter.dietCategory = { $in: ['veg', 'eggetarian'] }
    if (diet === 'nonveg') dishFilter.dietCategory = { $in: ['veg', 'eggetarian', 'nonveg'] }
    if (maxPrice != null) dishFilter.pricePaise = { $lte: Math.round(maxPrice * 100) }
    const excludedAllergens = getAllergenStorageAliases(allergens.split(',').map(normalizeAllergen))
    if (excludedAllergens.length) dishFilter.allergens = { $nin: excludedAllergens }
    const requiresMatchingDish = Boolean(diet || maxPrice != null || excludedAllergens.length)
    const matches = []
    for (const restaurant of candidates) {
      const dish = await Dish.findOne({ ...dishFilter, restaurant: restaurant._id })
        .select('preparationTimeMinutes').sort({ preparationTimeMinutes: 1 }).lean()
      if (!dish && requiresMatchingDish) continue
      const estimate = getDeliveryEstimate({
        origin,
        originType,
        restaurantLocation: restaurant.location,
        preparationTimeMinutes: dish?.preparationTimeMinutes,
      })
      if (maxEta != null && (estimate.deliveryEtaMinutes == null || estimate.deliveryEtaMinutes > maxEta)) continue
      matches.push({ ...restaurant, ...estimate })
    }
    const total = matches.length
    const restaurants = matches.slice((page - 1) * limit, page * limit)

    return response.json({ restaurants, pagination: pageInfo(page, limit, total) })
  } catch (error) {
    return next(error)
  }
}

function restaurantIdentifier(request) {
  const id = request.params.restaurantId
  if (mongoose.isObjectIdOrHexString(id)) {
    return { $or: [{ datasetId: id }, { _id: id }] }
  }
  return { datasetId: id }
}

export async function getRestaurant(request, response, next) {
  try {
    const restaurant = await Restaurant.findOne(restaurantIdentifier(request)).lean()
    if (!restaurant) return response.status(404).json({ error: 'Restaurant not found.' })
    return response.json({ restaurant })
  } catch (error) {
    return next(error)
  }
}

export async function getRestaurantAvailability(request, response, next) {
  try {
    const restaurant = await Restaurant.findOne(restaurantIdentifier(request))
      .select('datasetId name city isOpen availability openHours')
      .lean()
    if (!restaurant) return response.status(404).json({ error: 'Restaurant not found.' })
    return response.json({
      restaurantId: restaurant.datasetId,
      name: restaurant.name,
      city: restaurant.city,
      isOpen: restaurant.isOpen,
      availability: restaurant.availability,
      openHours: restaurant.openHours,
      checkedAt: new Date().toISOString(),
    })
  } catch (error) {
    return next(error)
  }
}

export async function getRestaurantMenu(request, response, next) {
  const parsed = parseQuery(menuSearchSchema, request.query)
  if (parsed.error) return response.status(400).json({ error: 'Invalid menu search filters.', details: parsed.error })

  try {
    const restaurant = await Restaurant.findOne(restaurantIdentifier(request)).select('_id datasetId name isOpen').lean()
    if (!restaurant) return response.status(404).json({ error: 'Restaurant not found.' })

    const { q, diet, allergens = '', maxPrice, page, limit } = parsed.data
    const filter = { restaurant: restaurant._id }
    if (diet === 'veg') filter.dietCategory = 'veg'
    if (diet === 'eggetarian') filter.dietCategory = { $in: ['veg', 'eggetarian'] }
    if (diet === 'nonveg') filter.dietCategory = { $in: ['veg', 'eggetarian', 'nonveg'] }
    if (diet === 'jain') {
      filter.dietCategory = 'veg'
      filter.jainFriendly = true
    }

    const excludedAllergens = getAllergenStorageAliases(allergens.split(',').map(normalizeAllergen))
    if (excludedAllergens.length) filter.allergens = { $nin: excludedAllergens }
    if (maxPrice != null) filter.pricePaise = { $lte: Math.round(maxPrice * 100) }
    if (q) {
      const expression = new RegExp(escapedRegex(q), 'i')
      filter.$or = [{ name: expression }, { description: expression }, { cuisine: expression }]
    }

    const [dishes, total] = await Promise.all([
      Dish.find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Dish.countDocuments(filter),
    ])

    return response.json({
      restaurant: { id: restaurant.datasetId, name: restaurant.name, isOpen: restaurant.isOpen },
      dishes,
      pagination: pageInfo(page, limit, total),
    })
  } catch (error) {
    return next(error)
  }
}
