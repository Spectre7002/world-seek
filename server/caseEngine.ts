import type {
  CaseHintData,
  CaseMode,
  CaseTierKey,
} from "../src/shared/types";
import { CASE_PITY_MAX, CASE_TIER_KEYS } from "../src/shared/types";
import { SPELLS } from "../src/shared/spells";
import { findContainingCountry } from "../src/server-logic/boundaries";

export const RARITY_TIERS = {
  MIL_SPEC: { key: "MIL_SPEC", name: { ru: "Синее (Mil-Spec)", en: "Mil-Spec (Blue)" }, color: "#4b69ff", weights: { standard: 79.92, better_odds: 25.0 } },
  RESTRICTED: { key: "RESTRICTED", name: { ru: "Фиолетовое (Restricted)", en: "Restricted (Purple)" }, color: "#8847ff", weights: { standard: 15.98, better_odds: 40.0 } },
  CLASSIFIED: { key: "CLASSIFIED", name: { ru: "Розовое (Classified)", en: "Classified (Pink)" }, color: "#d32ce6", weights: { standard: 3.20, better_odds: 20.0 } },
  COVERT: { key: "COVERT", name: { ru: "Красное (Covert)", en: "Covert (Red)" }, color: "#eb4b4b", weights: { standard: 0.64, better_odds: 10.0 } },
  SPECIAL: { key: "SPECIAL", name: { ru: "Золото (Special)", en: "Special / Gold" }, color: "#ffd700", weights: { standard: 0.26, better_odds: 5.0 } }
} as const;

// Re-exported so callers that already import the engine do not need a second
// import; the value itself lives in shared types because the projection needs
// it too and must not depend on the server layer.
export { CASE_PITY_MAX };

const CONTINENT_LABELS = {
  NA: { ru: "Северная Америка", en: "North America" },
  SA: { ru: "Южная Америка", en: "South America" },
  EU: { ru: "Европа", en: "Europe" },
  AS: { ru: "Азия", en: "Asia" },
  AF: { ru: "Африка", en: "Africa" },
  OC: { ru: "Океания / Австралия", en: "Oceania / Australia" },
  AN: { ru: "Антарктида", en: "Antarctica" },
} as const;

type ContinentCode = keyof typeof CONTINENT_LABELS;

