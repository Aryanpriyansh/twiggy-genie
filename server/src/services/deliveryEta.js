function validPoint(point) {
  return point
    && Number.isFinite(point.latitude)
    && Number.isFinite(point.longitude)
    && point.latitude >= -90 && point.latitude <= 90
    && point.longitude >= -180 && point.longitude <= 180
}

function distanceKm(a, b) {
  const rad = value => value * Math.PI / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function getDeliveryEstimate({ origin, originType, restaurantLocation, preparationTimeMinutes }) {
  const hasPrepTime = Number.isFinite(preparationTimeMinutes) && preparationTimeMinutes >= 0
  if (!validPoint(origin) || !validPoint(restaurantLocation) || !hasPrepTime) {
    return {
      distanceKm: null,
      preparationTimeMinutes: hasPrepTime ? preparationTimeMinutes : null,
      travelTimeMinutes: null,
      deliveryEtaMinutes: null,
      etaBasis: null,
    }
  }

  const distance = distanceKm(origin, restaurantLocation)
  const travelTimeMinutes = Math.ceil((distance / 30) * 60)
  return {
    distanceKm: Math.round(distance * 10) / 10,
    preparationTimeMinutes,
    travelTimeMinutes,
    deliveryEtaMinutes: preparationTimeMinutes + travelTimeMinutes,
    etaBasis: originType,
  }
}
