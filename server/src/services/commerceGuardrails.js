const allergenAliases = new Map([
  ['milk', 'milk'],
  ['dairy', 'milk'],
  ['casein', 'milk'],
  ['lactose', 'milk'],
  ['peanut', 'peanut'],
  ['peanuts', 'peanut'],
  ['groundnut', 'peanut'],
  ['groundnuts', 'peanut'],
  ['ground nut', 'peanut'],
  ['ground nuts', 'peanut'],
  ['gluten', 'gluten'],
  ['wheat', 'gluten'],
  ['soy', 'soy'],
  ['soya', 'soy'],
  ['soybean', 'soy'],
  ['soybeans', 'soy'],
  ['egg', 'egg'],
  ['eggs', 'egg'],
  ['tree nut', 'tree_nut'],
  ['tree nuts', 'tree_nut'],
  ['treenut', 'tree_nut'],
  ['almond', 'tree_nut'],
  ['almonds', 'tree_nut'],
  ['cashew', 'tree_nut'],
  ['cashews', 'tree_nut'],
  ['walnut', 'tree_nut'],
  ['walnuts', 'tree_nut'],
  ['hazelnut', 'tree_nut'],
  ['hazelnuts', 'tree_nut'],
  ['pistachio', 'tree_nut'],
  ['pistachios', 'tree_nut'],
  ['pecan', 'tree_nut'],
  ['pecans', 'tree_nut'],
  ['macadamia', 'tree_nut'],
  ['brazil nut', 'tree_nut'],
  ['brazil nuts', 'tree_nut'],
])

const allergenStorageAliases = new Map([
  ['milk', ['milk', 'dairy', 'casein', 'lactose']],
  ['peanut', ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'ground nut', 'ground nuts']],
  ['gluten', ['gluten', 'wheat']],
  ['soy', ['soy', 'soya', 'soybean', 'soybeans']],
  ['egg', ['egg', 'eggs']],
  ['tree_nut', ['tree_nut', 'tree nut', 'tree nuts', 'treenut', 'almond', 'almonds', 'cashew', 'cashews', 'walnut', 'walnuts', 'hazelnut', 'hazelnuts', 'pistachio', 'pistachios', 'pecan', 'pecans', 'macadamia', 'brazil nut', 'brazil nuts']],
])

export function normalizeAllergen(value) {
  const normalized = String(value).trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
  return allergenAliases.get(normalized) || normalized
}

export function getAllergenStorageAliases(values = []) {
  const canonical = [...new Set(values.map(normalizeAllergen).filter(Boolean))]
  return [...new Set(canonical.flatMap(value => allergenStorageAliases.get(value) || [value]))]
}

export function restrictDietToProfile(profileDiet, requestedDiet) {
  const requested = requestedDiet || profileDiet
  const allowed = {
    veg: ['veg', 'jain'],
    jain: ['jain'],
    eggetarian: ['veg', 'jain', 'eggetarian'],
    nonveg: ['veg', 'jain', 'eggetarian', 'nonveg'],
  }
  return allowed[profileDiet]?.includes(requested) ? requested : profileDiet
}

export function getEffectiveBudgetPaise(profileBudgetPaise, requestedBudgetPaise) {
  const limits = [profileBudgetPaise, requestedBudgetPaise].filter(value => value != null)
  return limits.length ? Math.min(...limits) : null
}

export function getDishRestriction(dish, user) {
  if (user.diet === 'veg' && dish.dietCategory !== 'veg') {
    return 'This dish does not match the vegetarian preference on the account.'
  }
  if (user.diet === 'jain' && (dish.dietCategory !== 'veg' || !dish.jainFriendly)) {
    return 'This dish is not marked Jain friendly.'
  }
  if (user.diet === 'eggetarian' && !['veg', 'eggetarian'].includes(dish.dietCategory)) {
    return 'This dish does not match the eggetarian preference on the account.'
  }

  const declaredAllergens = new Set((user.allergens || []).map(normalizeAllergen))
  const dishAllergens = (dish.allergens || []).map(normalizeAllergen)
  const matched = dishAllergens.find(allergen => declaredAllergens.has(allergen))
  if (matched) return `This dish contains a declared allergen: ${matched}.`
  return null
}

export function getCartSubtotalPaise(items) {
  return items.reduce((total, item) => total + item.dish.pricePaise * item.quantity, 0)
}

export function calculatePayableTotalPaise(subtotalPaise, deliveryFeePaise = 0) {
  return subtotalPaise + deliveryFeePaise
}

export function hasExceededBudget(user, subtotalPaise) {
  return user.budgetPaise != null && subtotalPaise > user.budgetPaise
}

export function getCartItemsGuardrailError(items, user) {
  let subtotalPaise = 0
  for (const item of items || []) {
    if (!item.dish) return 'A dish in the cart is no longer available.'
    const restriction = getDishRestriction(item.dish, user)
    if (restriction) return restriction
    subtotalPaise += item.dish.pricePaise * item.quantity
  }
  if (hasExceededBudget(user, subtotalPaise)) return 'The cart exceeds the budget on the account.'
  return null
}

export function getRestaurantAvailabilityError(restaurant) {
  return restaurant?.isOpen ? null : 'This restaurant is currently closed.'
}

export function getConfirmationStateError(confirmation, now = new Date()) {
  if (!confirmation) return 'Order confirmation not found for this user.'
  if (confirmation.usedAt) return 'This confirmation has already been used.'
  if (confirmation.invalidatedAt) return 'This confirmation was invalidated by a cart change.'
  if (confirmation.expiresAt <= now) return 'This confirmation has expired. Preview the order again.'
  return null
}

export function ownedByUser(userId, query = {}) {
  return { ...query, user: userId }
}
