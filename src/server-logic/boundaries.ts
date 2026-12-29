import type { Location, MapId, RegionBounds } from "../shared/types";
import { countryFeatures, findCountryFeature, type CountryFeature } from "./countryGeometry";
import { getLocations, getPoolBounds } from "./locations";
import { haversineKm } from "../shared/scoring";

type Ring = number[][];
type Polygon = Ring[];

/** Rough continental bounding boxes (unioned with each continent's own pool extent). */
export const CONTINENT_BOUNDS: Record<string, RegionBounds> = {
  africa: { north: 38, south: -36, west: -26, east: 64 },
  asia: { north: 82, south: -12, west: 25, east: 180 },
  europe: { north: 81, south: 27, west: -32, east: 60 },
  northamerica: { north: 85, south: 5, west: -172, east: -50 },
  southamerica: { north: 14, south: -57, west: -92, east: -32 },
  oceania: { north: 22, south: -52, west: 110, east: -150 },
};

function polygons(feature: CountryFeature): Polygon[] {
  const geometry = feature.geometry;
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates as Polygon];
  if (geometry.type === "MultiPolygon") return geometry.coordinates as Polygon[];
  return [];
}

/**
 * Minimal longitude interval [west, east] covering every point in `lngs`.
 * When the set crosses the 180° antimeridian (e.g. RU, US, NZ, Oceania),
 * `west > east`, which Google Maps `LatLngBoundsLiteral` natively interprets
 * as an antimeridian-wrapping box instead of spanning the whole 360° globe.
 */
function minimalLongitudeSpan(lngs: number[]): { west: number; east: number } {
  if (lngs.length === 0) return { west: -180, east: 180 };
  const sorted = [...lngs].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (last - first <= 180) {
    return { west: first, east: last };
  }

  let bestGap = first + 360 - last;
  let west = first;
  let east = last;

  for (let i = 0; i < sorted.length - 1; i++) {
    const gap = sorted[i + 1] - sorted[i];
    if (gap > bestGap) {
      bestGap = gap;
      west = sorted[i + 1];
      east = sorted[i];
    }
  }
  return { west, east };
}

function lngInBounds(lng: number, bounds: RegionBounds): boolean {
  if (bounds.west <= bounds.east) {
    return lng >= bounds.west && lng <= bounds.east;
  }
  // Antimeridian-crossing box (e.g. west = 166, east = -170).
  return lng >= bounds.west || lng <= bounds.east;
}

function pointInBounds(lat: number, lng: number, bounds: RegionBounds): boolean {
  return lat >= bounds.south && lat <= bounds.north && lngInBounds(lng, bounds);
}

function boundsForPolygons(polygonsToMeasure: Polygon[], extraLocations?: Location[]): RegionBounds | null {
  let north = -90;
  let south = 90;
  const lngs: number[] = [];
  let count = 0;

  for (let p = 0; p < polygonsToMeasure.length; p++) {
    const rings = polygonsToMeasure[p];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      for (let i = 0; i < ring.length; i++) {
        const lng = ring[i][0];
        const lat = ring[i][1];
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (lat > north) north = lat;
        if (lat < south) south = lat;
        lngs.push(lng);
        count++;
      }
    }
  }

  if (extraLocations) {
    for (let i = 0; i < extraLocations.length; i++) {
      const loc = extraLocations[i];
      if (loc.lat > north) north = loc.lat;
      if (loc.lat < south) south = loc.lat;
      lngs.push(loc.lng);
      count++;
    }
  }

  if (count === 0) return null;
  const { west, east } = minimalLongitudeSpan(lngs);
  return { north, south, east, west };
}

