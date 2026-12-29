import { computeScore, haversineKm } from "./scoring";
import type { HeatmapCellEffect, LatLng, Settings, SpellEffect } from "./types";

/**
 * The map spells. Shared by the lootbox engine, the UI and the map.
 *
 * Two families:
 *   - map spells (scry, arrow, echo, omen, compass, heatmap) are cast by
 *     clicking the guess map; the server spends the charge and computes the
 *     resulting geometric/score hint so target coordinates never leave the server.
 *   - server spells (freeze, reroll) change room state, so the server applies
 *     them and the client just renders the result.
 */
export const SPELLS = {
  scry: {
    name: { ru: "SCRY", en: "SCRY" },
    label: "SCRY",
    kind: "map",
    description: {
      ru: "Круг: цель внутри или снаружи",
      en: "Circle: is the target inside or outside?",
    },
  },
  arrow: {
    name: { ru: "ARROW", en: "ARROW" },
    label: "ARROW",
    kind: "map",
    description: { ru: "Стрелка на цель", en: "Arrow pointing at the target" },
  },
  echo: {
    name: { ru: "ECHO", en: "ECHO" },
    label: "ECHO",
    kind: "map",
    description: { ru: "Точное расстояние", en: "Exact distance" },
  },
  omen: {
    name: { ru: "OMEN", en: "OMEN" },
    label: "OMEN",
    kind: "map",
    description: { ru: "Очки с точностью до 1000", en: "Score within 1000 points" },
  },
  compass: {
    name: { ru: "COMPASS", en: "COMPASS" },
    label: "COMPASS",
    kind: "map",
    description: { ru: "Только азимут, без стрелки", en: "Bearing only, no arrow" },
  },
  heatmap: {
    name: { ru: "HEATMAP", en: "HEATMAP" },
    label: "HEATMAP",
    kind: "map",
    description: {
      ru: "Сетка 3×3: где теплее",
      en: "3×3 grid: which cell is warmer",
    },
  },
  freeze: {
    name: { ru: "FREEZE", en: "FREEZE" },
    label: "FREEZE",
    kind: "server",
    description: {
      ru: "Блокирует догадку лидера на 20 с",
      en: "Blocks the leader's guess for 20s",
    },
  },
  reroll: {
    name: { ru: "REROLL", en: "REROLL" },
    label: "REROLL",
    kind: "server",
    description: { ru: "Перебросить кейс", en: "Re-roll the current case" },
  },
} as const;

export type SpellId = keyof typeof SPELLS;
export type SpellCounts = Record<SpellId, number>;
export type SpellKind = (typeof SPELLS)[SpellId]["kind"];

export const SPELL_IDS: SpellId[] = [
  "scry",
  "arrow",
  "echo",
  "omen",
  "compass",
  "heatmap",
  "freeze",
  "reroll",
];

/** Spells cast by clicking the guess map (the server only spends the charge). */
export const MAP_SPELL_IDS: SpellId[] = SPELL_IDS.filter(
  (id) => SPELLS[id].kind === "map",
);

/** Spells the server applies to room state. */
export const SERVER_SPELL_IDS: SpellId[] = SPELL_IDS.filter(
  (id) => SPELLS[id].kind === "server",
);

export function isSpellId(v: unknown): v is SpellId {
  return typeof v === "string" && (SPELL_IDS as string[]).includes(v);
}

export function emptySpellCounts(): SpellCounts {
  return {
    scry: 0,
    arrow: 0,
    echo: 0,
    omen: 0,
    compass: 0,
    heatmap: 0,
    freeze: 0,
    reroll: 0,
  };
}

export function totalSpells(counts: SpellCounts): number {
  return SPELL_IDS.reduce((sum, id) => sum + counts[id], 0);
}

export function addOneSpellEach(counts: SpellCounts): SpellCounts {
  const next = { ...counts };
  for (const id of SPELL_IDS) next[id] += 1;
  return next;
}

/** OMEN answers with a 1000-point bucket (or 1/5th bucket when maxPoints < 1000) instead of the exact score. */
export function spellScoreRange(points: number, maxPoints: number = 5000): string {
  const safeMax = Number.isFinite(maxPoints) && maxPoints > 0 ? Math.round(maxPoints) : 5000;
  const step = safeMax < 1000 ? Math.max(1, Math.ceil(safeMax / 5)) : 1000;
  const maxBucketStart = Math.max(0, Math.ceil(safeMax / step) * step - step);
  const start = Math.min(maxBucketStart, Math.max(0, Math.floor(points / step) * step));
  return `${start}-${Math.min(Math.max(safeMax, start + step), start + step)}`;
}

