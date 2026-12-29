import assert from "node:assert/strict";
import { CASE_PITY_MAX, spinClassicCase } from "../server/caseEngine";
import {
  addOneSpellEach,
  emptySpellCounts,
  evaluateMapSpell,
  FREEZE_DURATION_MS,
  HP_FREEZE_DURATION_MS,
  MAP_SPELL_IDS,
  SERVER_SPELL_IDS,
  SPELL_IDS,
  spellScoreRange,
  totalSpells,
  type SpellId,
} from "../src/shared/spells";

// OMEN buckets, including the edges and custom maxPoints scaling.
assert.equal(spellScoreRange(0), "0-1000");
assert.equal(spellScoreRange(999), "0-1000");
assert.equal(spellScoreRange(1000), "1000-2000");
assert.equal(spellScoreRange(4999), "4000-5000");
assert.equal(spellScoreRange(5000), "4000-5000");
assert.equal(spellScoreRange(8500, 10000), "8000-9000");
assert.equal(spellScoreRange(10000, 10000), "9000-10000");

// HP freeze must fit inside the 15s grace timer so it is not an instant kill.
assert.ok(HP_FREEZE_DURATION_MS < 15_000 && HP_FREEZE_DURATION_MS < FREEZE_DURATION_MS);

const boosted = addOneSpellEach(emptySpellCounts());
assert.equal(totalSpells(boosted), SPELL_IDS.length);
assert.equal(boosted.scry, 1);
assert.equal(boosted.arrow, 1);
assert.equal(boosted.echo, 1);
assert.equal(boosted.omen, 1);
assert.equal(boosted.compass, 1);
assert.equal(boosted.heatmap, 1);
assert.equal(boosted.freeze, 1);
assert.equal(boosted.reroll, 1);

// Every spell is either a map spell or a server spell, never both.
assert.equal(MAP_SPELL_IDS.length + SERVER_SPELL_IDS.length, SPELL_IDS.length);
assert.deepEqual([...MAP_SPELL_IDS, ...SERVER_SPELL_IDS].sort(), [...SPELL_IDS].sort());

// Every spell must be reachable from the lootbox and carry the target coords.
const expectedTier: Record<SpellId, string> = {
  omen: "RESTRICTED",
  compass: "RESTRICTED",
  arrow: "CLASSIFIED",
  scry: "CLASSIFIED",
  echo: "CLASSIFIED",
  heatmap: "CLASSIFIED",
  freeze: "COVERT",
  reroll: "SPECIAL",
};
const seen = new Set<SpellId>();
for (let i = 0; i < 40000; i++) {
  const hint = spinClassicCase("better_odds", 12.34, -56.78);
  assert.ok(hint.itemKey, "every case item carries a stable key");
  if (!hint.spell) continue;
  seen.add(hint.spell);
  assert.equal(hint.tierKey, expectedTier[hint.spell]);
  assert.equal("spellTarget" in hint, false, "case drops must never leak target coordinates");
}
assert.deepEqual([...seen].sort(), [...SPELL_IDS].sort());

// --- server-side map spell evaluation -------------------------------------
const defaultSettings = { maxPoints: 5000, scoreScaleKm: 2000 };
const customSettings = { maxPoints: 10000, scoreScaleKm: 2000 };
const target = { lat: 48.8566, lng: 2.3522 };

const scryHit = evaluateMapSpell("scry", { lat: 48.9, lng: 2.4 }, target, defaultSettings, 50_000);
assert.equal(scryHit?.kind, "scry");
if (scryHit?.kind === "scry") assert.equal(scryHit.hit, true);

const scryMiss = evaluateMapSpell("scry", { lat: 40.71, lng: -74.0 }, target, defaultSettings, 50_000);
assert.equal(scryMiss?.kind, "scry");
if (scryMiss?.kind === "scry") assert.equal(scryMiss.hit, false);

const compass = evaluateMapSpell("compass", { lat: 0, lng: 0 }, { lat: 10, lng: 0 }, defaultSettings);
assert.equal(compass?.kind, "compass");
if (compass?.kind === "compass") assert.ok(compass.bearing < 1 || compass.bearing > 359);

