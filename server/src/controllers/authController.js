import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { createAccessToken } from '../config/jwt.js'
import User from '../models/User.js'
import { evalTokenSchema, loginSchema, profileUpdateSchema, registerSchema } from '../validators/authSchemas.js'

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    diet: user.diet,
    allergens: user.allergens,
    city: user.city,
    address: user.address || '',
    latitude: user.latitude ?? null,
    longitude: user.longitude ?? null,
    budget: user.budgetPaise == null ? null : user.budgetPaise / 100,
  }
}

function parseRequest(schema, body) {
  const result = schema.safeParse(body)
  if (!result.success) {
    return { error: result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) }
  }
  return { data: result.data }
}

export async function register(request, response, next) {
  const parsed = parseRequest(registerSchema, request.body)
  if (parsed.error) return response.status(400).json({ error: 'Invalid registration details.', details: parsed.error })

  try {
    const data = parsed.data
    const passwordHash = await bcrypt.hash(data.password, 12)
    const user = await User.create({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      diet: data.diet,
      allergens: normalizeAllergens(data.allergens),
      city: data.city,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      budgetPaise: data.budget == null ? undefined : Math.round(data.budget * 100),
    })

    return response.status(201).json({ token: createAccessToken(user._id), user: publicUser(user) })
  } catch (error) {
    if (error?.code === 11000 && error?.keyPattern?.email) {
      return response.status(409).json({ error: 'An account with this email already exists.' })
    }
    return next(error)
  }
}

export async function login(request, response, next) {
  const parsed = parseRequest(loginSchema, request.body)
  if (parsed.error) return response.status(400).json({ error: 'Invalid login details.', details: parsed.error })

  try {
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select('+passwordHash')
    const passwordMatches = user && await bcrypt.compare(parsed.data.password, user.passwordHash)
    if (!passwordMatches) return response.status(401).json({ error: 'Email or password is incorrect.' })

    return response.json({ token: createAccessToken(user._id), user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}

export async function getCurrentUser(request, response, next) {
  try {
    if (!mongoose.isValidObjectId(request.auth.userId)) {
      return response.status(401).json({ error: 'The bearer token is invalid or expired.' })
    }
    const user = await User.findById(request.auth.userId)
    if (!user) return response.status(401).json({ error: 'The bearer token is invalid or expired.' })
    return response.json({ user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}

export async function createEvaluationToken(request, response, next) {
  const parsed = parseRequest(evalTokenSchema, request.body)
  if (parsed.error) return response.status(400).json({ error: 'Invalid evaluation user details.', details: parsed.error })

  try {
    const data = parsed.data
    const user = await User.create({
      diet: data.diet,
      allergens: normalizeAllergens(data.allergens),
      city: data.city,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      budgetPaise: Math.round(data.budget * 100),
    })
    return response.status(201).json({ token: createAccessToken(user._id) })
  } catch (error) {
    return next(error)
  }
}

export async function updateCurrentUser(request, response, next) {
  const parsed = parseRequest(profileUpdateSchema, request.body)
  if (parsed.error) return response.status(400).json({ error: 'Invalid profile update.', details: parsed.error })
  try {
    const data = parsed.data
    const update = { ...data }
    if (data.allergens) update.allergens = normalizeAllergens(data.allergens)
    if (data.budget != null) update.budgetPaise = Math.round(data.budget * 100)
    delete update.budget
    const user = await User.findByIdAndUpdate(request.auth.userId, { $set: update }, { new: true, runValidators: true })
    if (!user) return response.status(404).json({ error: 'User profile not found.' })
    return response.json({ user: publicUser(user) })
  } catch (error) { return next(error) }
}

function normalizeAllergens(allergens) {
  return [...new Set(allergens.map(allergen => allergen.trim().toLowerCase()))]
}