/** FREEZE duration in ms (classic mode). */
export const FREEZE_DURATION_MS = 20_000;

/**
 * FREEZE duration in HP mode (shorter than the 15s first-guess grace window so
 * a frozen rival still gets a fair window to respond).
 */
export const HP_FREEZE_DURATION_MS = 8_000;

export function bearingDegrees(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const HEATMAP_CELLS = 3;
const HEATMAP_SPAN_DEG = 60;
const DEFAULT_SCRY_RADIUS_M = 500_000;

function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * Evaluate a map spell server-side against the real target so exact target
 * coordinates never need to be sent to the client.
 */
export function evaluateMapSpell(
  spell: SpellId,
  at: LatLng,
  target: LatLng,
  settings: Pick<Settings, "maxPoints" | "scoreScaleKm">,
  scryRadiusMeters?: number,
): SpellEffect | null {
  if (spell === "scry") {
    const radiusMeters =
      typeof scryRadiusMeters === "number" && Number.isFinite(scryRadiusMeters)
        ? Math.max(50, Math.min(20_000_000, scryRadiusMeters))
        : DEFAULT_SCRY_RADIUS_M;
    const hit = haversineKm(at, target) * 1000 <= radiusMeters;
    return { kind: "scry", at, radiusMeters, hit };
  }

  if (spell === "compass") {
    return { kind: "compass", at, bearing: bearingDegrees(at, target) };
  }

  if (spell === "arrow") {
    return { kind: "arrow", at, bearing: bearingDegrees(at, target) };
  }

  const distanceKm = haversineKm(at, target);

  if (spell === "echo") {
    return { kind: "echo", at, distanceKm };
  }

  if (spell === "omen") {
    const score = computeScore(distanceKm, settings as Settings);
    return {
      kind: "omen",
      at,
      range: spellScoreRange(score, settings.maxPoints),
    };
  }

  if (spell === "heatmap") {
    const span = HEATMAP_SPAN_DEG;
    const step = span / HEATMAP_CELLS;
    // Clamp the 60° latitude window inside Web Mercator [-85, 85] so polar casts
    // never produce invalid latitudes > 90° or collapse cells off the projection.
    const clampedOriginLat = Math.max(-85, Math.min(85 - span, at.lat - span / 2));
    const originLng = at.lng - span / 2;

    const rawCells: Array<{
      row: number;
      col: number;
      center: LatLng;
      bounds: { north: number; south: number; east: number; west: number };
      distance: number;
    }> = [];

    let minDist = Infinity;
    let maxDist = -Infinity;
    let bestIdx = 0;

    for (let row = 0; row < HEATMAP_CELLS; row++) {
      const south = clampedOriginLat + step * row;
      const north = clampedOriginLat + step * (row + 1);
      const cellLat = (south + north) / 2;
      for (let col = 0; col < HEATMAP_CELLS; col++) {
        const rawWest = originLng + step * col;
        const rawEast = originLng + step * (col + 1);
        const west = wrapLng(rawWest);
        const east = wrapLng(rawEast);
        const cellLng = wrapLng((rawWest + rawEast) / 2);
        const center = { lat: cellLat, lng: cellLng };
        const distance = haversineKm(center, target);
        const idx = rawCells.length;
        rawCells.push({
          row,
          col,
          center,
          bounds: { north, south, east, west },
          distance,
        });
        if (distance < minDist) {
          minDist = distance;
          bestIdx = idx;
        }
        if (distance > maxDist) {
          maxDist = distance;
        }
      }
    }

    const spread = maxDist - minDist;
    const cells: HeatmapCellEffect[] = rawCells.map((c, idx) => {
      if (idx === bestIdx) {
        return {
          row: c.row,
          col: c.col,
          bounds: c.bounds,
          heat: 3,
          isWarmest: true,
        };
      }
      const rel = spread > 1e-6 ? (c.distance - minDist) / spread : 0;
      const heat: 0 | 1 | 2 = rel < 0.38 ? 2 : rel < 0.72 ? 1 : 0;
      return {
        row: c.row,
        col: c.col,
        bounds: c.bounds,
        heat,
        isWarmest: false,
      };
    });

    return {
      kind: "heatmap",
      at,
      cells,
      warmestCenter: rawCells[bestIdx].center,
    };
  }

  return null;
}
