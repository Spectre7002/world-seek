import type { CaseHintData, CaseTierKey } from "./types";

const ROULETTE_POOL: Array<{
  key: string;
  tierKey: CaseTierKey;
  name: { ru: string; en: string };
  color: string;
}> = [
  { key: "continent", tierKey: "MIL_SPEC", name: { ru: "Континент", en: "Continent" }, color: "#4b69ff" },
  { key: "hemisphere", tierKey: "MIL_SPEC", name: { ru: "Полушарие", en: "Hemisphere" }, color: "#4b69ff" },
  { key: "circle-2500", tierKey: "MIL_SPEC", name: { ru: "Круг 2500 км", en: "2500km Circle" }, color: "#4b69ff" },
  { key: "band-lat-10", tierKey: "RESTRICTED", name: { ru: "Зона Широты (10°)", en: "Latitude Zone (10°)" }, color: "#8847ff" },
  { key: "band-lng-15", tierKey: "RESTRICTED", name: { ru: "Зона Долготы (15°)", en: "Longitude Zone (15°)" }, color: "#8847ff" },
  { key: "circle-1500", tierKey: "RESTRICTED", name: { ru: "Круг 1500 км", en: "1500km Circle" }, color: "#8847ff" },
  { key: "circle-750", tierKey: "CLASSIFIED", name: { ru: "Круг 750 км", en: "750km Circle" }, color: "#d32ce6" },
  { key: "exact-lat", tierKey: "CLASSIFIED", name: { ru: "Точная Широта", en: "Exact Latitude" }, color: "#d32ce6" },
  { key: "exact-lng", tierKey: "CLASSIFIED", name: { ru: "Точная Долгота", en: "Exact Longitude" }, color: "#d32ce6" },
  { key: "circle-250", tierKey: "COVERT", name: { ru: "Круг 250 км", en: "250km Circle" }, color: "#eb4b4b" },
  { key: "equator-mirror", tierKey: "COVERT", name: { ru: "Зеркало экватора", en: "Equator Mirror" }, color: "#eb4b4b" },
  { key: "spell-omen", tierKey: "RESTRICTED", name: { ru: "OMEN", en: "OMEN" }, color: "#8847ff" },
  { key: "spell-compass", tierKey: "RESTRICTED", name: { ru: "COMPASS", en: "COMPASS" }, color: "#8847ff" },
  { key: "spell-arrow", tierKey: "CLASSIFIED", name: { ru: "ARROW", en: "ARROW" }, color: "#d32ce6" },
  { key: "spell-scry", tierKey: "CLASSIFIED", name: { ru: "SCRY", en: "SCRY" }, color: "#d32ce6" },
  { key: "spell-echo", tierKey: "CLASSIFIED", name: { ru: "ECHO", en: "ECHO" }, color: "#d32ce6" },
  { key: "spell-heatmap", tierKey: "CLASSIFIED", name: { ru: "HEATMAP", en: "HEATMAP" }, color: "#d32ce6" },
  { key: "spell-freeze", tierKey: "COVERT", name: { ru: "FREEZE", en: "FREEZE" }, color: "#eb4b4b" },
  { key: "exact-5k", tierKey: "SPECIAL", name: { ru: "Точные координаты (5K)", en: "Exact Coordinates (5K)" }, color: "#ffd700" },
  { key: "spell-reroll", tierKey: "SPECIAL", name: { ru: "REROLL", en: "REROLL" }, color: "#ffd700" },
];

export interface RouletteCard {
  name: { ru: string; en: string };
  color: string;
  isWinner?: boolean;
}

export interface Roulette {
  items: RouletteCard[];
  winnerIndex: number;
  stopOffset: number;
}

export interface BuildRouletteOptions {
  allowFreeze?: boolean;
  enabledTiers?: CaseTierKey[];
}

/**
 * Build the cosmetic reel from the case hint itself. Both the opener and every
 * watcher see the same hint, so a seed derived from `itemKey` gives them the
 * same surrounding items, winner slot and stop offset without a server field.
 */
export function buildRoulette(
  hint: CaseHintData,
  options: BuildRouletteOptions = {},
): Roulette {
  const allowFreeze = options.allowFreeze !== false;
  const tierSet =
    options.enabledTiers && options.enabledTiers.length > 0
      ? new Set<CaseTierKey>(options.enabledTiers)
      : null;
  const basePool = allowFreeze
    ? ROULETTE_POOL
    : ROULETTE_POOL.filter((item) => item.key !== "spell-freeze");
  const tierFiltered = tierSet
    ? basePool.filter((item) => tierSet.has(item.tierKey))
    : basePool;
  const pool = tierFiltered.length > 0 ? tierFiltered : basePool;

  let seed = 2166136261;
  for (let i = 0; i < hint.itemKey.length; i++) {
    seed ^= hint.itemKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const random = function () {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const items: RouletteCard[] = [];
  for (let i = 0; i < 60; i++) {
    const item = pool[Math.floor(random() * pool.length)];
    items.push({ name: item.name, color: item.color });
  }
  const winnerIndex = 35 + Math.floor(random() * 16);
  const stopOffset = Math.round(random() * 140 - 70);
  items[winnerIndex] = {
    name: hint.itemName,
    color: hint.tierColor,
    isWinner: true,
  };
  return { items: items, winnerIndex: winnerIndex, stopOffset: stopOffset };
}
