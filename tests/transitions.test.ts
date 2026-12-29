import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// `locations.ts` resolves map pools from `process.cwd()/maps` at import time, so
// the throwaway maps tree and the cwd swap must happen before the module is
// imported. The import is therefore dynamic, inside the test body.
const root = join(tmpdir(), "world-seek-tests-" + process.pid);
mkdirSync(join(root, "maps"), { recursive: true });
const pool = [
  { lat: 48.85, lng: 2.35, heading: 0, pitch: 0, panoId: "pano-a" },
  { lat: 40.71, lng: -74.0, heading: 0, pitch: 0, panoId: "pano-b" },
  { lat: 35.68, lng: 139.69, heading: 0, pitch: 0, panoId: "pano-c" },
];
writeFileSync(join(root, "maps", "global-roads-only-locations.json"), JSON.stringify(pool));

// A country pool with data but no polygon in the boundary file, plus an empty
// pool, so the catalog filter and the bounds fallback can both be exercised.
mkdirSync(join(root, "maps", "countries"), { recursive: true });
writeFileSync(
  join(root, "maps", "countries", "ZZ-locations.json"),
  JSON.stringify([{ lat: -21.23, lng: 55.3, heading: 0, pitch: 0, panoId: "pano-zz" }]),
);
writeFileSync(
  join(root, "maps", "countries", "FJ-locations.json"),
  JSON.stringify([
    { lat: -16.8, lng: -179.95, heading: 0, pitch: 0, panoId: "fj-east" },
    { lat: -17.8, lng: 177.4, heading: 0, pitch: 0, panoId: "fj-west" },
  ]),
);
writeFileSync(join(root, "maps", "countries", "YY-locations.json"), "[]");
process.cwd = () => root;

test("transitions", async (t) => {
  const {
    addPlayer,
    createRoom,
    currentTargetId,
    isServerPicked,
    recordSoloGuess,
    removePlayer,
    soloGuess,
    soloTarget,
    startSolo,
    tickPhase,
  } = await import("../src/server-logic/transitions");

  await t.test("a fresh room starts in the lobby in multiplayer mode", () => {
    const { room } = createRoom("Host");
    assert.equal(room.phase, "lobby");
    assert.equal(room.mode, "multiplayer");
    assert.equal(room.players.length, 1);
    assert.equal(room.players[0].isGameMaster, true);
  });

  await t.test("a join during a running game takes a spectator seat", () => {
    const { room } = createRoom("Host");
    room.phase = "finding";
    // A distinct avatar: the host already owns the default one.
    const res = addPlayer(room, "Late", "fox");
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.player.spectator, true);
  });

  await t.test("startSolo picks a server location and accepts exactly one guess", () => {
    const { room, player } = createRoom("Solo");
    assert.equal(startSolo(room), true);
    assert.equal(room.mode, "solo");
    assert.equal(isServerPicked(room), true);
    assert.ok(soloTarget(room), "a target should be picked");

    assert.equal(recordSoloGuess(room, player.id, { lat: 0, lng: 0 }), true);
    assert.ok(soloGuess(room, player.id));
    // One guess per round: a second submission must be refused.
    assert.equal(recordSoloGuess(room, player.id, { lat: 10, lng: 10 }), false);
  });

  await t.test("isServerPicked covers both solo and hp", () => {
    const { room } = createRoom("H");
    room.mode = "hp";
    assert.equal(isServerPicked(room), true);
    room.mode = "multiplayer";
    assert.equal(isServerPicked(room), false);
  });

  await t.test("an expired finding deadline advances the phase", () => {
    const { room, player } = createRoom("Clock");
    startSolo(room);
    recordSoloGuess(room, player.id, { lat: 0, lng: 0 });
    room.deadlineAt = Date.now() - 1;
    assert.equal(tickPhase(room, Date.now()), true);
    assert.equal(room.phase, "results");
  });

  await t.test("removePlayer repairs the round cursor when an earlier target leaves", () => {
    const { room } = createRoom("A");
    const b = addPlayer(room, "B", "fox");
    const c = addPlayer(room, "C", "cat");
    assert.equal(b.ok && c.ok, true);
    if (!b.ok || !c.ok) return;
    const ids = room.players.map((p) => p.id);
    // `currentTargetId` only resolves during finding/results.
    room.phase = "finding";
    room.order = [...ids];
    room.currentRound = 1;
    assert.equal(currentTargetId(room), ids[1]);

    // Removing the first player (before the cursor) must pull the cursor back.
    removePlayer(room, ids[0]);
    assert.equal(room.currentRound, 0);
    assert.equal(currentTargetId(room), ids[1]);
  });
});

/**
 * Regression tests for the seven confirmed logic bugs. Each one failed before
 * the fix and is asserted here so it cannot silently come back.
 */
