import test from "node:test";
import assert from "node:assert/strict";
import { RARITY_TIERS, sanitizeCaseTiers, spinClassicCase } from "../server/caseEngine";
import { CASE_PITY_MAX, CASE_TIER_KEYS } from "../src/shared/types";

test("sanitizeCaseTiers falls back to every tier for junk input", () => {
  assert.deepEqual(sanitizeCaseTiers(null), [...CASE_TIER_KEYS]);
  assert.deepEqual(sanitizeCaseTiers([]), [...CASE_TIER_KEYS]);
  assert.deepEqual(sanitizeCaseTiers(["nope"]), [...CASE_TIER_KEYS]);
});

test("sanitizeCaseTiers keeps known keys in canonical order", () => {
  assert.deepEqual(sanitizeCaseTiers(["COVERT", "MIL_SPEC"]), ["MIL_SPEC", "COVERT"]);
});

test("a spin returns a well-formed hint", () => {
  const hint = spinClassicCase("standard", 48.85, 2.35);
  assert.ok(typeof hint.itemKey === "string" && hint.itemKey.length > 0);
  assert.ok(CASE_TIER_KEYS.includes(hint.tierKey as (typeof CASE_TIER_KEYS)[number]));
  assert.ok(hint.tierColor === RARITY_TIERS[hint.tierKey as keyof typeof RARITY_TIERS].color);
});

test("only enabled tiers can be rolled", () => {
  for (let i = 0; i < 200; i++) {
    const hint = spinClassicCase("better_odds", 0, 0, { enabledTiers: ["MIL_SPEC"] });
    assert.equal(hint.tierKey, "MIL_SPEC");
  }
});

test("the pity timer forces a non-MIL_SPEC tier when one is available", () => {
  for (let i = 0; i < 200; i++) {
    const hint = spinClassicCase("standard", 0, 0, { pity: CASE_PITY_MAX });
    assert.notEqual(hint.tierKey, "MIL_SPEC");
  }
});

test("pity is a no-op when only MIL_SPEC is enabled (still rollable)", () => {
  const hint = spinClassicCase("standard", 0, 0, {
    enabledTiers: ["MIL_SPEC"],
    pity: CASE_PITY_MAX,
  });
  assert.equal(hint.tierKey, "MIL_SPEC");
});

test("duplicate protection avoids handing out the same item twice in a row", () => {
  // MIL_SPEC has more than one item, so a repeat of the previous item must be
  // swapped for an alternative.
  const first = spinClassicCase("standard", 0, 0, { enabledTiers: ["MIL_SPEC"] });
  for (let i = 0; i < 200; i++) {
    const again = spinClassicCase("standard", 0, 0, {
      enabledTiers: ["MIL_SPEC"],
      lastItem: first.itemKey,
    });
    assert.notEqual(again.itemKey, first.itemKey);
  }
});

test("FREEZE never drops when allowFreeze is false (solo / no rival guessers)", () => {
  for (let i = 0; i < 300; i++) {
    const hint = spinClassicCase("better_odds", 48.85, 2.35, {
      enabledTiers: ["COVERT"],
      allowFreeze: false,
    });
    assert.notEqual(hint.itemKey, "spell-freeze");
    assert.notEqual(hint.spell, "freeze");
  }
});

test("circle and band hints clamp/wrap coordinates near poles and antimeridian", () => {
  const extremes = [
    { lat: 89.2, lng: 179.5 },
    { lat: -89.2, lng: -179.5 },
    { lat: 0, lng: 180 },
    { lat: 0, lng: -180 },
  ];
  for (const pt of extremes) {
    for (let i = 0; i < 120; i++) {
      const hint = spinClassicCase("better_odds", pt.lat, pt.lng);
      if (hint.circle) {
        assert.ok(hint.circle.center.lat >= -90 && hint.circle.center.lat <= 90);
        assert.ok(hint.circle.center.lng >= -180 && hint.circle.center.lng <= 180);
      }
      if (hint.band) {
        if (hint.band.axis === "lat") {
          assert.ok(hint.band.min >= -90 && hint.band.max <= 90);
        } else {
          assert.ok(hint.band.min >= -180 && hint.band.max <= 180);
        }
      }
    }
  }
});

test("continent hint classifies border regions accurately", () => {
  const expectContinent = (lat: number, lng: number, expectedEn: string) => {
    for (let i = 0; i < 200; i++) {
      const hint = spinClassicCase("standard", lat, lng, { enabledTiers: ["MIL_SPEC"] });
      if (hint.itemKey === "continent") {
        assert.equal(hint.hintValue.en, expectedEn, `(${lat}, ${lng}) -> ${hint.hintValue.en}`);
        return;
      }
    }
    assert.fail("continent item did not roll in 200 MIL_SPEC spins");
  };

  expectContinent(64.14, -21.94, "Europe"); // Reykjavik, Iceland
  expectContinent(31.77, 35.21, "Asia"); // Jerusalem
  expectContinent(36.8, 10.18, "Africa"); // Tunis
  expectContinent(8.98, -79.52, "North America"); // Panama City
  expectContinent(-6.2, 106.82, "Asia"); // Jakarta
  expectContinent(25.03, 121.56, "Asia"); // Taipei, Taiwan (CN-TW)
  expectContinent(4.93, -52.33, "South America"); // Cayenne, French Guiana
  expectContinent(-21.11, 55.53, "Africa"); // Saint-Denis, Réunion
  expectContinent(21.31, -157.86, "Oceania / Australia"); // Honolulu, Hawaii
});

test("spell drops never leak target coordinates in CaseHintData", () => {
  for (let i = 0; i < 400; i++) {
    const hint = spinClassicCase("better_odds", 35.68, 139.76, {
      enabledTiers: ["RESTRICTED", "CLASSIFIED", "COVERT", "SPECIAL"],
    });
    assert.equal("spellTarget" in hint, false);
  }
});