const ISO2_CONTINENT: Record<string, ContinentCode> = {
  // Europe
  AD: "EU", AL: "EU", AT: "EU", AX: "EU", BA: "EU", BE: "EU", BG: "EU", BY: "EU",
  CH: "EU", CY: "EU", CZ: "EU", DE: "EU", DK: "EU", EE: "EU", ES: "EU", FI: "EU",
  FO: "EU", FR: "EU", GB: "EU", GG: "EU", GI: "EU", GR: "EU", HR: "EU", HU: "EU",
  IE: "EU", IM: "EU", IS: "EU", IT: "EU", JE: "EU", LI: "EU", LT: "EU", LU: "EU",
  LV: "EU", MC: "EU", MD: "EU", ME: "EU", MK: "EU", MT: "EU", NL: "EU", NO: "EU",
  PL: "EU", PT: "EU", RO: "EU", RS: "EU", RU: "EU", SE: "EU", SI: "EU", SJ: "EU",
  SK: "EU", SM: "EU", UA: "EU", VA: "EU", XK: "EU",
  // Asia
  AE: "AS", AF: "AS", AM: "AS", AZ: "AS", BD: "AS", BH: "AS", BN: "AS", BT: "AS",
  CC: "AS", CN: "AS", CX: "AS", GE: "AS", HK: "AS", ID: "AS", IL: "AS", IN: "AS",
  IO: "AS", IQ: "AS", IR: "AS", JO: "AS", JP: "AS", KG: "AS", KH: "AS", KP: "AS",
  KR: "AS", KW: "AS", KZ: "AS", LA: "AS", LB: "AS", LK: "AS", MM: "AS", MN: "AS",
  MO: "AS", MV: "AS", MY: "AS", NP: "AS", OM: "AS", PH: "AS", PK: "AS", PS: "AS",
  QA: "AS", SA: "AS", SG: "AS", SY: "AS", TH: "AS", TJ: "AS", TL: "AS", TM: "AS",
  TR: "AS", TW: "AS", "CN-TW": "AS", UZ: "AS", VN: "AS", YE: "AS",
  // Africa
  AO: "AF", BF: "AF", BI: "AF", BJ: "AF", BW: "AF", CD: "AF", CF: "AF", CG: "AF",
  CI: "AF", CM: "AF", CV: "AF", DJ: "AF", DZ: "AF", EG: "AF", EH: "AF", ER: "AF",
  ET: "AF", GA: "AF", GH: "AF", GM: "AF", GN: "AF", GQ: "AF", GW: "AF", KE: "AF",
  KM: "AF", LR: "AF", LS: "AF", LY: "AF", MA: "AF", MG: "AF", ML: "AF", MR: "AF",
  MU: "AF", MW: "AF", MZ: "AF", NA: "AF", NE: "AF", NG: "AF", RE: "AF", RW: "AF",
  SC: "AF", SD: "AF", SH: "AF", SL: "AF", SN: "AF", SO: "AF", SS: "AF", ST: "AF",
  SZ: "AF", TD: "AF", TG: "AF", TN: "AF", TZ: "AF", UG: "AF", YT: "AF", ZA: "AF",
  ZM: "AF", ZW: "AF",
  // North & Central America + Caribbean
  AG: "NA", AI: "NA", AW: "NA", BB: "NA", BL: "NA", BM: "NA", BQ: "NA", BS: "NA",
  BZ: "NA", CA: "NA", CR: "NA", CU: "NA", CW: "NA", DM: "NA", DO: "NA", GD: "NA",
  GL: "NA", GP: "NA", GT: "NA", HN: "NA", HT: "NA", JM: "NA", KN: "NA", KY: "NA",
  LC: "NA", MF: "NA", MQ: "NA", MS: "NA", MX: "NA", NI: "NA", PA: "NA", PM: "NA",
  PR: "NA", SV: "NA", SX: "NA", TC: "NA", TT: "NA", US: "NA", VC: "NA", VG: "NA",
  VI: "NA",
  // South America
  AR: "SA", BO: "SA", BR: "SA", CL: "SA", CO: "SA", EC: "SA", FK: "SA", GF: "SA",
  GY: "SA", PE: "SA", PY: "SA", SR: "SA", UY: "SA", VE: "SA",
  // Oceania
  AS: "OC", AU: "OC", CK: "OC", FJ: "OC", FM: "OC", GU: "OC", KI: "OC", MH: "OC",
  MP: "OC", NC: "OC", NF: "OC", NR: "OC", NU: "OC", NZ: "OC", PF: "OC", PG: "OC",
  PN: "OC", PW: "OC", SB: "OC", TK: "OC", TO: "OC", TV: "OC", UM: "OC", VU: "OC",
  WF: "OC", WS: "OC",
  // Antarctica
  AQ: "AN",
};

const NAME_CONTINENT_FALLBACK: Record<string, ContinentCode> = {
  France: "EU",
  Norway: "EU",
  Kosovo: "EU",
  Taiwan: "AS",
  "Northern Cyprus": "EU",
  "Cyprus No Mans Area": "EU",
  "Akrotiri Sovereign Base Area": "EU",
  "Dhekelia Sovereign Base Area": "EU",
  Somaliland: "AF",
  "Bir Tawil": "AF",
  "US Naval Base Guantanamo Bay": "NA",
  "Clipperton Island": "NA",
  "Bajo Nuevo Bank (Petrel Is.)": "NA",
  "Serranilla Bank": "NA",
  "Brazilian Island": "SA",
  "Southern Patagonian Ice Field": "SA",
  "Baykonur Cosmodrome": "AS",
  "Siachen Glacier": "AS",
  "Indian Ocean Territories": "AS",
  "Spratly Islands": "AS",
  "Scarborough Reef": "AS",
  "Coral Sea Islands": "OC",
  "Ashmore and Cartier Islands": "OC",
};

const EARTH_RADIUS_M = 6_371_000;

/**
 * Great-circle destination from (lat, lng) by `distanceMeters` along `bearingRad`.
 * Avoids flat-earth `1 / cos(lat)` blow-ups near the poles and always wraps
 * coordinates into valid `[-90, 90]` latitude and `[-180, 180]` longitude.
 */
function offsetLatLng(
  lat: number,
  lng: number,
  distanceMeters: number,
  bearingRad: number,
): { lat: number; lng: number } {
  const angular = distanceMeters / EARTH_RADIUS_M;
  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;
  const sinLat2 =
    Math.sin(lat1) * Math.cos(angular) +
    Math.cos(lat1) * Math.sin(angular) * Math.cos(bearingRad);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const y = Math.sin(bearingRad) * Math.sin(angular) * Math.cos(lat1);
  const x = Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2);
  const lng2 = lng1 + Math.atan2(y, x);
  const degLat = Math.max(-90, Math.min(90, (lat2 * 180) / Math.PI));
  const degLng = ((((lng2 * 180) / Math.PI) + 540) % 360) - 180;
  return { lat: degLat, lng: degLng };
}

