import type { CaseHintData } from "./types";

const ROULETTE_POOL = [
  { name: { ru: "Континент", en: "Continent" }, color: "#4b69ff" },
  { name: { ru: "Полушарие", en: "Hemisphere" }, color: "#4b69ff" },
  { name: { ru: "Круг 2500 км", en: "2500km Circle" }, color: "#4b69ff" },
  { name: { ru: "Зона Широты (10°)", en: "Latitude Zone (10°)" }, color: "#8847ff" },
  { name: { ru: "Зона Долготы (15°)", en: "Longitude Zone (15°)" }, color: "#8847ff" },
  { name: { ru: "Круг 1500 км", en: "1500km Circle" }, color: "#8847ff" },
  { name: { ru: "Круг 750 км", en: "750km Circle" }, color: "#d32ce6" },
  { name: { ru: "Точная Широта", en: "Exact Latitude" }, color: "#d32ce6" },
  { name: { ru: "Точная Долгота", en: "Exact Longitude" }, color: "#d32ce6" },
  { name: { ru: "Круг 250 км", en: "250km Circle" }, color: "#eb4b4b" },
  { name: { ru: "OMEN", en: "OMEN" }, color: "#8847ff" },
  { name: { ru: "COMPASS", en: "COMPASS" }, color: "#8847ff" },
  { name: { ru: "ARROW", en: "ARROW" }, color: "#d32ce6" },
  { name: { ru: "SCRY", en: "SCRY" }, color: "#d32ce6" },
  { name: { ru: "ECHO", en: "ECHO" }, color: "#d32ce6" },
  { name: { ru: "HEATMAP", en: "HEATMAP" }, color: "#d32ce6" },
  { name: { ru: "FREEZE", en: "FREEZE" }, color: "#eb4b4b" },
  { name: { ru: "REROLL", en: "REROLL" }, color: "#ffd700" },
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

/**
 * Build the cosmetic reel from the case hint itself. Both the opener and every
 * watcher see the same hint, so a seed derived from `itemKey` gives them the
 * same surrounding items, winner slot and stop offset without a server field.
 */
export function buildRoulette(hint: CaseHintData): Roulette {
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
    const item = ROULETTE_POOL[Math.floor(random() * ROULETTE_POOL.length)];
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
