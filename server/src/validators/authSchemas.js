import { z } from 'zod'

const dietValues = ['veg', 'jain', 'eggetarian', 'nonveg']
const stringList = z.array(z.string().trim().min(1).max(80)).max(50)
const budgetInRupees = z.number()
  .finite()
  .min(0)
  .max(1_000_000)
  .refine(amount => Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-7, {
    message: 'Budget can have at most two decimal places.',
  })

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  password: z.string().min(10).max(72),
  diet: z.enum(dietValues).default('veg'),
  allergens: stringList.default([]),
  city: z.string().trim().min(1).max(100).optional(),
  address: z.string().trim().max(300).optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  budget: budgetInRupees.optional(),
}).strict()

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(72),
}).strict()

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  address: z.string().trim().max(300).optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  diet: z.enum(dietValues).optional(),
  allergens: stringList.optional(),
  budget: budgetInRupees.optional(),
}).strict().refine(value => Object.keys(value).length > 0, { message: 'At least one profile field is required.' })

export const evalTokenSchema = z.object({
  diet: z.enum(dietValues),
  allergens: stringList,
  city: z.string().trim().min(1).max(100),
  budget: budgetInRupees,
  address: z.string().trim().max(300).optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
}).strict()