function getHemisphere(lat: number) {
  const ns = lat >= 0 ? { ru: "Северное", en: "Northern" } : { ru: "Южное", en: "Southern" };
  return {
    ru: `${ns.ru} полушарие`,
    en: `${ns.en} Hemisphere`
  };
}

function getContinent(lat: number, lng: number) {
  if (lat < -60) return CONTINENT_LABELS.AN;

  // 1. Authoritative country-polygon lookup whenever countries.geojson is loaded.
  const feature = findContainingCountry(lat, lng);
  if (feature?.properties) {
    const rawCode = (
      feature.properties["ISO3166-1-Alpha-2"] ??
      feature.properties.ISO_A2 ??
      feature.properties.ISO_A2_EH ??
      ""
    ).toUpperCase();
    const name = feature.properties.name ?? "";

    // Overseas territories inside multi-continent sovereign MultiPolygons:
    // classify by actual geographic position rather than European/North American capital.
    if (rawCode === "FR" || name === "France") {
      if (lat < 10 && lng < -45) return CONTINENT_LABELS.SA; // French Guiana
      if (lat >= 10 && lng < -45) return CONTINENT_LABELS.NA; // Caribbean / Saint-Pierre & Miquelon
      if (lat < 0 && lng > 35 && lng < 65) return CONTINENT_LABELS.AF; // Réunion / Mayotte
      if (lng > 130 || lng < -120) return CONTINENT_LABELS.OC; // Pacific territories
    }
    if ((rawCode === "US" || name === "United States of America") && ((lng < -150 && lat < 30) || lng > 140)) {
      return CONTINENT_LABELS.OC; // Hawaii / Guam / CNMI
    }
    if ((rawCode === "NO" || name === "Norway") && lat < -40) {
      return CONTINENT_LABELS.AN; // Bouvet Island
    }
    // Asian Russia east of the Urals (~60°E) is geographically Asia even though ISO RU maps to EU.
    if (rawCode === "RU" && lng >= 60) return CONTINENT_LABELS.AS;
    if (rawCode && rawCode !== "-99" && ISO2_CONTINENT[rawCode]) {
      return CONTINENT_LABELS[ISO2_CONTINENT[rawCode]];
    }
    const byName = name ? NAME_CONTINENT_FALLBACK[name] : undefined;
    if (byName) return CONTINENT_LABELS[byName];
  }

  // 2. Clean geographic fallback for coastal islands / unit tests without GeoJSON.
  if (lat >= 36 && lng >= -32 && lng < 60) return CONTINENT_LABELS.EU;
  if (lat >= 34.5 && lng >= 19 && lng <= 36) return CONTINENT_LABELS.EU; // Crete / Cyprus
  // Middle East & Arabian Peninsula before Africa so IL/JO/LB/SA/AE/OM/YE map to Asia.
  if (lat >= 12 && lat < 42 && lng >= 34.2 && lng <= 60 && !(lat < 30 && lng < 34.9)) {
    // Exclude Horn of Africa south of Gulf of Aden (lat < 12.5, lng < 51.5).
    if (!(lat < 12.6 && lng < 51.5)) return CONTINENT_LABELS.AS;
  }
  if (lat >= -36 && lat < 37.5 && lng >= -26 && lng <= 58) return CONTINENT_LABELS.AF;
  // Maritime SE Asia (Indonesia, Malaysia, Timor) before Oceania.
  if (lat >= -11 && lat < 25 && lng >= 94 && lng < 130) return CONTINENT_LABELS.AS;
  if (lat >= 0 && lng >= 58 && lng <= 180) return CONTINENT_LABELS.AS;
  // Americas: Central America (Panama west of -77.2°, lat >= 7.2°) vs South America.
  if (lat > 13 && lng >= -172 && lng <= -25) return CONTINENT_LABELS.NA;
  if (lat >= 7.2 && lng >= -120 && lng <= -77.2) return CONTINENT_LABELS.NA;
  if (lat <= 13 && lng >= -93 && lng <= -30) return CONTINENT_LABELS.SA;
  if (lat <= 25 && (lng >= 110 || lng <= -130)) return CONTINENT_LABELS.OC;
  return { ru: "Океания / Другой регион", en: "Oceania / Other" };
}