function insideRing(lat: number, lng: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersects = yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

interface RawBbox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const featureBboxCache = new WeakMap<CountryFeature, RawBbox | null>();

function featureBbox(feature: CountryFeature): RawBbox | null {
  if (featureBboxCache.has(feature)) return featureBboxCache.get(feature) ?? null;
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  let any = false;
  const polys = polygons(feature);
  for (let p = 0; p < polys.length; p++) {
    const outer = polys[p][0];
    if (!outer) continue;
    for (let i = 0; i < outer.length; i++) {
      const lng = outer[i][0];
      const lat = outer[i][1];
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      any = true;
    }
  }
  const box = any ? { minLat, maxLat, minLng, maxLng } : null;
  featureBboxCache.set(feature, box);
  return box;
}

function insideFeature(feature: CountryFeature, lat: number, lng: number): boolean {
  const box = featureBbox(feature);
  if (!box || lat < box.minLat || lat > box.maxLat || lng < box.minLng || lng > box.maxLng) {
    return false;
  }
  return polygons(feature).some(([outerRing, ...holes]) =>
    insideRing(lat, lng, outerRing) &&
    !holes.some((hole) => insideRing(lat, lng, hole)),
  );
}

const regionBoundsCache = new Map<MapId, RegionBounds | null>();

export function getRegionBounds(mapId: MapId): RegionBounds | null {
  if (mapId === "global") return null;
  if (regionBoundsCache.has(mapId)) return regionBoundsCache.get(mapId) ?? null;

  const [kind, code] = mapId.split(":");
  let bounds: RegionBounds | null = null;

  if (kind === "continent") {
    const base = CONTINENT_BOUNDS[code];
    const poolBounds = getPoolBounds(mapId);
    if (base && poolBounds) {
      const pool = getLocations(mapId);
      const lngs = [base.west, base.east, ...pool.map((l) => l.lng)];
      const span = minimalLongitudeSpan(lngs);
      bounds = {
        north: Math.max(base.north, poolBounds.north),
        south: Math.min(base.south, poolBounds.south),
        west: span.west,
        east: span.east,
      };
    } else {
      bounds = base ?? poolBounds ?? null;
    }
  } else {
    const feature = findCountryFeature(code);
    const poolBounds = getPoolBounds(mapId);
    if (feature) {
      const allPolys = polygons(feature);
      let relevantPolys = allPolys;
      // MultiPolygons with distant overseas territories (e.g. France including
      // French Guiana & Réunion) would otherwise stretch the map viewport across
      // oceans even when the country's location pool is purely metropolitan.
      if (poolBounds && allPolys.length > 1) {
        const margin = 3;
        const expandedPool: RegionBounds = {
          north: Math.min(90, poolBounds.north + margin),
          south: Math.max(-90, poolBounds.south - margin),
          west: poolBounds.west,
          east: poolBounds.east,
        };
        const filtered = allPolys.filter((poly) => {
          const outer = poly[0];
          if (!outer) return false;
          return outer.some(([lng, lat]) => {
            if (lat < expandedPool.south || lat > expandedPool.north) return false;
            if (expandedPool.west <= expandedPool.east) {
              return lng >= expandedPool.west - margin && lng <= expandedPool.east + margin;
            }
            return lng >= expandedPool.west - margin || lng <= expandedPool.east + margin;
          });
        });
        if (filtered.length > 0) relevantPolys = filtered;
      }
      bounds = boundsForPolygons(relevantPolys, poolBounds ? getLocations(mapId) : undefined);
    } else {
      // No polygon for this code (Réunion, for example). Fall back to the extent of
      // the map's own location pool so the map still has a usable viewport.
      bounds = poolBounds;
    }
  }

  regionBoundsCache.set(mapId, bounds);
  return bounds;
}

/** True when (lat, lng) lies within `maxKm` of any road in `mapId`'s verified pool. */
function nearOwnPoolLocation(mapId: MapId, lat: number, lng: number, maxKm: number): boolean {
  if (getPoolBounds(mapId) === null) return false;
  const pool = getLocations(mapId);
  const cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const maxDLat = maxKm / 111;
  const maxDLng = Math.min(180, maxKm / (111 * cosLat));
  const point = { lat, lng };
  for (let i = 0; i < pool.length; i++) {
    const loc = pool[i];
    if (Math.abs(loc.lat - lat) > maxDLat) continue;
    const rawDLng = Math.abs(loc.lng - lng);
    const dLng = rawDLng > 180 ? 360 - rawDLng : rawDLng;
    if (dLng > maxDLng) continue;
    if (haversineKm(point, loc) <= maxKm) return true;
  }
  return false;
}

function insideAnyOtherCountry(target: CountryFeature, lat: number, lng: number): boolean {
  const all = countryFeatures();
  for (let i = 0; i < all.length; i++) {
    const candidate = all[i];
    if (candidate === target) continue;
    if (insideFeature(candidate, lat, lng)) return true;
  }
  return false;
}

export function isInsideRegion(mapId: MapId, lat: number, lng: number): boolean {
  if (mapId === "global") return true;
  const [kind, code] = mapId.split(":");
  if (kind === "continent") {
    const bounds = getRegionBounds(mapId) ?? CONTINENT_BOUNDS[code];
    return !!bounds && pointInBounds(lat, lng, bounds);
  }
  const feature = findCountryFeature(code);
  if (!feature) {
    // No polygon in the boundary file. Accept anything inside the map's own pool extent.
    const bounds = getPoolBounds(mapId);
    return !!bounds && pointInBounds(lat, lng, bounds);
  }
  if (insideFeature(feature, lat, lng)) return true;

  // Natural Earth polygons simplify coastlines, bridges, small islands (Sentosa,
  // Faroes, Macau reclaimed land) and mountain passes (Lesotho). Admit spots that
  // sit right on the country's own verified Street View road pool, or coastal /
  // island spots outside every other country's polygon within 20 km of the pool.
  if (nearOwnPoolLocation(mapId, lat, lng, 3)) return true;
  if (!insideAnyOtherCountry(feature, lat, lng) && nearOwnPoolLocation(mapId, lat, lng, 20)) {
    return true;
  }
  return false;
}

/** Return the display name of the country containing a coordinate. */
export function getCountryName(lat: number, lng: number): string | null {
  for (const feature of countryFeatures()) {
    if (insideFeature(feature, lat, lng)) {
      return feature.properties?.name ?? null;
    }
  }
  return null;
}

/** Return the country feature containing a coordinate, if any. */
export function findContainingCountry(lat: number, lng: number): CountryFeature | null {
  for (const feature of countryFeatures()) {
    if (insideFeature(feature, lat, lng)) {
      return feature;
    }
  }
  return null;
}