test("confirmed logic bugs", async (t) => {
  const {
    addPlayer,
    createRoom,
    currentTargetId,
    finishGame,
    nextRound,
    recordGuess,
    recordHide,
    recordLivePin,
    recordSoloGuess,
    refreshDeadline,
    returnToLobby,
    roundTurnKey,
    scoreRound,
    startFinding,
    startGame,
    tickPhase,
  } = await import("../src/server-logic/transitions");
  const { projectFor } = await import("../src/server-logic/projection");

  // Point the history store at a throwaway file before importing it, so the
  // test never touches /data and never trips the degrade warning.
  process.env.HISTORY_STATE_PATH = join(root, "history.json");
  const { getPlayerStats, resetHistoryForTests } = await import(
    "../src/server-logic/history"
  );
  // Other suites / reruns must not leak games into the aggregate.
  resetHistoryForTests();

  /** Three connected players in classic mode, hidden, with finding started. */
  function classicRoom() {
    const created = createRoom("Host");
    const b = addPlayer(created.room, "B", "fox");
    const c = addPlayer(created.room, "C", "cat");
    if (!b.ok || !c.ok) throw new Error("join failed");
    startGame(created.room);
    for (const p of created.room.players) {
      recordHide(created.room, p.id, { lat: 10, lng: 10, panoId: "p" + p.id });
    }
    startFinding(created.room);
    return created.room;
  }

  await t.test("bug 1: an HP round scores from any guesser, not just connected[0]", () => {
    const created = createRoom("Host");
    const guest = addPlayer(created.room, "Guest", "fox");
    if (!guest.ok) throw new Error("join failed");
    created.room.settings.gameMode = "hp";
    created.room.players.forEach((p) => (p.connected = true));
    startGame(created.room);

    const [first, second] = created.room.players;
    // Only the SECOND player guesses. The old code passed `connected[0]` to
    // scoreSoloRound, which returned false and skipped the whole round.
    recordSoloGuess(created.room, second.id, { lat: 0, lng: 0 });
    created.room.deadlineAt = Date.now() - 1;

    assert.equal(tickPhase(created.room, Date.now()), true);
    assert.equal(created.room.phase, "results");
    assert.ok(second.totalScore > 0, "the guessing player must be scored");
    assert.equal(first.totalScore, 0, "a non-guesser takes no points");
    assert.equal(created.room.roundHistory?.length, 1, "the round must be logged");
  });

  await t.test("bug 2: a classic guess cannot be overwritten", () => {
    const room = classicRoom();
    const targetId = currentTargetId(room);
    assert.ok(targetId);
    const hunter = room.players.find((p) => p.id !== targetId);
    assert.ok(hunter && targetId);

    assert.equal(recordGuess(room, hunter.id, { lat: 0, lng: 0 }), true);
    const locked = hunter.guesses[targetId].points;
    // A second submission, even a much better one, must be refused.
    assert.equal(recordGuess(room, hunter.id, { lat: 48.85, lng: 2.35 }), false);
    assert.equal(hunter.guesses[targetId].points, locked);
  });

  await t.test("bug 3: the log's roundKey matches the projection's", () => {
    const room = classicRoom();
    const targetId = currentTargetId(room);
    assert.ok(targetId);
    for (const p of room.players) {
      if (p.id !== targetId) recordGuess(room, p.id, { lat: 11, lng: 11 });
    }
    scoreRound(room);

    const state = projectFor(room, room.players[0].id);
    const entry = room.roundHistory?.[0];
    assert.ok(entry);
    assert.equal(entry.roundKey, state.roundKey);
    assert.equal(entry.roundKey, roundTurnKey(room));
  });

  await t.test("bug 4: entering finding restamps a deadline the clock can expire", () => {
    const room = classicRoom();
    room.settings.findingTimeLimit = 60;
    // The handler now calls refreshDeadline after its hand-rolled phase change.
    room.phase = "results";
    room.deadlineAt = null;
    room.phase = "finding";
    refreshDeadline(room);
    assert.ok(room.deadlineAt !== null, "finding must have a deadline");
    assert.ok(room.deadlineAt! > Date.now());
  });

  await t.test("the turn key is never 0 (0 is the caseOpenedRound sentinel)", () => {
    // A server-picked first turn used to yield roundTurnKey === 0, which
    // collided with `caseOpenedRound: 0 = never opened`, so the first case of
    // every solo/HP round looked already spent.
    const created = createRoom("Host");
    created.room.mode = "hp";
    created.room.currentRound = 0;
    assert.equal(roundTurnKey(created.room), 1);

    created.room.mode = "solo";
    assert.equal(roundTurnKey(created.room), 1);

    // Classic first turn of the first cycle is 10, also never 0.
    created.room.mode = "multiplayer";
    created.room.cycleCount = 1;
    assert.equal(roundTurnKey(created.room), 10);
  });

  await t.test("bug 5: caseOpenedRound resets for a new game in the same room", () => {
    const room = classicRoom();
    const opener = room.players[0];
    opener.caseOpenedRound = roundTurnKey(room);

    finishGame(room);
    returnToLobby(room, false);
    startGame(room);

    assert.equal(opener.caseOpenedRound, 0, "the per-turn latch must be cleared");
    // The first turn of the new game uses the same turn id, so a stale latch
    // would have blocked the case.
    assert.equal(roundTurnKey(room), 10);
  });

  await t.test("bug 6: liveCase is projected in server-picked (HP) mode", () => {
    const created = createRoom("Host");
    const guest = addPlayer(created.room, "Guest", "fox");
    if (!guest.ok) throw new Error("join failed");
    created.room.settings.gameMode = "hp";
    created.room.players.forEach((p) => (p.connected = true));
    startGame(created.room);

    const viewer = created.room.players[0];
    const opponent = created.room.players[1];
    // A confirmed guess makes the player a watcher even though HP has no target.
    recordSoloGuess(created.room, viewer.id, { lat: 0, lng: 0 });
    created.room.liveCase = {
      playerId: opponent.id,
      name: opponent.name,
      emoji: opponent.emoji,
      hint: {
        itemKey: "continent",
        tierKey: "MIL_SPEC",
        tierName: { ru: "Синее", en: "Mil-Spec" },
        tierColor: "#4b69ff",
        itemName: { ru: "Континент", en: "Continent" },
        hintTitle: { ru: "Континент", en: "Continent" },
        hintValue: { ru: "Европа", en: "Europe" },
      },
    };

    const state = projectFor(created.room, viewer.id);
    // projectFor only sends liveCase during `finding`; the guess above does not
    // end an HP round on its own, so we are still finding.
    assert.equal(state.liveCase?.playerId, opponent.id);

    // The opener must never get their own case replayed after becoming a watcher.
    created.room.liveCase.playerId = viewer.id;
    assert.equal(projectFor(created.room, viewer.id).liveCase, null);
  });

  await t.test("bug 8: a placed pin is scored when the clock expires", () => {
    const room = classicRoom();
    const targetId = currentTargetId(room);
    assert.ok(targetId);
    const hunter = room.players.find((p) => p.id !== targetId);
    assert.ok(hunter);

    // The player placed the marker but never pressed "confirm".
    assert.equal(recordLivePin(room, hunter.id, { lat: 42, lng: 42 }), true);
    room.deadlineAt = Date.now() - 1;

    assert.equal(tickPhase(room, Date.now()), true);
    assert.equal(room.phase, "results");
    assert.ok(hunter.guesses[targetId], "the unconfirmed pin must become the guess");
  });

  await t.test("bug 7: whole-game counters survive the per-cycle guess reset", () => {
    // A real playerKey is required: getPlayerStats("") short-circuits, so a
    // keyless room would make this assertion vacuous.
    const created = createRoom("Host", undefined, undefined, "key-host");
    const b = addPlayer(created.room, "B", "fox", "key-b");
    const c = addPlayer(created.room, "C", "cat", "key-c");
    if (!b.ok || !c.ok) throw new Error("join failed");
    const room = created.room;
    room.settings.multiplayerCycles = 2;
    startGame(room);

    for (let cycle = 0; cycle < 2; cycle++) {
      for (const p of room.players) {
        recordHide(room, p.id, { lat: 10, lng: 10, panoId: "p" + p.id });
      }
      startFinding(room);
      for (let r = 0; r < room.order.length; r++) {
        const targetId = room.order[room.currentRound];
        for (const p of room.players) {
          if (p.id !== targetId) recordGuess(room, p.id, { lat: 11, lng: 11 });
        }
        scoreRound(room);
        nextRound(room);
      }
    }
    assert.equal(room.phase, "finished");

    const host = room.players[0];
    // 3 players, 2 targets each per cycle, 2 cycles = 4 guesses.
    assert.equal(host.roundsScored, 4);
    assert.ok(host.bestDistanceKm !== null && host.bestDistanceKm >= 0);

    // `finishGame` (via `nextRound`) already persisted the record, and
    // recordFinishedGame is idempotent — so read it back through the stats
    // aggregation, which is the layer the scoreboard actually consumes.
    assert.equal(host.playerKey, "key-host");
    const stats = getPlayerStats("key-host");
    assert.equal(stats.roundsGuessed, 4, "stats must count every cycle");
    assert.equal(stats.games, 1);
    assert.ok(
      stats.bestDistanceKm !== null && stats.bestDistanceKm >= 0,
      "the best guess must be recorded",
    );
  });
});