interface CaseItem {
  /** Stable id, used for duplicate protection. Never shown to the player. */
  key: string;
  tier: (typeof RARITY_TIERS)[CaseTierKey];
  itemName: { ru: string; en: string };
  generate: (lat: number, lng: number) => Partial<CaseHintData>;
}

const CLASSIC_CASE_ITEMS: CaseItem[] = [
  // --- СИНИЕ (MIL-SPEC) ---
  {
    key: "continent",
    tier: RARITY_TIERS.MIL_SPEC,
    itemName: { ru: "Континент", en: "Continent" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      const cont = getContinent(lat, lng);
      return { hintTitle: { ru: "Континент", en: "Continent" }, hintValue: cont };
    }
  },
  {
    key: "hemisphere",
    tier: RARITY_TIERS.MIL_SPEC,
    itemName: { ru: "Полушарие", en: "Hemisphere" },
    generate: (lat: number): Partial<CaseHintData> => {
      const hemi = getHemisphere(lat);
      return { hintTitle: { ru: "Полушарие", en: "Hemisphere" }, hintValue: hemi };
    }
  },
  {
    key: "circle-2500",
    tier: RARITY_TIERS.MIL_SPEC,
    itemName: { ru: "Круг 2500 км", en: "2500km Circle" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      const radiusMeters = 2500000;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * (radiusMeters * 0.5);
      const center = offsetLatLng(lat, lng, r, angle);
      return {
        hintTitle: { ru: "Зона поиска 2500 км", en: "Search Zone 2500 km" },
        hintValue: { ru: "Радиус 2500 км", en: "Radius 2500 km" },
        circle: { center, radiusMeters }
      };
    }
  },

  // --- ФИОЛЕТОВЫЕ (RESTRICTED) ---
  {
    key: "band-lat-10",
    tier: RARITY_TIERS.RESTRICTED,
    itemName: { ru: "Зона Широты (10°)", en: "Latitude Zone (10°)" },
    generate: (lat: number): Partial<CaseHintData> => {
      const min = Math.max(-90, Math.min(80, Math.floor(lat / 10) * 10));
      const max = min + 10;
      return {
        hintTitle: { ru: "Полоса широты 10°", en: "10° Latitude Band" },
        hintValue: { ru: `От ${min}° до ${max}° с.ш./ю.ш.`, en: `From ${min}° to ${max}° Lat` },
        band: { min, max, axis: "lat" }
      };
    }
  },
  {
    key: "band-lng-15",
    tier: RARITY_TIERS.RESTRICTED,
    itemName: { ru: "Зона Долготы (15°)", en: "Longitude Zone (15°)" },
    generate: (_: number, lng: number): Partial<CaseHintData> => {
      const normLng = ((((lng + 180) % 360) + 360) % 360) - 180;
      const min = Math.max(-180, Math.min(165, Math.floor(normLng / 15) * 15));
      const max = min + 15;
      return {
        hintTitle: { ru: "Полоса долготы 15°", en: "15° Longitude Band" },
        hintValue: { ru: `От ${min}° до ${max}° в.д./з.д.`, en: `From ${min}° to ${max}° Lng` },
        band: { min, max, axis: "lng" }
      };
    }
  },
  {
    key: "circle-1500",
    tier: RARITY_TIERS.RESTRICTED,
    itemName: { ru: "Круг 1500 км", en: "1500km Circle" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      const radiusMeters = 1500000;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * (radiusMeters * 0.5);
      const center = offsetLatLng(lat, lng, r, angle);
      return {
        hintTitle: { ru: "Зона поиска 1500 км", en: "Search Zone 1500 km" },
        hintValue: { ru: "Радиус 1500 км", en: "Radius 1500 km" },
        circle: { center, radiusMeters }
      };
    }
  },
  {
    key: "spell-omen",
    tier: RARITY_TIERS.RESTRICTED,
    itemName: SPELLS.omen.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "OMEN", en: "OMEN" },
      spell: "omen",
    })
  },
  {
    key: "spell-compass",
    tier: RARITY_TIERS.RESTRICTED,
    itemName: SPELLS.compass.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "COMPASS", en: "COMPASS" },
      spell: "compass",
    })
  },

  // --- РОЗОВЫЕ (CLASSIFIED) ---
  {
    key: "circle-750",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: { ru: "Круг 750 км", en: "750km Circle" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      const radiusMeters = 750000;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * (radiusMeters * 0.5);
      const center = offsetLatLng(lat, lng, r, angle);
      return {
        hintTitle: { ru: "Узкий радиус 750 км", en: "Narrow Radius 750 km" },
        hintValue: { ru: "Радиус 750 км", en: "Radius 750 km" },
        circle: { center, radiusMeters }
      };
    }
  },
  {
    key: "exact-lat",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: { ru: "Точная Широта", en: "Exact Latitude" },
    generate: (lat: number): Partial<CaseHintData> => {
      return {
        hintTitle: { ru: "Точная Широта (Горизонталь)", en: "Exact Latitude (Horizontal)" },
        hintValue: { ru: `Широта: ${lat.toFixed(4)}°`, en: `Latitude: ${lat.toFixed(4)}°` },
        band: { min: Math.max(-90, lat - 0.001), max: Math.min(90, lat + 0.001), axis: "lat" }
      };
    }
  },
  {
    key: "exact-lng",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: { ru: "Точная Долгота", en: "Exact Longitude" },
    generate: (_: number, lng: number): Partial<CaseHintData> => {
      return {
        hintTitle: { ru: "Точная Долгота (Вертикаль)", en: "Exact Longitude (Vertical)" },
        hintValue: { ru: `Долгота: ${lng.toFixed(4)}°`, en: `Longitude: ${lng.toFixed(4)}°` },
        band: { min: Math.max(-180, lng - 0.001), max: Math.min(180, lng + 0.001), axis: "lng" }
      };
    }
  },
  {
    key: "spell-arrow",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: SPELLS.arrow.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "ARROW", en: "ARROW" },
      spell: "arrow",
    })
  },
  {
    key: "spell-scry",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: SPELLS.scry.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "SCRY", en: "SCRY" },
      spell: "scry",
    })
  },
  {
    key: "spell-echo",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: SPELLS.echo.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "ECHO", en: "ECHO" },
      spell: "echo",
    })
  },
  {
    key: "spell-heatmap",
    tier: RARITY_TIERS.CLASSIFIED,
    itemName: SPELLS.heatmap.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "HEATMAP", en: "HEATMAP" },
      spell: "heatmap",
    })
  },