const arrow = evaluateMapSpell("arrow", { lat: 0, lng: 0 }, { lat: 0, lng: 10 }, defaultSettings);
assert.equal(arrow?.kind, "arrow");
if (arrow?.kind === "arrow") assert.ok(Math.abs(arrow.bearing - 90) < 1);

const echo = evaluateMapSpell("echo", target, target, defaultSettings);
assert.equal(echo?.kind, "echo");
if (echo?.kind === "echo") assert.equal(echo.distanceKm, 0);

const omen = evaluateMapSpell("omen", target, target, customSettings);
assert.equal(omen?.kind, "omen");
if (omen?.kind === "omen") assert.equal(omen.range, "9000-10000");

// Heatmap near the pole clamps valid bounds and points warmestCenter at the
// actual warmest cell rather than the click point.
const polarTarget = { lat: 84.5, lng: 179.5 };
const heat = evaluateMapSpell("heatmap", { lat: 80, lng: -178 }, polarTarget, defaultSettings);
assert.equal(heat?.kind, "heatmap");
if (heat?.kind === "heatmap") {
  assert.equal(heat.cells.length, 9);
  for (const cell of heat.cells) {
    assert.ok(cell.bounds.south >= -85 && cell.bounds.north <= 85);
    assert.ok(cell.bounds.west >= -180 && cell.bounds.east <= 180);
    assert.ok([0, 1, 2, 3].includes(cell.heat));
  }
  assert.equal(heat.cells.filter((c) => c.isWarmest).length, 1);
  assert.notDeepEqual(heat.warmestCenter, { lat: 80, lng: -178 });
}

// --- tier filtering -------------------------------------------------------
// A "gold only" lobby must never hand out a blue.
for (let i = 0; i < 2000; i++) {
  const hint = spinClassicCase("standard", 0, 0, { enabledTiers: ["SPECIAL"] });
  assert.equal(hint.tierKey, "SPECIAL");
}
// Two enabled tiers must only ever produce those two.
for (let i = 0; i < 2000; i++) {
  const hint = spinClassicCase("standard", 0, 0, {
    enabledTiers: ["COVERT", "SPECIAL"],
  });
  assert.ok(hint.tierKey === "COVERT" || hint.tierKey === "SPECIAL");
}
// An empty list falls back to every tier rather than making the case unrollable.
for (let i = 0; i < 200; i++) {
  const hint = spinClassicCase("standard", 0, 0, { enabledTiers: [] });
  assert.ok(hint.tierKey);
}

// --- pity timer -----------------------------------------------------------
// At the pity cap the roll must never be MIL_SPEC again.
for (let i = 0; i < 2000; i++) {
  const hint = spinClassicCase("standard", 0, 0, { pity: CASE_PITY_MAX });
  assert.notEqual(hint.tierKey, "MIL_SPEC");
}
// Below the cap, blues are still possible (the boost is not always on).
let sawBlue = false;
for (let i = 0; i < 2000; i++) {
  if (spinClassicCase("standard", 0, 0, { pity: CASE_PITY_MAX - 1 }).tierKey === "MIL_SPEC") {
    sawBlue = true;
    break;
  }
}
assert.ok(sawBlue, "pity below the cap must not force a better tier");

// A "blues only" lobby cannot be boosted, so the case still rolls.
for (let i = 0; i < 200; i++) {
  const hint = spinClassicCase("standard", 0, 0, {
    enabledTiers: ["MIL_SPEC"],
    pity: CASE_PITY_MAX,
  });
  assert.equal(hint.tierKey, "MIL_SPEC");
}

// --- duplicate protection -------------------------------------------------
// The same item must not be handed out twice in a row when the tier has an
// alternative. Force a single-tier pool so the check is deterministic.
let repeats = 0;
let previous: string | null = null;
for (let i = 0; i < 5000; i++) {
  const hint = spinClassicCase("standard", 0, 0, {
    enabledTiers: ["MIL_SPEC"],
    lastItem: previous,
  });
  if (previous && hint.itemKey === previous) repeats++;
  previous = hint.itemKey;
}
assert.equal(repeats, 0, "duplicate protection must prevent back-to-back repeats");

// A single-item tier has no alternative, so a repeat is allowed there.
const single = spinClassicCase("standard", 0, 0, {
  enabledTiers: ["SPECIAL"],
  lastItem: "exact-5k",
});
assert.ok(single.itemKey);

console.log("spell checks passed");