/**
 * Regression tests for the data/config bugs and the NMPZ setting.
 */
test("data and config", async (t) => {
  const { mapCatalog, isAvailableMap, getLocations, getPoolBounds } = await import(
    "../src/server-logic/locations"
  );
  const { isInsideRegion, getRegionBounds } = await import("../src/server-logic/boundaries");
  const { sanitizeSettings } = await import("../src/shared/validate");
  const { DEFAULT_SETTINGS, MOVEMENT_MODES } = await import("../src/shared/types");

  await t.test("an empty country pool is not offered in the catalog", () => {
    // YY-locations.json is `[]`; ZZ has one location.
    const codes = mapCatalog.countries.map((c) => c.code);
    assert.ok(!codes.includes("YY"), "an empty pool must be filtered out");
    assert.ok(codes.includes("ZZ"), "a populated pool must stay");
    assert.equal(isAvailableMap("country:YY"), false);
    assert.equal(isAvailableMap("country:ZZ"), true);
  });

  await t.test("a map with no polygon falls back to its pool bounds", () => {
    // ZZ has no feature in the boundary file, so the polygon path returns
    // nothing and the pool extent has to take over.
    const bounds = getRegionBounds("country:ZZ");
    assert.ok(bounds, "bounds must come from the pool");
    assert.ok(bounds!.north >= -21.23 && bounds!.south <= -21.23);
    assert.ok(bounds!.east >= 55.3 && bounds!.west <= 55.3);

    const pool = getLocations("country:ZZ");
    assert.equal(pool.length, 1);
    assert.equal(isInsideRegion("country:ZZ", pool[0].lat, pool[0].lng), true);
    // A point far outside the pool extent is still refused.
    assert.equal(isInsideRegion("country:ZZ", 0, 0), false);
  });

  await t.test("getPoolBounds is null for a map with no pool", () => {
    assert.equal(getPoolBounds("country:YY"), null);
  });

  await t.test("movementMode is whitelisted and defaults to free", () => {
    assert.equal(DEFAULT_SETTINGS.movementMode, "free");
    assert.equal(sanitizeSettings({ movementMode: "no-move" }).movementMode, "no-move");
    assert.equal(
      sanitizeSettings({ movementMode: "NMPZ" }).movementMode,
      "NMPZ",
    );
    // An unknown value must be dropped, not passed through.
    assert.equal(sanitizeSettings({ movementMode: "teleport" }).movementMode, undefined);
    assert.equal(sanitizeSettings({ movementMode: 42 }).movementMode, undefined);
    assert.deepEqual(MOVEMENT_MODES, ["free", "no-move", "NMPZ"]);
  });

  await t.test("nmpzDuration is whitelisted and inherited per player", async () => {
    const { NMPZ_DURATIONS } = await import("../src/shared/types");
    const { movementPayloadSchema } = await import("../src/shared/schemas");
    const { addPlayer, createRoom } = await import("../src/server-logic/transitions");
    const { projectFor } = await import("../src/server-logic/projection");

    assert.equal(DEFAULT_SETTINGS.nmpzDuration, 0);
    assert.deepEqual(NMPZ_DURATIONS, [0, 0.1, 1, 5, 10, 30]);
    for (const sec of NMPZ_DURATIONS) {
      assert.equal(sanitizeSettings({ nmpzDuration: sec }).nmpzDuration, sec);
    }
    assert.equal(sanitizeSettings({ nmpzDuration: 3 }).nmpzDuration, undefined);
    assert.equal(sanitizeSettings({ nmpzDuration: -1 }).nmpzDuration, undefined);
    assert.equal(sanitizeSettings({ nmpzDuration: "5" }).nmpzDuration, undefined);

    assert.equal(
      movementPayloadSchema.safeParse({ playerId: "p1", nmpzDuration: 0.1 }).success,
      true,
    );
    assert.equal(
      movementPayloadSchema.safeParse({ playerId: "p1", movementMode: "NMPZ", nmpzDuration: 10 }).success,
      true,
    );
    assert.equal(
      movementPayloadSchema.safeParse({ playerId: "p1", nmpzDuration: 7 }).success,
      false,
    );
    assert.equal(
      movementPayloadSchema.safeParse({ playerId: "p1" }).success,
      false,
    );

    const created = createRoom("Host", { movementMode: "NMPZ", nmpzDuration: 5 });
    assert.equal(created.player.nmpzDuration, 5);
    const guest = addPlayer(created.room, "Guest", "fox");
    if (!guest.ok) throw new Error("join failed");
    assert.equal(guest.player.nmpzDuration, 5);

    // Host gives guest a different NMPZ blackout duration without affecting host.
    guest.player.nmpzDuration = 0.1;
    assert.equal(projectFor(created.room, created.player.id).yourNmpzDuration, 5);
    assert.equal(projectFor(created.room, guest.player.id).yourNmpzDuration, 0.1);
    const guestPublic = projectFor(created.room, created.player.id).players.find(
      (p) => p.id === guest.player.id,
    );
    assert.equal(guestPublic?.nmpzDuration, 0.1);
  });

  await t.test("movement mode is inherited per seat and projected per viewer", async () => {
    const { addPlayer, createRoom } = await import("../src/server-logic/transitions");
    const { projectFor } = await import("../src/server-logic/projection");
    const created = createRoom("Host", { movementMode: "no-move" });
    assert.equal(created.player.movementMode, "no-move");
    const guest = addPlayer(created.room, "Guest", "fox");
    if (!guest.ok) throw new Error("join failed");
    assert.equal(guest.player.movementMode, "no-move", "a join inherits the room default");

    // The host can override one seat without touching the others.
    guest.player.movementMode = "NMPZ";
    assert.equal(projectFor(created.room, created.player.id).yourMovementMode, "no-move");
    assert.equal(projectFor(created.room, guest.player.id).yourMovementMode, "NMPZ");
    const guestPublic = projectFor(created.room, created.player.id).players.find(
      (p) => p.id === guest.player.id,
    );
    assert.equal(guestPublic?.movementMode, "NMPZ");
  });

  await t.test("the case roulette is identical for opener and watcher", async () => {
    const { buildRoulette } = await import("../src/shared/caseRoulette");
    const hint = {
      itemKey: "exact",
      tierKey: "COVERT",
      tierName: { ru: "Скрытый", en: "Covert" },
      tierColor: "#eb4b4b",
      itemName: { ru: "Точка", en: "Exact" },
      hintTitle: { ru: "Точка", en: "Exact" },
      hintValue: { ru: "1 км", en: "1 km" },
    };
    // Both clients derive the reel from the same hint, so it must be stable.
    const opener = buildRoulette(hint);
    const watcher = buildRoulette(hint);
    assert.deepEqual(opener, watcher);
    assert.equal(opener.items.length, 60);
    assert.equal(opener.items[opener.winnerIndex].isWinner, true);
    assert.equal(opener.items[opener.winnerIndex].name.en, "Exact");
    // A different result produces a different surrounding reel.
    assert.notDeepEqual(buildRoulette({ ...hint, itemKey: "circle" }).items, opener.items);
  });

  await t.test("a room code never overwrites a live room", async () => {
    const { createRoom } = await import("../src/server-logic/transitions");
    const { saveRoom, getRoom, deleteRoom } = await import("../src/server-logic/store");
    const first = createRoom("First");
    saveRoom(first.room);
    // Create many rooms; none may reuse a code that is already stored.
    const codes = new Set<string>([first.room.code]);
    for (let i = 0; i < 50; i++) {
      const next = createRoom("N" + i);
      assert.ok(!codes.has(next.room.code), "a live code must not be reused");
      codes.add(next.room.code);
      saveRoom(next.room);
    }
    // The original room is still intact.
    assert.ok(getRoom(first.room.code));
    assert.equal(getRoom(first.room.code)!.players[0].name, "First");
    for (const code of codes) deleteRoom(code);
  });

  await t.test("buildRoulette excludes FREEZE when allowFreeze is false", async () => {
    const { buildRoulette } = await import("../src/shared/caseRoulette");
    const hint = {
      itemKey: "circle-250",
      tierKey: "COVERT",
      tierName: { ru: "Красное", en: "Covert" },
      tierColor: "#eb4b4b",
      itemName: { ru: "Круг 250 км", en: "250km Circle" },
      hintTitle: { ru: "Круг 250 км", en: "250km Circle" },
      hintValue: { ru: "250 км", en: "250 km" },
    };
    const reel = buildRoulette(hint, { allowFreeze: false });
    assert.equal(
      reel.items.some((item) => item.name.en === "FREEZE"),
      false,
    );
  });

  await t.test("applyFreeze skips the hider and already-guessed players and targets the score leader in classic", async () => {
    const {
      addPlayer,
      applyFreeze,
      createRoom,
    } = await import("../src/server-logic/transitions");
    const { room, player: hider } = createRoom("Hider");
    const b = addPlayer(room, "Caster", "fox");
    const c = addPlayer(room, "AlreadyGuessed", "cat");
    const d = addPlayer(room, "Leader", "lion");
    const e = addPlayer(room, "Trailer", "panda");
    assert.ok(b.ok && c.ok && d.ok && e.ok);
    if (!b.ok || !c.ok || !d.ok || !e.ok) return;

    room.phase = "finding";
    room.mode = "multiplayer";
    room.order = [hider.id, b.player.id, c.player.id, d.player.id, e.player.id];
    room.currentRound = 0;
    hider.totalScore = 9999;
    c.player.totalScore = 8000;
    c.player.guesses[hider.id] = { lat: 0, lng: 0, distanceKm: 10, points: 4500 };
    d.player.totalScore = 4000;
    e.player.totalScore = 1000;

    const frozen = applyFreeze(room, b.player.id);
    assert.equal(frozen?.id, d.player.id);
  });

  await t.test("3-player HP streams live views to watchers and sorts results descending by points", async () => {
    const {
      addPlayer,
      createRoom,
      recordLiveView,
      recordSoloGuess,
      scoreSoloRound,
      startGame,
    } = await import("../src/server-logic/transitions");
    const { projectFor } = await import("../src/server-logic/projection");

    const { room, player: a } = createRoom("Alice", { gameMode: "hp" });
    const b = addPlayer(room, "Bob", "fox");
    const c = addPlayer(room, "Cara", "cat");
    assert.ok(b.ok && c.ok);
    if (!b.ok || !c.ok) return;

    assert.equal(startGame(room), true);
    assert.equal(room.mode, "hp");

    // Alice locks in a far guess and becomes a watcher; Bob and Cara still hunt.
    const target = room.targets[0];
    assert.equal(recordSoloGuess(room, a.id, { lat: -target.lat, lng: 0 }), true);
    assert.equal(
      recordLiveView(room, b.player.id, {
        panoId: target.panoId,
        heading: 120,
        pitch: 5,
        zoom: 1,
      }),
      true,
    );

    // Alice (watcher) receives Bob's live camera; Bob (still hunting) sees none.
    const aliceView = projectFor(room, a.id);
    const bobView = projectFor(room, b.player.id);
    assert.equal(aliceView.liveViews.length, 1);
    assert.equal(aliceView.liveViews[0].playerId, b.player.id);
    assert.equal(aliceView.liveViews[0].heading, 120);
    assert.equal(bobView.liveViews.length, 0);

    // Bob guesses medium, Cara guesses exact -> results must be sorted Cara, Bob, Alice.
    assert.equal(recordSoloGuess(room, b.player.id, { lat: target.lat + 2, lng: target.lng }), true);
    assert.equal(recordSoloGuess(room, c.player.id, { lat: target.lat, lng: target.lng }), true);
    assert.equal(scoreSoloRound(room, c.player.id), true);

    const resState = projectFor(room, a.id);
    assert.ok(resState.result);
    assert.deepEqual(
      resState.result.guesses.map((g) => g.playerId),
      [c.player.id, b.player.id, a.id],
    );
  });

  await t.test("classic hider projection includes yourSpot.panoId for demo fallback", async () => {
    const {
      addPlayer,
      createRoom,
      recordHide,
      startFinding,
      startGame,
    } = await import("../src/server-logic/transitions");
    const { projectFor } = await import("../src/server-logic/projection");

    const { room, player: a } = createRoom("Host");
    const b = addPlayer(room, "B", "fox");
    const c = addPlayer(room, "C", "cat");
    assert.ok(b.ok && c.ok);
    if (!b.ok || !c.ok) return;

    assert.equal(startGame(room), true);
    recordHide(room, a.id, { lat: 48.85, lng: 2.35, panoId: "pano-a" });
    recordHide(room, b.player.id, { lat: 40.71, lng: -74.0, panoId: "pano-b" });
    recordHide(room, c.player.id, { lat: 35.68, lng: 139.69, panoId: "pano-c" });
    assert.equal(startFinding(room), true);

    const targetId = room.order[0];
    const targetProjection = projectFor(room, targetId);
    assert.equal(targetProjection.youAreTarget, true);
    assert.ok(targetProjection.yourSpot?.panoId);
  });

  await t.test("spells reset on rematch/returnToLobby, freeze clears on score, and spectators cannot vote-kick", async () => {
    const {
      addPlayer,
      applyFreeze,
      createRoom,
      finishGame,
      rematch,
      removePlayer,
      roundTurnKey,
      scoreSoloRound,
      recordSoloGuess,
      startGame,
      voteKick,
    } = await import("../src/server-logic/transitions");
    const { room, player: a } = createRoom("Host", { gameMode: "hp" });
    const b = addPlayer(room, "B", "fox");
    assert.ok(b.ok);
    if (!b.ok) return;

    assert.equal(startGame(room), true);
    a.spells.arrow = 2;
    a.spells.freeze = 1;
    assert.ok(applyFreeze(room, a.id));
    assert.ok(b.player.frozenUntil);

    // Spectator joining mid-game cannot vote-kick.
    const spec = addPlayer(room, "Spec", "cat");
    assert.ok(spec.ok && spec.player.spectator);
    if (!spec.ok) return;
    assert.equal(voteKick(room, spec.player.id, b.player.id), null);

    // Scoring clears active freeze.
    b.player.frozenUntil = null;
    recordSoloGuess(room, a.id, { lat: 0, lng: 0 });
    recordSoloGuess(room, b.player.id, { lat: 10, lng: 10 });
    b.player.frozenUntil = Date.now() + 20_000;
    assert.equal(scoreSoloRound(room, a.id), true);
    assert.equal(b.player.frozenUntil, null);

    // Rematch resets spells so they never leak across games.
    finishGame(room);
    assert.equal(rematch(room), true);
    assert.equal(a.spells.arrow, 0);
    assert.equal(a.spells.freeze, 0);

    // Target departure in classic bumps roundTurnKey so new turn resets state.
    room.mode = "multiplayer";
    room.phase = "finding";
    room.order = [a.id, b.player.id, spec.player.id];
    room.currentRound = 0;
    const beforeKey = roundTurnKey(room);
    removePlayer(room, a.id);
    assert.notEqual(roundTurnKey(room), beforeKey);
  });

  await t.test("HP non-guessers take missed-round damage on timeout, ties are symmetric, and offline lobby seats become spectators", async () => {
    const {
      addPlayer,
      createRoom,
      HP_MAX_ROUNDS,
      recordSoloGuess,
      scoreSoloRound,
      startGame,
      tickPhase,
      voteKick,
    } = await import("../src/server-logic/transitions");
    const { projectFor } = await import("../src/server-logic/projection");

    // 1. Offline lobby seat can be vote-kicked or demoted to spectator on start.
    const lobbyRoom = createRoom("Host");
    const offline = addPlayer(lobbyRoom.room, "Offline", "fox");
    assert.ok(offline.ok);
    if (!offline.ok) return;
    offline.player.connected = false;
    assert.ok(voteKick(lobbyRoom.room, lobbyRoom.player.id, offline.player.id)?.kicked);

    const soloWithGhost = createRoom("SoloHost");
    const ghost = addPlayer(soloWithGhost.room, "Ghost", "cat");
    assert.ok(ghost.ok);
    if (!ghost.ok) return;
    ghost.player.connected = false;
    assert.equal(startGame(soloWithGhost.room), true);
    assert.equal(soloWithGhost.room.mode, "solo");
    assert.equal(ghost.player.spectator, true);

    // 2. AFK player in HP mode takes full damage when timer expires.
    const hpCreated = createRoom("Alice", { gameMode: "hp" });
    const bob = addPlayer(hpCreated.room, "Bob", "fox");
    assert.ok(bob.ok);
    if (!bob.ok) return;
    assert.equal(startGame(hpCreated.room), true);
    assert.equal(projectFor(hpCreated.room, hpCreated.player.id).totalRounds, HP_MAX_ROUNDS);

    const target = hpCreated.room.targets[0];
    recordSoloGuess(hpCreated.room, hpCreated.player.id, { lat: target.lat, lng: target.lng });
    hpCreated.room.deadlineAt = Date.now() - 1;
    assert.equal(tickPhase(hpCreated.room, Date.now()), true);
    assert.equal(hpCreated.player.hp, 10000);
    assert.ok(bob.player.hp < 10000, "AFK opponent must lose HP on timeout");

    // 3. Exact tie in HP mode boosts both players equally and deals 0 damage.
    const tieRoom = createRoom("P1", { gameMode: "hp" });
    const p2 = addPlayer(tieRoom.room, "P2", "fox");
    assert.ok(p2.ok);
    if (!p2.ok) return;
    assert.equal(startGame(tieRoom.room), true);
    const t0 = tieRoom.room.targets[0];
    recordSoloGuess(tieRoom.room, tieRoom.player.id, { lat: t0.lat, lng: t0.lng });
    recordSoloGuess(tieRoom.room, p2.player.id, { lat: t0.lat, lng: t0.lng });
    assert.equal(scoreSoloRound(tieRoom.room, tieRoom.player.id), true);
    assert.equal(tieRoom.player.hp, 10000);
    assert.equal(p2.player.hp, 10000);
    assert.equal(tieRoom.player.guessMultiplier, 1.5);
    assert.equal(p2.player.guessMultiplier, 1.5);
  });

  await t.test("Taiwan boundary resolves real polygon and antimeridian spatial index wraps across 180°", async () => {
    const { getNearestLocation } = await import("../src/server-logic/locations");

    // Taiwan (ISO CN-TW in countries.geojson) must resolve its island polygon,
    // accepting Taipei while rejecting mainland China across the strait.
    assert.equal(isInsideRegion("country:TW", 25.03, 121.56), true);
    assert.equal(isInsideRegion("country:TW", 24.9, 118.6), false);

    // Fiji crosses the 180° antimeridian: bounds wrap (west > east) and
    // getNearestLocation at +179.98° finds -179.95° (~7.5 km) instead of +177.4° (~295 km).
    const fjBounds = getPoolBounds("country:FJ");
    assert.ok(fjBounds && fjBounds.west > fjBounds.east, "antimeridian bounds should wrap");
    const nearest = getNearestLocation(-16.8, 179.98, "country:FJ");
    assert.equal(nearest?.panoId, "fj-east");
  });

  await t.test("classic player reconnecting after hiding is counted as an active guesser", async () => {
    const {
      addPlayer,
      allGuessed,
      createRoom,
      recordGuess,
      recordHide,
      startFinding,
      startGame,
    } = await import("../src/server-logic/transitions");
    const { projectFor } = await import("../src/server-logic/projection");

    const { room, player: a } = createRoom("Alice");
    const b = addPlayer(room, "Bob", "fox");
    const c = addPlayer(room, "Cara", "cat");
    assert.ok(b.ok && c.ok);
    if (!b.ok || !c.ok) return;

    startGame(room);
    // Cara drops during hiding; Alice and Bob hide and advance to finding.
    c.player.connected = false;
    recordHide(room, a.id, { lat: 48.85, lng: 2.35, panoId: "pano-a" });
    recordHide(room, b.player.id, { lat: 40.71, lng: -74.0, panoId: "pano-b" });
    assert.equal(startFinding(room), true);
    assert.equal(room.order.includes(c.player.id), false);

    // Cara reconnects during finding: she must be counted in expectedGuessers
    // so the other hunter locking in does not cut her off early.
    c.player.connected = true;
    const targetId = room.order[0];
    const otherHider = room.players.find((p) => p.id !== targetId && p.id !== c.player.id)!;
    assert.equal(recordGuess(room, otherHider.id, { lat: 10, lng: 10 }), true);
    assert.equal(allGuessed(room), false, "reconnected Cara still needs to guess");

    const projected = projectFor(room, c.player.id);
    assert.equal(projected.expectedGuessers, 2);
    assert.equal(projected.guessedCount, 1);

    assert.equal(recordGuess(room, c.player.id, { lat: 12, lng: 12 }), true);
    assert.equal(allGuessed(room), true);
  });

  await t.test("HP freeze is <15s, frozen livePin still auto-scores on timeout, and disconnected locked guessers still deal damage", async () => {
    const {
      addPlayer,
      applyFreeze,
      createRoom,
      recordLivePin,
      recordSoloGuess,
      startGame,
      tickPhase,
    } = await import("../src/server-logic/transitions");
    const { HP_FREEZE_DURATION_MS } = await import("../src/shared/spells");

    const { room, player: a } = createRoom("Alice", { gameMode: "hp" });
    const b = addPlayer(room, "Bob", "fox");
    assert.ok(b.ok);
    if (!b.ok) return;
    startGame(room);

    // Bob places a pin, then Alice freezes Bob.
    const target = room.targets[0];
    assert.equal(recordLivePin(room, b.player.id, { lat: 0, lng: 0 }), true);
    const now = Date.now();
    const frozen = applyFreeze(room, a.id);
    assert.equal(frozen?.id, b.player.id);
    assert.ok(
      b.player.frozenUntil! - now <= HP_FREEZE_DURATION_MS + 250,
      "HP freeze must use the shorter HP duration",
    );

    // Alice locks an exact 5k guess and then loses connection before the clock expires.
    assert.equal(recordSoloGuess(room, a.id, { lat: target.lat, lng: target.lng }), true);
    a.connected = false;
    room.deadlineAt = Date.now() - 1;

    // Timer expiry auto-confirms Bob's pre-placed livePin despite freeze AND
    // scores disconnected Alice's 5k guess so Bob takes proper damage.
    assert.equal(tickPhase(room, Date.now()), true);
    assert.equal(room.phase, "results");
    assert.ok(a.totalScore >= 4990, "disconnected locked guesser must still be scored");
    assert.ok(b.player.guesses["solo-0"], "frozen player's livePin must auto-score on timeout");
    assert.ok(b.player.hp < 10000, "top score from disconnected guesser must deal HP damage");
  });

  await t.test("vote-kick ignores disconnected voters and kickedPlayerKeys blocks rejoining", async () => {
    const {
      addPlayer,
      createRoom,
      kickTally,
      voteKick,
    } = await import("../src/server-logic/transitions");

    const { room, player: host } = createRoom("Host", undefined, undefined, "k-host");
    const b = addPlayer(room, "B", "fox", "k-b");
    const c = addPlayer(room, "C", "cat", "k-c");
    const d = addPlayer(room, "D", "lion", "k-d");
    assert.ok(b.ok && c.ok && d.ok);
    if (!b.ok || !c.ok || !d.ok) return;

    // Non-host B votes against D (1 of 2 needed), then B disconnects -> tally drops to 0.
    const firstVote = voteKick(room, b.player.id, d.player.id);
    assert.equal(firstVote?.kicked, false);
    b.player.connected = false;
    assert.equal(kickTally(room, d.player.id), 0);

    // Host kicks D (host vote = 2) and room records D's playerKey in kickedPlayerKeys.
    const hostVote = voteKick(room, host.id, d.player.id);
    assert.equal(hostVote?.kicked, true);
    room.kickedPlayerKeys = ["k-d"];
    const rejoin = addPlayer(room, "D-back", "panda", "k-d");
    assert.deepEqual(rejoin, { ok: false, error: "kicked" });
  });

  await t.test("history ignores cheat games, gives tied winners rank 1, and buildRoulette respects enabledTiers", async () => {
    const { buildRoulette } = await import("../src/shared/caseRoulette");
    const {
      addPlayer,
      createRoom,
      finishGame,
      recordGuess,
      recordHide,
      scoreRound,
      nextRound,
      startFinding,
      startGame,
    } = await import("../src/server-logic/transitions");
    const { getPlayerStats, resetHistoryForTests } = await import("../src/server-logic/history");

    resetHistoryForTests();

    // 1. Cheat-enabled game must not pollute leaderboard / stats.
    const cheatCreated = createRoom("Cheater", { cheatsEnabled: true, multiplayerCycles: 1 }, undefined, "cheat-a");
    const cheatB = addPlayer(cheatCreated.room, "CheatB", "fox", "cheat-b");
    assert.ok(cheatB.ok);
    if (!cheatB.ok) return;
    startGame(cheatCreated.room);
    recordHide(cheatCreated.room, cheatCreated.player.id, { lat: 10, lng: 10, panoId: "ca" });
    recordHide(cheatCreated.room, cheatB.player.id, { lat: 10, lng: 10, panoId: "cb" });
    startFinding(cheatCreated.room);
    for (let r = 0; r < 2; r++) {
      const tid = cheatCreated.room.order[cheatCreated.room.currentRound];
      for (const p of cheatCreated.room.players) {
        if (p.id !== tid) recordGuess(cheatCreated.room, p.id, { lat: 10, lng: 10 });
      }
      scoreRound(cheatCreated.room);
      nextRound(cheatCreated.room);
    }
    assert.equal(cheatCreated.room.phase, "finished");
    assert.equal(getPlayerStats("cheat-a").games, 0);

    // 2. Legitimate tied game awards a win to BOTH tied top scorers.
    const tieCreated = createRoom("TieA", { multiplayerCycles: 1 }, undefined, "tie-a");
    const tieB = addPlayer(tieCreated.room, "TieB", "fox", "tie-b");
    assert.ok(tieB.ok);
    if (!tieB.ok) return;
    startGame(tieCreated.room);
    recordHide(tieCreated.room, tieCreated.player.id, { lat: 20, lng: 20, panoId: "ta" });
    recordHide(tieCreated.room, tieB.player.id, { lat: 20, lng: 20, panoId: "tb" });
    startFinding(tieCreated.room);
    for (let r = 0; r < 2; r++) {
      const tid = tieCreated.room.order[tieCreated.room.currentRound];
      for (const p of tieCreated.room.players) {
        if (p.id !== tid) recordGuess(tieCreated.room, p.id, { lat: 20, lng: 20 });
      }
      scoreRound(tieCreated.room);
      nextRound(tieCreated.room);
    }
    finishGame(tieCreated.room);
    assert.equal(getPlayerStats("tie-a").wins, 1);
    assert.equal(getPlayerStats("tie-b").wins, 1);

    // 3. Roulette decoy items respect enabledTiers filter.
    const reel = buildRoulette(
      {
        itemKey: "spell-reroll",
        tierKey: "SPECIAL",
        tierName: { ru: "Золото", en: "Special" },
        tierColor: "#ffd700",
        itemName: { ru: "РЕРОЛЛ", en: "REROLL" },
        hintTitle: { ru: "Заклинание", en: "Spell" },
        hintValue: { ru: "Реролл", en: "Reroll" },
      },
      { enabledTiers: ["SPECIAL"] },
    );
    assert.ok(reel.items.every((item) => item.color === "#ffd700"));
  });
});