// --- КРАСНЫЕ (COVERT) ---
  {
    key: "circle-250",
    tier: RARITY_TIERS.COVERT,
    itemName: { ru: "Круг 250 км", en: "250km Circle" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      const radiusMeters = 250000;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * (radiusMeters * 0.5);
      const center = offsetLatLng(lat, lng, r, angle);
      return {
        hintTitle: { ru: "Точный радиус 250 км", en: "Precise Radius 250 km" },
        hintValue: { ru: "Радиус 250 км", en: "Radius 250 km" },
        circle: { center, radiusMeters }
      };
    }
  },
  {
    key: "equator-mirror",
    tier: RARITY_TIERS.COVERT,
    itemName: { ru: "Зеркало экватора", en: "Equator Mirror" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      const mirrorLat = -lat;
      return {
        hintTitle: { ru: "Зеркальная точка относительно экватора", en: "Point Mirrored Across the Equator" },
        hintValue: { ru: `Широта: ${mirrorLat.toFixed(2)}°, долгота без изменений: ${lng.toFixed(2)}°`, en: `Latitude: ${mirrorLat.toFixed(2)}°, longitude unchanged: ${lng.toFixed(2)}°` },
        circle: { center: { lat: mirrorLat, lng }, radiusMeters: 100000 },
        exact: { lat: mirrorLat, lng }
      };
    }
  },
  {
    key: "spell-freeze",
    tier: RARITY_TIERS.COVERT,
    itemName: SPELLS.freeze.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "FREEZE", en: "FREEZE" },
      spell: "freeze",
    })
  },

  // --- ЗОЛОТО (SPECIAL) ---
  {
    key: "exact-5k",
    tier: RARITY_TIERS.SPECIAL,
    itemName: { ru: "Точные координаты (5K)", en: "Exact Coordinates (5K)" },
    generate: (lat: number, lng: number): Partial<CaseHintData> => {
      return {
        hintTitle: { ru: "Точные координаты (5K)", en: "Exact Coordinates (5K)" },
        hintValue: { ru: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, en: `${lat.toFixed(5)}, ${lng.toFixed(5)}` },
        exact: { lat, lng }
      };
    }
  },
  {
    key: "spell-reroll",
    tier: RARITY_TIERS.SPECIAL,
    itemName: SPELLS.reroll.name,
    generate: (): Partial<CaseHintData> => ({
      hintTitle: { ru: "Заклинание", en: "Spell" },
      hintValue: { ru: "REROLL", en: "REROLL" },
      spell: "reroll",
    })
  }
];

