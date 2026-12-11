// Geometria pura do mapa (sem Deno): usada pela função `places` e pelos testes unitários.

export type Rect = { low: { latitude: number; longitude: number }; high: { latitude: number; longitude: number } };

// Retângulo que envolve o círculo (locationRestriction do Text Search só aceita retângulo).
export function boundingRect(lat: number, lng: number, radiusM: number): Rect {
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
  return { low: { latitude: lat - dLat, longitude: lng - dLng }, high: { latitude: lat + dLat, longitude: lng + dLng } };
}
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000, toRad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}