export interface SpinOptions {
  /** Tiers the host allows. Empty / undefined means every tier. */
  enabledTiers?: CaseTierKey[];
  /** Consecutive MIL_SPEC rolls so far. At CASE_PITY_MAX the roll is boosted. */
  pity?: number;
  /** Key of the previous item, so the same item is not handed out twice in a row. */
  lastItem?: string | null;
  /**
   * Whether the FREEZE spell can drop. Disabled in modes without rival guessers
   * (solo, or 2-player classic hide-and-seek where only one player guesses).
   */
  allowFreeze?: boolean;
}

/** Normalise a client-supplied tier list to known keys, preserving order. */
export function sanitizeCaseTiers(v: unknown): CaseTierKey[] {
  if (!Array.isArray(v)) return [...CASE_TIER_KEYS];
  const seen = new Set<CaseTierKey>();
  for (const raw of v) {
    if (typeof raw === "string" && (CASE_TIER_KEYS as string[]).includes(raw)) {
      seen.add(raw as CaseTierKey);
    }
  }
  // An empty selection would make the case unrollable, so fall back to all.
  return seen.size > 0 ? CASE_TIER_KEYS.filter((k) => seen.has(k)) : [...CASE_TIER_KEYS];
}

export function spinClassicCase(
  mode: CaseMode = "better_odds",
  targetLat: number,
  targetLng: number,
  options: SpinOptions = {},
): CaseHintData {
  // Roll the TIER first, then pick uniformly inside it.
  //
  // The previous version compared the roll against each *item's* tier weight,
  // but a tier's weight is shared by every item in it. That made the effective
  // probability `items_in_tier * tier_weight / total`, so tiers with more items
  // were over-represented and the rare tiers were far rarer than the table
  // claims (COVERT ~0.40% instead of 0.64%, SPECIAL ~0.08% instead of 0.26%).
  const enabled = options.enabledTiers && options.enabledTiers.length > 0
    ? options.enabledTiers
    : CASE_TIER_KEYS;
  const enabledSet = new Set(enabled);

  const allowFreeze = options.allowFreeze !== false;
  const availableItems = allowFreeze
    ? CLASSIC_CASE_ITEMS
    : CLASSIC_CASE_ITEMS.filter((item) => item.key !== "spell-freeze");

  // Only tiers that are both enabled and actually have items can be rolled.
  const tiers = CASE_TIER_KEYS
    .filter((key) => enabledSet.has(key))
    .map((key) => RARITY_TIERS[key])
    .filter((tier) => availableItems.some((item) => item.tier.key === tier.key));

  // Pity timer: a long blue streak forces a better tier. The boost only applies
  // when a better tier is actually enabled, otherwise the case would be
  // unrollable in a "blues only" lobby.
  const pity = Math.max(0, Math.floor(options.pity ?? 0));
  const boosted = pity >= CASE_PITY_MAX
    ? tiers.filter((tier) => tier.key !== "MIL_SPEC")
    : [];
  const rollPool = boosted.length > 0 ? boosted : tiers;

  const totalWeight = rollPool.reduce((sum, tier) => sum + tier.weights[mode], 0);
  let random = Math.random() * totalWeight;
  let wonTier = rollPool[0];

  for (const tier of rollPool) {
    if (random < tier.weights[mode]) {
      wonTier = tier;
      break;
    }
    random -= tier.weights[mode];
  }

  const pool = availableItems.filter((item) => item.tier.key === wonTier.key);
  let wonItem = pool[Math.floor(Math.random() * pool.length)] ?? availableItems[0];

  // Duplicate protection: never hand out the same item twice in a row when the
  // tier has an alternative. A repeat feels like a wasted case even when the
  // tier is good.
  if (options.lastItem && wonItem.key === options.lastItem && pool.length > 1) {
    const alternatives = pool.filter((item) => item.key !== options.lastItem);
    wonItem = alternatives[Math.floor(Math.random() * alternatives.length)] ?? wonItem;
  }

  const generated = wonItem.generate(targetLat, targetLng);
  return {
    itemKey: wonItem.key,
    tierKey: wonItem.tier.key,
    tierName: wonItem.tier.name,
    tierColor: wonItem.tier.color,
    itemName: wonItem.itemName,
    hintTitle: generated.hintTitle || { ru: "", en: "" },
    hintValue: generated.hintValue || { ru: "", en: "" },
    ...generated
  };
}
