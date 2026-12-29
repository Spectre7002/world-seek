"use client";

import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  Dices,
  Eye,
  Lock,
  Package,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import type {
  LatLng,
  LiveView,
  PublicPlayer,
  PublicState,
  SpellEffect,
} from "@/shared/types";
import { emojiUrl } from "@/shared/emojis";
import MapPicker, { type MapMarker } from "./MapPicker";
import StreetView, { type StreetViewCam } from "./StreetView";
import Timer from "./Timer";
import FloatingMap from "./FloatingMap";
import WaitingBar from "./WaitingBar";
import SpellBar from "./SpellBar";
import { useLanguage } from "@/lib/language";
import { useDialog } from "@/lib/useDialog";
import { totalSpells, type SpellId } from "@/shared/spells";
import { buildRoulette } from "@/shared/caseRoulette";

interface Props {
  state: PublicState;
  onGuess: (at: LatLng) => void;
  onPreview: (at: LatLng) => void;
  onView: (view: StreetViewCam) => void;
  onOpenCase: () => Promise<{ ok: boolean; hint?: any }>;
  onCaseOpened?: (hint: any) => void;
  onShareCaseHint?: (hint: any) => void;
  /**
   * Spend one spell from the server-owned inventory. Resolves with the new
   * case hint when the spell was a REROLL, or the server-evaluated SpellEffect
   * for map spells.
   */
  onSpellConsumed: (
    spell: SpellId,
    at?: LatLng,
    radiusMeters?: number,
  ) => Promise<{ ok: boolean; hint?: any; effect?: SpellEffect }>;
  /** Cheat-menu helper: grant one of each spell. */
  onSpellsGranted: () => void;
}

const PREVIEW_THROTTLE_MS = 100;
const TENTATIVE_OPACITY = 0.4;

function PlayerBar({ player, state, side }: { player: PublicPlayer; state: PublicState; side: "left" | "right" }) {
  const { t } = useLanguage();
  const percent = Math.max(0, Math.min(100, (player.hp / 10000) * 100));
  const mult = player.guessMultiplier ?? 1;
  const [pulse, setPulse] = useState(false);
  const prevMult = useRef(mult);

  useEffect(() => {
    if (mult !== prevMult.current) {
      prevMult.current = mult;
      setPulse(true);
      const timer = setTimeout(() => setPulse(false), 500);
      return () => clearTimeout(timer);
    }
  }, [mult]);

  const multText = mult % 1 === 0 ? mult.toString() : mult.toFixed(1);

  return (
    <div className={`hp-battle-player hp-battle-player--${side}`}>
      <div className="hp-battle-avatar-wrapper">
        <img className="emoji-img" src={emojiUrl(player.emoji)} alt="" />
      </div>
      <div className="hp-battle-main">
        <div className="hp-battle-track-wrapper">
          {side === "right" && (
            <div className={`hp-battle-mult${pulse ? " is-pulsing" : ""}`}>
              x{multText}
            </div>
          )}
          <div className="hp-battle-track">
            <div
              className="hp-battle-fill"
              style={{
                width: `${percent}%`,
                backgroundColor: percent > 25 ? undefined : "var(--danger)",
              }}
            />
            <span className="hp-battle-val">{player.hp.toLocaleString()}</span>
          </div>
          {side === "left" && (
            <div className={`hp-battle-mult${pulse ? " is-pulsing" : ""}`}>
              x{multText}
            </div>
          )}
        </div>
        <div className="hp-battle-name">
          <strong>{player.name}</strong>
          {player.id === state.youId && <span className="badge">{t("you")}</span>}
        </div>
      </div>
    </div>
  );
}

function HpBattleHud({ state }: { state: PublicState }) {
  // Spectators have no seat and sit at a full 10,000 HP, so they must never be
  // picked as the duel opponent — otherwise a 2-player match with one watcher
  // shows the watcher's health instead of the real rival's.
  const seated = state.players.filter((player) => !player.spectator);
  const me = seated.find((player) => player.id === state.youId);
  const opponent = seated.find((player) => player.id !== state.youId);

  if (!me || !opponent) return null;

  return (
    <div className="hp-battle-hud" aria-label="Health">
      <PlayerBar player={me} state={state} side="left" />
      <PlayerBar player={opponent} state={state} side="right" />
    </div>
  );
}

/**
 * Compact HP board for HP matches with 3+ players. The duel HUD above only
 * knows how to show one opponent, so it is used for exactly two players; every
 * larger match gets this ranked list instead. Damage is shown as a floating
 * delta so a hit is visible even when the bar barely moves.
 */
function HpRoster({
  state,
  variant = "guess",
}: {
  state: PublicState;
  variant?: "guess" | "watch";
}) {
  const { t } = useLanguage();
  const prevHp = useRef<Map<string, number>>(new Map());
  const [deltas, setDeltas] = useState<Record<string, number>>({});

  // Spectators never played, so they have no health to show.
  const ranked = useMemo(
    () =>
      state.players
        .filter((p) => !p.spectator)
        .sort(
          (a, b) => b.hp - a.hp || (b.guessMultiplier ?? 1) - (a.guessMultiplier ?? 1),
        ),
    [state.players],
  );

  useEffect(() => {
    const next: Record<string, number> = {};
    let changed = false;
    for (const p of state.players) {
      const before = prevHp.current.get(p.id);
      if (before !== undefined && before > p.hp) {
        next[p.id] = before - p.hp;
        changed = true;
      }
      prevHp.current.set(p.id, p.hp);
    }
    if (!changed) return;
    setDeltas(next);
    const timer = setTimeout(() => setDeltas({}), 1200);
    return () => clearTimeout(timer);
  }, [state.players]);

  return (
    <div
      className={`hp-roster${variant === "watch" ? " hp-roster--watch" : ""}`}
      aria-label={t("Health")}
    >
      {ranked.map((p) => {
        const percent = Math.max(0, Math.min(100, (p.hp / 10000) * 100));
        const mult = p.guessMultiplier ?? 1;
        const multText = mult % 1 === 0 ? mult.toString() : mult.toFixed(1);
        const isMe = p.id === state.youId;
        const delta = deltas[p.id];
        return (
          <div
            key={p.id}
            className={`hp-roster-row${isMe ? " is-me" : ""}${
              p.hp <= 0 ? " is-out" : ""
            }${p.connected ? "" : " is-off"}`}
          >
            <span className="hp-roster-avatar">
              <img className="emoji-img" src={emojiUrl(p.emoji)} alt="" />
            </span>
            <div className="hp-roster-body">
              <div className="hp-roster-top">
                <span className="hp-roster-name">
                  {p.name}
                  {isMe && <span className="badge">{t("you")}</span>}
                </span>
                <span className="hp-roster-mult">x{multText}</span>
              </div>
              <div className="hp-roster-track">
                <div
                  className="hp-roster-fill"
                  style={{
                    width: `${percent}%`,
                    backgroundColor: percent > 25 ? undefined : "var(--danger)",
                  }}
                />
                <span className="hp-roster-val">{p.hp.toLocaleString()}</span>
              </div>
            </div>
            {delta ? (
              <span className="hp-roster-delta">-{delta.toLocaleString()}</span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Picks the HP layout for the current match: the side-by-side duel HUD for two
 * players, the ranked roster for three or more. Renders nothing outside HP mode
 * or when fewer than two players are connected.
 *
 * `variant` only affects the roster: the watch view already uses the bottom-left
 * corner for its hunter roster, so the HP board moves to the top-right there.
 */
function HpHealthHud({
  state,
  variant = "guess",
}: {
  state: PublicState;
  variant?: "guess" | "watch";
}) {
  if (state.settings.gameMode !== "hp") return null;
  // Spectators have no seat and no health of their own, so they must not show
  // up in the HP board (they would appear at a full 10,000 HP).
  const connected = state.players.filter((p) => p.connected && !p.spectator);
  if (connected.length < 2) return null;
  if (connected.length === 2) return <HpBattleHud state={state} />;
  return <HpRoster state={state} variant={variant} />;
}

// Live demo / watch view for hider, already-guessed players, and spectators.
function WatchView({
  roundLabel,
  title,
  emptyHint,
  markers,
  views,
  current,
  total,
  players,
  excludePlayerId,
  state,
  hasDuelHud,
}: {
  roundLabel: string;
  title: string;
  emptyHint: string;
  markers: MapMarker[];
  views: LiveView[];
  current: number;
  total: number;
  players: PublicPlayer[];
  excludePlayerId?: string;
  state: PublicState;
  hasDuelHud: boolean;
}) {
  const { language, t } = useLanguage();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [watchRoulette, setWatchRoulette] = useState(false);
  const [watchedCaseHint, setWatchedCaseHint] = useState<any>(null);
  const seenCaseSigRef = useRef<string | null>(null);

  // Exclude spectators, disconnected players, the round target, and yourself.
  const availableHunters = useMemo(
    () =>
      players.filter(
        (p) =>
          !p.spectator &&
          p.connected &&
          p.id !== excludePlayerId &&
          p.id !== state.youId,
      ),
    [players, excludePlayerId, state.youId],
  );

  const guessedIds = useMemo(() => {
    const set = new Set<string>();
    for (const lp of state.livePins) {
      if (lp.confirmed) set.add(lp.playerId);
    }
    if (state.result) {
      for (const g of state.result.guesses) set.add(g.playerId);
    }
    return set;
  }, [state.livePins, state.result]);

  const liveViewIds = useMemo(
    () => new Set(views.map((v) => v.playerId)),
    [views],
  );

  useEffect(() => {
    // Prefer an active (not-yet-guessed) hunter with a live camera feed,
    // falling back to any active hunter, then any available hunter.
    const pickBest = () => {
      const activeWithView = availableHunters.find(
        (h) => !guessedIds.has(h.id) && liveViewIds.has(h.id),
      );
      if (activeWithView) return activeWithView.id;
      const anyActive = availableHunters.find((h) => !guessedIds.has(h.id));
      if (anyActive) return anyActive.id;
      return availableHunters[0]?.id ?? null;
    };

    if (!activeId) {
      const best = pickBest();
      if (best) setActiveId(best);
      return;
    }

    const stillPresent = availableHunters.some((h) => h.id === activeId);
    if (!stillPresent) {
      setActiveId(pickBest());
      return;
    }

    // If the currently watched hunter just locked in their guess and someone
    // else is still hunting, automatically switch to the next active hunter.
    if (guessedIds.has(activeId)) {
      const nextActive = availableHunters.find(
        (h) => !guessedIds.has(h.id) && liveViewIds.has(h.id),
      ) ?? availableHunters.find((h) => !guessedIds.has(h.id));
      if (nextActive) setActiveId(nextActive.id);
    }
  }, [activeId, availableHunters, guessedIds, liveViewIds]);

  // Reset watched case state when a new round/turn begins.
  useEffect(() => {
    setWatchRoulette(false);
    setWatchedCaseHint(null);
    seenCaseSigRef.current = null;
  }, [state.roundKey]);

  const activeView = views.find((v) => v.playerId === activeId);

  const fallbackView = useMemo(() => {
    if (state.currentTarget?.panoId) {
      return {
        panoId: state.currentTarget.panoId,
        heading: state.currentTarget.heading || 0,
        pitch: state.currentTarget.pitch || 0,
        zoom: 1,
      };
    }
    if (state.yourSpot?.panoId) {
      return {
        panoId: state.yourSpot.panoId,
        heading: 0,
        pitch: 0,
        zoom: 1,
      };
    }
    return null;
  }, [state.currentTarget, state.yourSpot]);

  const viewToRender = activeView || fallbackView;

  // Deduplicate liveCase across state broadcasts so the 5s roulette plays only
  // once per opened or rerolled case instead of re-triggering on every update.
  useEffect(() => {
    if (!state.liveCase) return;
    const sig = `${state.roundKey}:${state.liveCase.playerId}:${state.liveCase.hint.itemKey}`;
    if (seenCaseSigRef.current === sig) return;
    seenCaseSigRef.current = sig;

    const hintToReveal = state.liveCase.hint;
    setWatchRoulette(true);
    setWatchedCaseHint(null);
    const timer = window.setTimeout(() => {
      setWatchRoulette(false);
      setWatchedCaseHint(hintToReveal ?? null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [state.liveCase, state.roundKey]);

  const allowWatchFreeze = state.serverPickedLocation
    ? state.players.filter((p) => !p.spectator && p.connected).length >= 2
    : state.players.filter((p) => !p.spectator && p.connected).length >= 3;

  const watchedRoulette = useMemo(
    () =>
      state.liveCase
        ? buildRoulette(state.liveCase.hint, {
            allowFreeze: allowWatchFreeze,
            enabledTiers: state.settings.caseTiers,
          })
        : null,
    [state.liveCase, allowWatchFreeze, state.settings.caseTiers],
  );

  const findingTime = state.settings.findingTimeLimit || 0;

  return (
    <div className="full-bleed">
      <div className={`round-play${hasDuelHud ? " has-duel-hud" : ""}`}>
        <div className="round-streetview watch-view">
          <div className="watch-panel" role="status">
            <div className="watch-panel-head">
              <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
                <strong>
                  <Eye size={15} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--accent)" }} />
                  <span>{title}</span>
                </strong>
                <span className="mono muted" style={{ fontSize: 11 }}>
                  {roundLabel}
                </span>
              </div>
              <span className="watch-panel-sub">{emptyHint}</span>
            </div>

            {availableHunters.length > 0 && (
              <div className="watch-panel-list">
                <div className="roster-head">
                  <span>{t("Watching")}</span>
                  <span className="roster-count">
                    {current}/{total}
                  </span>
                </div>
                <div className="roster-list">
                  {availableHunters.map((p) => {
                    const isWatching = activeId === p.id;
                    const hasGuessed = guessedIds.has(p.id);
                    const isLive = !hasGuessed && liveViewIds.has(p.id);

                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`ghost roster-player${isWatching ? " is-selected" : ""}`}
                        onClick={() => setActiveId(p.id)}
                        style={{ width: "100%", justifyContent: "flex-start" }}
                      >
                        <span className="roster-avatar" aria-hidden="true">
                          <img className="emoji-img" src={emojiUrl(p.emoji)} alt="" />
                        </span>
                        <span className="roster-name">{p.name}</span>
                        <span className="roster-status row" style={{ gap: 6 }}>
                          {isLive && <span className="watch-live-dot" aria-hidden="true" />}
                          <span>
                            {hasGuessed
                              ? t("guessed")
                              : isWatching
                                ? t("Live")
                                : t("searching…")}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {viewToRender ? (
            <StreetView
              key={`watch-${state.roundKey}`}
              mode="pano"
              panoId={viewToRender.panoId}
              follow={viewToRender}
              interactive={false}
            />
          ) : (
            <div className="hiding-preview-prompt">
              {availableHunters.length > 0
                ? t("Loading hunter's Street View…")
                : emptyHint}
            </div>
          )}

          {watchRoulette && (
            <div className="roulette-overlay">
              <div className="roulette-window">
                <div className="roulette-pointer" aria-hidden="true" />
                <div
                  className="roulette-strip"
                  style={{
                    animationDuration: "5s",
                    ["--roulette-stop-index" as string]: watchedRoulette?.winnerIndex ?? 45,
                    ["--roulette-stop-offset" as string]: `${watchedRoulette?.stopOffset ?? 0}px`,
                  }}
                >
                  {(watchedRoulette?.items ?? []).map((item, index) => (
                    <div
                      key={index}
                      className={`roulette-card${item.isWinner ? " winner" : ""}`}
                      style={{ borderBottom: `3px solid ${item.color}` }}
                    >
                      <span style={{ color: item.color }}>
                        {item.name[language] || item.name.en}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {(findingTime > 0 || state.deadlineAt != null) && (
          <div className="round-hud">
            <Timer seconds={findingTime} deadlineAt={state.deadlineAt} />
          </div>
        )}

        <FloatingMap title={t("Guesses")} className="watch-map-window">
          <MapPicker markers={markers} fitToContent={false} caseHint={watchedCaseHint} />
        </FloatingMap>
      </div>

      <div className="overlay-bar">
        <WaitingBar label={t("Guesses in") || "Guesses in"} current={current} total={total} />
      </div>
    </div>
  );
}

export default function FindingPhase(props: Props) {
  const { language, t } = useLanguage();
  const lang = language;
  const state = props.state;
  const onGuess = props.onGuess;
  const onPreview = props.onPreview;
  const onView = props.onView;

  const [guess, setGuess] = useState<LatLng | null>(null);
  const [blackoutInfo, setBlackoutInfo] = useState<{
    phase: "idle" | "loading" | "visible" | "blackout";
    remainingMs: number;
  }>({ phase: "idle", remainingMs: 0 });
  const roundLabel = state.settings.gameMode === "hp"
    ? t("Round") + " " + (state.currentRound + 1)
    : t("Round") + " " + (state.currentRound + 1) + " " + t("of") + " " + state.totalRounds;

  const [caseHint, setCaseHint] = useState<any>(() => state.yourCaseHint ?? null);
  const [rouletteActive, setRouletteActive] = useState(false);
  const [rouletteItems, setRouletteItems] = useState<any[]>([]);
  const [rouletteWinnerIndex, setRouletteWinnerIndex] = useState(45);
  const [rouletteStopOffset, setRouletteStopOffset] = useState(0);
  const [winModalHint, setWinModalHint] = useState<any>(null);
  const [activeSpell, setActiveSpell] = useState<SpellId | null>(null);

  const [showCheatMenu, setShowCheatMenu] = useState(false);
  const [cheatType, setCheatType] = useState<"circle" | "lat" | "lng" | "antipode" | "5k" | "outline_continent" | "outline_country">("circle");
  const [cheatValue, setCheatValue] = useState(500);
  // Escape-to-close + focus trap for the two case/cheat dialogs.
  const winModalRef = useDialog<HTMLDivElement>(() => setWinModalHint(null), Boolean(winModalHint));
  const cheatMenuRef = useDialog<HTMLDivElement>(() => setShowCheatMenu(false), showCheatMenu);

  const lastSent = useRef(0);
  const trailing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rouletteTimerRef = useRef<number | null>(null);
  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;
  const onCaseOpenedRef = useRef(props.onCaseOpened);
  onCaseOpenedRef.current = props.onCaseOpened;

  useEffect(
    () => () => {
      if (trailing.current) clearTimeout(trailing.current);
      if (rouletteTimerRef.current !== null) window.clearTimeout(rouletteTimerRef.current);
    },
    [],
  );

  // Keyed on roundKey, not currentRound: in classic multiplayer currentRound is
  // the cycle index and does not change between targets, so keying on it left
  // the previous target's case hint on screen and kept the case button hidden
  // for the rest of the cycle.
  useEffect(() => {
    if (rouletteTimerRef.current !== null) {
      window.clearTimeout(rouletteTimerRef.current);
      rouletteTimerRef.current = null;
    }
    setRouletteActive(false);
    setGuess(null);
    setCaseHint(state.yourCaseHint ?? null);
    setWinModalHint(null);
    setActiveSpell(null);
    onCaseOpenedRef.current?.(state.yourCaseHint ?? null);
    if (trailing.current) clearTimeout(trailing.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.roundKey]);

  // Restore an already-opened case after a page refresh or reconnect.
  useEffect(() => {
    if (state.yourCaseHint && !caseHint && !rouletteActive) {
      setCaseHint(state.yourCaseHint);
      onCaseOpenedRef.current?.(state.yourCaseHint);
    }
  }, [state.yourCaseHint, caseHint, rouletteActive]);

  const sendPreview = useCallback((at: LatLng) => {
    const wait = PREVIEW_THROTTLE_MS - (Date.now() - lastSent.current);
    if (wait <= 0) {
      lastSent.current = Date.now();
      onPreviewRef.current(at);
    } else {
      if (trailing.current) clearTimeout(trailing.current);
      trailing.current = setTimeout(() => {
        lastSent.current = Date.now();
        onPreviewRef.current(at);
      }, wait);
    }
  }, []);

  const connectedSeatedCount = state.players.filter(
    (p) => !p.spectator && p.connected,
  ).length;
  const allowFreeze = state.serverPickedLocation
    ? connectedSeatedCount >= 2
    : connectedSeatedCount >= 3;

  async function handleOpenCase() {
    if (rouletteActive || caseHint) return;

    let res: { ok: boolean; hint?: any } = { ok: false };
    try {
      res = await props.onOpenCase().catch(() => ({ ok: false }));
    } catch (error) {
      res = { ok: false };
    }

    if (res && res.ok && res.hint) {
      const roulette = buildRoulette(res.hint, {
        allowFreeze,
        enabledTiers: state.settings.caseTiers,
      });
      setRouletteItems(roulette.items);
      setRouletteWinnerIndex(roulette.winnerIndex);
      setRouletteStopOffset(roulette.stopOffset);
      setRouletteActive(true);

      if (rouletteTimerRef.current !== null) {
        window.clearTimeout(rouletteTimerRef.current);
      }
      const expectedRoundKey = state.roundKey;
      rouletteTimerRef.current = window.setTimeout(() => {
        rouletteTimerRef.current = null;
        if (expectedRoundKey !== state.roundKey) return;
        setCaseHint(res.hint);
        setWinModalHint(res.hint);
        onCaseOpenedRef.current?.(res.hint);
        setRouletteActive(false);
      }, 5000);
    }
  }

  const spellCount = totalSpells(state.yourSpells);

  const handleCastMapSpell = useCallback(
    async (
      id: SpellId,
      at: LatLng,
      radiusMeters?: number,
    ): Promise<SpellEffect | null> => {
      const res = await props
        .onSpellConsumed(id, at, radiusMeters)
        .catch(() => ({ ok: false as const }));
      if (!res || !res.ok || !("effect" in res) || !res.effect) return null;
      setActiveSpell(null);
      return res.effect;
    },
    [props],
  );

  // Server spells (freeze / reroll) are applied by the server. FREEZE only
  // needs the charge spent; REROLL returns the replacement hint, which has to
  // replace the local case hint or the player would keep seeing the old one.
  async function handleServerSpell(id: SpellId) {
    const res: { ok: boolean; hint?: any } = await props
      .onSpellConsumed(id)
      .catch(() => ({ ok: false }));
    if (!res || !res.ok) return;
    if (id === "reroll" && res.hint) {
      setCaseHint(res.hint);
      setWinModalHint(res.hint);
      props.onCaseOpened?.(res.hint);
    }
  }

  // FREEZE countdown. The server owns the deadline; this only renders it.
  const [frozenLeft, setFrozenLeft] = useState(0);
  useEffect(() => {
    const until = state.youFrozenUntil;
    if (!until) {
      setFrozenLeft(0);
      return;
    }
    const tick = () => setFrozenLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [state.youFrozenUntil]);
  const frozen = frozenLeft > 0;

  const tCheat = (ru: string, en: string) => language === "ru" ? ru : en;

  function applyCheat() {
    const coords = state.currentTarget?.realCoords;
    if (!coords) return;

    let hintData: any = {
      tierName: { ru: "ЧИТ", en: "CHEAT" },
      tierColor: "#ff3333",
      hintTitle: { ru: "Активирован чит", en: "Cheat Activated" },
      hintValue: { ru: "", en: "" }
    };

    if (cheatType === "circle") {
      const radiusMeters = Math.max(1000, cheatValue * 1000);
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * (radiusMeters * 0.7);
      const angular = r / 6_371_000;
      const lat1 = (coords.lat * Math.PI) / 180;
      const lng1 = (coords.lng * Math.PI) / 180;
      const sinLat2 =
        Math.sin(lat1) * Math.cos(angular) +
        Math.cos(lat1) * Math.sin(angular) * Math.cos(angle);
      const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
      const y = Math.sin(angle) * Math.sin(angular) * Math.cos(lat1);
      const x = Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2);
      const lng2 = lng1 + Math.atan2(y, x);
      const centerLat = Math.max(-90, Math.min(90, (lat2 * 180) / Math.PI));
      const centerLng = ((((lng2 * 180) / Math.PI) + 540) % 360) - 180;

      hintData.circle = { center: { lat: centerLat, lng: centerLng }, radiusMeters };
      hintData.hintValue = { ru: `Радиус ${cheatValue} км`, en: `Radius ${cheatValue} km` };
    } else if (cheatType === "lat" || cheatType === "lng") {
      const widthDegrees = Math.max(0.01, cheatValue);
      const offset = (Math.random() - 0.5) * (widthDegrees * 0.8);
      if (cheatType === "lat") {
        hintData.band = {
          min: Math.max(-90, coords.lat + offset - widthDegrees / 2),
          max: Math.min(90, coords.lat + offset + widthDegrees / 2),
          axis: "lat",
        };
        hintData.hintValue = { ru: `Полоса широты ${widthDegrees}°`, en: `Lat Band ${widthDegrees}°` };
      } else {
        hintData.band = {
          min: Math.max(-180, coords.lng + offset - widthDegrees / 2),
          max: Math.min(180, coords.lng + offset + widthDegrees / 2),
          axis: "lng",
        };
        hintData.hintValue = { ru: `Полоса долготы ${widthDegrees}°`, en: `Lng Band ${widthDegrees}°` };
      }
    } else if (cheatType === "antipode") {
      const mirrorLat = -coords.lat;
      
      hintData.hintTitle = { ru: "Зеркало экватора", en: "Equator Mirror" };
      hintData.hintValue = { 
        ru: `Широта: ${mirrorLat.toFixed(2)}°, долгота без изменений: ${coords.lng.toFixed(2)}°`, 
        en: `Latitude: ${mirrorLat.toFixed(2)}°, longitude unchanged: ${coords.lng.toFixed(2)}°` 
      };
      hintData.circle = { center: { lat: mirrorLat, lng: coords.lng }, radiusMeters: 100000 };
      hintData.exact = { lat: mirrorLat, lng: coords.lng };
    } else if (cheatType === "5k") {
      hintData.hintTitle = { ru: "Точные координаты (5K)", en: "Exact Coordinates (5K)" };
      hintData.hintValue = { 
        ru: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`, 
        en: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` 
      };
      hintData.exact = { lat: coords.lat, lng: coords.lng };
    } else if (cheatType === "outline_continent" || cheatType === "outline_country") {
      const isContinent = cheatType === "outline_continent";
      hintData.hintTitle = { 
        ru: isContinent ? "Обводка континента" : "Обводка страны", 
        en: isContinent ? "Continent Outline" : "Country Outline" 
      };
      hintData.hintValue = { 
        ru: isContinent ? "Контур континента цели" : "Контур страны цели", 
        en: isContinent ? "Target Continent Outline" : "Target Country Outline" 
      };
      hintData.outline = cheatType;
      hintData.targetCoords = coords;
      if ((state.currentTarget as any)?.country) {
        hintData.country = (state.currentTarget as any).country;
      }
      if ((state.currentTarget as any)?.continent) {
        hintData.continent = (state.currentTarget as any).continent;
      }
    }

    setCaseHint(hintData);
    props.onCaseOpened?.(hintData);
    props.onShareCaseHint?.(hintData);
    setShowCheatMenu(false);
  }

  const liveMarkers: MapMarker[] = state.livePins.map(g => ({
    id: g.playerId, 
    lat: g.lat, 
    lng: g.lng, 
    icon: g.emoji, 
    opacity: g.confirmed ? 1 : TENTATIVE_OPACITY, 
    title: g.name
  }));

  if (state.youAreTarget && state.yourSpot) {
    liveMarkers.unshift({
      id: "my-hiding-spot",
      lat: state.yourSpot.lat,
      lng: state.yourSpot.lng,
      icon: state.youEmoji,
      opacity: 1,
      title: t("Your hiding spot"),
    });
  }

  // A spectator has no seat: they watch the round without a guess map. The
  // server never sends them a target or a spell answer, so this is purely a
  // read-only view of the same live pins the target sees.
  const hasDuelHud =
    state.settings.gameMode === "hp" && connectedSeatedCount === 2;

  const mePlayer = state.players.find((p) => p.id === state.youId);
  const youAreEliminatedHp =
    state.settings.gameMode === "hp" &&
    Boolean(mePlayer && !mePlayer.spectator && mePlayer.hp <= 0);

  if (state.youAreSpectator || youAreEliminatedHp) {
    return (
      <>
        <HpHealthHud state={state} variant="watch" />
        <WatchView
          roundLabel={roundLabel}
          title={youAreEliminatedHp ? t("Eliminated") : t("Spectating")}
          emptyHint={
            youAreEliminatedHp
              ? t("You have been eliminated — watching remaining players.")
              : t("Waiting for the round to end...")
          }
          markers={liveMarkers}
          views={state.liveViews}
          current={state.guessedCount}
          total={state.expectedGuessers}
          players={state.players}
          excludePlayerId={state.currentTarget?.id}
          state={state}
          hasDuelHud={hasDuelHud}
        />
      </>
    );
  }

  if (state.youAreTarget || state.youHaveGuessed) {
    return (
      <>
        <HpHealthHud state={state} variant="watch" />
        <WatchView
          roundLabel={roundLabel}
          title={state.youAreTarget ? t("Everyone's hunting for you 🔎") : t("Guess locked in ✅")}
          emptyHint={t("Waiting for the others.")}
          markers={liveMarkers}
          views={state.liveViews}
          current={state.guessedCount}
          total={state.expectedGuessers}
          players={state.players}
          excludePlayerId={state.youAreTarget ? state.youId : state.currentTarget?.id}
          state={state}
          hasDuelHud={hasDuelHud}
        />
      </>
    );
  }

  // The HP "first guess in -> 15s for everyone else" rule is enforced on the
  // server, which shortens `deadlineAt` when the first guess lands. The timer
  // therefore just renders that deadline; recomputing a local 15s cap here
  // would be ignored anyway (Timer prefers `deadlineAt`) and could disagree
  // with the clock that actually ends the round.
  const findingTime = state.settings.findingTimeLimit || 0;

  return (
    <div className="full-bleed">
      <div className="hud-left-actions">
        {state.settings.cheatsEnabled && state.currentTarget?.realCoords && !caseHint && (
          <button
            type="button"
            className="hud-action-btn"
            onClick={() => setShowCheatMenu(true)}
          >
            <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>{t("Cheats")}</span>
          </button>
        )}

        {state.settings.caseEnabled && !caseHint && (
          <button
            type="button"
            className="hud-action-btn hud-action-btn--case"
            onClick={handleOpenCase}
            disabled={rouletteActive}
          >
            <Package size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>{rouletteActive ? t("Opening...") : t("Classic Case")}</span>
          </button>
        )}

        {state.settings.caseEnabled && state.casePity > 0 && (
          <div className="case-pity" title={t("Guaranteed better tier soon")}>
            <Target size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>
              {t("Pity")} {state.casePity}/{state.casePityMax}
            </span>
          </div>
        )}

        {frozen && (
          <div className="freeze-banner" role="status">
            <Snowflake size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>
              {t("Frozen")} — {frozenLeft}s
            </span>
          </div>
        )}
      </div>

      {rouletteActive && (
        <div className="roulette-overlay">
          <div className="roulette-window">
            <div className="roulette-pointer" aria-hidden="true" />
            <div
              className="roulette-strip"
              style={{
                animationDuration: "5s",
                ["--roulette-stop-index" as string]: rouletteWinnerIndex,
                ["--roulette-stop-offset" as string]: `${rouletteStopOffset}px`,
              }}
            >
              {rouletteItems.map((item, i) => (
                <div
                  key={i}
                  className={`roulette-card ${item.isWinner ? "winner" : ""}`}
                  style={{ borderBottom: `3px solid ${item.color}` }}
                >
                  <span style={{ color: item.color, wordBreak: "break-word" }}>
                    {item.name[lang] || item.name.ru || item.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {winModalHint && (
        <div className="modal-backdrop" onClick={() => setWinModalHint(null)}>
          <div
            ref={winModalRef}
            role="dialog"
            aria-modal="true"
            aria-label={winModalHint.tierName[lang] || winModalHint.tierName.ru || winModalHint.tierName}
            className="modal stack"
            style={{
              width: "min(380px, 100%)",
              textAlign: "center",
              borderTop: `3px solid ${winModalHint.tierColor}`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="eyebrow mono" style={{ color: winModalHint.tierColor }}>
              {winModalHint.tierName[lang] || winModalHint.tierName.ru || winModalHint.tierName}
            </span>
            <h2 className="title" style={{ fontSize: 20 }}>
              {winModalHint.hintTitle[lang] || winModalHint.hintTitle.ru || winModalHint.hintTitle}
            </h2>
            <p className="secondary-text" style={{ margin: 0 }}>
              {winModalHint.hintValue[lang] || winModalHint.hintValue.ru || winModalHint.hintValue}
            </p>
            {winModalHint.spell && (
              <div
                className="row"
                style={{ justifyContent: "center", gap: 6, color: "var(--accent)", fontSize: 13 }}
              >
                <Sparkles size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>{t("Added to your spell bar")}</span>
              </div>
            )}
            <div className="row" style={{ justifyContent: "center" }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setWinModalHint(null)}
              >
                {t("OK")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCheatMenu && (
        <div className="modal-backdrop" onClick={() => setShowCheatMenu(false)}>
          <div
            ref={cheatMenuRef}
            role="dialog"
            aria-modal="true"
            aria-label={tCheat("Чит-Меню", "Cheat Menu")}
            className="modal stack"
            style={{ width: "min(420px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ghost modal-x"
              onClick={() => setShowCheatMenu(false)}
              aria-label={t("Close")}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h3 className="title" style={{ fontSize: 20 }}>
              {tCheat("Чит-меню", "Cheat menu")}
            </h3>

            <div className="stack" style={{ gap: 6 }}>
              <label className="setting-label">{tCheat("Тип зоны", "Zone type")}</label>
              <select value={cheatType} onChange={(e) => setCheatType(e.target.value as any)}>
                <option value="circle">{tCheat("Круг (радиус)", "Circle (radius)")}</option>
                <option value="lat">{tCheat("Широта (Latitude)", "Latitude band")}</option>
                <option value="lng">{tCheat("Долгота (Longitude)", "Longitude band")}</option>
                <option value="antipode">{tCheat("Зеркало экватора", "Equator mirror")}</option>
                <option value="5k">{tCheat("Точные координаты (5K)", "Exact coordinates (5K)")}</option>
                <option value="outline_continent">{tCheat("Обводка (континент)", "Outline (continent)")}</option>
                <option value="outline_country">{tCheat("Обводка (страна)", "Outline (country)")}</option>
              </select>
            </div>

            {(cheatType === "circle" || cheatType === "lat" || cheatType === "lng") && (
              <div className="stack" style={{ gap: 6 }}>
                <label className="setting-label">
                  {cheatType === "circle"
                    ? tCheat("Ширина в км", "Width in km")
                    : tCheat("Ширина в градусах", "Width in degrees")}
                </label>
                <input
                  type="number"
                  value={cheatValue}
                  onChange={(e) => setCheatValue(Number(e.target.value))}
                />
              </div>
            )}

            <p className="muted" style={{ margin: 0 }}>
              {tCheat(
                "Локация будет смещена от центра зоны случайным образом.",
                "Target will be randomly offset from the center.",
              )}
            </p>

            <div className="row" style={{ justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
              <button type="button" onClick={props.onSpellsGranted} className="secondary">
                <Dices size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{tCheat("Получить заклинания", "Get spells")}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCheatMenu(false)}
                className="secondary"
              >
                {tCheat("Отмена", "Cancel")}
              </button>
              <button type="button" onClick={applyCheat} className="accent-btn">
                {tCheat("Применить", "Apply")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`round-play${hasDuelHud ? " has-duel-hud" : ""}`}>
        <HpHealthHud state={state} />

        <div className="round-streetview">
          <div className="overlay-top overlay-top--emoji">
            {!state.serverPickedLocation && state.currentTarget && (
              <span className="emoji-inline">
                <img className="emoji-img" src={emojiUrl(state.currentTarget.emoji)} alt="" />
              </span>
            )}
            <span>
              {state.serverPickedLocation ? (
                <>
                  {t("Where in the world is this?")}{" "}
                  <span className="mono muted">({roundLabel})</span>
                </>
              ) : (
                <>
                  {t("Where is")} <strong>{state.currentTarget?.name}</strong> {t("hiding?")}
                </>
              )}
            </span>
            {state.yourMovementMode === "NMPZ" && (
              <span className="nmpz-badge" role="status">
                <Lock size={12} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  NMPZ
                  {(state.yourNmpzDuration ?? 0) > 0 && (
                    <>
                      {" · "}
                      {blackoutInfo.phase === "blackout"
                        ? t("Black screen")
                        : blackoutInfo.phase === "visible"
                          ? `${(Math.max(0, blackoutInfo.remainingMs) / 1000).toFixed(1)}${t("s_short")}`
                          : `${state.yourNmpzDuration}${t("s_short")}`}
                    </>
                  )}
                </span>
              </span>
            )}
          </div>
          <StreetView
            mode="pano"
            panoId={state.currentTarget?.panoId}
            initialHeading={state.currentTarget?.heading}
            initialPitch={state.currentTarget?.pitch}
            onView={state.solo ? undefined : onView}
            movementMode={state.yourMovementMode}
            nmpzDuration={state.yourNmpzDuration}
            blackoutStorageKey={
              state.currentTarget?.panoId
                ? `ws-nmpz:${state.code}:${state.roundKey}:${state.youId}:${state.currentTarget.panoId}`
                : undefined
            }
            onBlackoutStateChange={setBlackoutInfo}
          />
        </div>

        {(findingTime > 0 || state.deadlineAt != null || caseHint) && (
          <div className="round-hud" style={{ flexWrap: "wrap" }}>
            {(findingTime > 0 || state.deadlineAt != null) && (
              <Timer
                seconds={findingTime}
                deadlineAt={state.deadlineAt}
                onExpire={() => {
                  if (guess) onGuess(guess);
                }}
              />
            )}

            {caseHint && (
              <div
                className="case-hint-pill"
                style={{ borderLeftColor: caseHint.tierColor }}
              >
                <strong style={{ color: caseHint.tierColor }}>
                  {caseHint.tierName[lang] || caseHint.tierName.ru || caseHint.tierName}
                </strong>
                : {caseHint.hintTitle[lang] || caseHint.hintTitle.ru || caseHint.hintTitle} (
                {caseHint.hintValue[lang] || caseHint.hintValue.ru || caseHint.hintValue})
              </div>
            )}
          </div>
        )}

        <FloatingMap
          title={t("Move the map and place your guess")}
          className={`guess-map-window${spellCount > 0 ? " has-spells" : ""}`}
        >
          <div className="spell-map">
            <SpellBar
              counts={state.yourSpells}
              active={activeSpell}
              disabled={false}
              canFreeze={allowFreeze}
              canReroll={Boolean(
                state.settings.caseEnabled && (caseHint || state.yourCaseHint),
              )}
              onSelect={setActiveSpell}
              onCast={handleServerSpell}
            />
            <div className="spell-map-canvas">
              <MapPicker
                value={guess}
                onChange={(p) => {
                  setGuess(p);
                  sendPreview(p);
                }}
                onDrag={sendPreview}
                markerIcon={state.youEmoji}
                resetViewKey={state.roundKey}
                caseHint={caseHint}
                markers={liveMarkers}
                spell={activeSpell}
                onCastSpell={handleCastMapSpell}
              />
            </div>
          </div>
        </FloatingMap>
      </div>

      <div className="overlay-bar guess-confirm-bar">
        {frozen ? (
          <span className="row confirm-bar-prompt is-waiting" style={{ gap: 6 }}>
            <Snowflake size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>
              {t("Frozen by a rival")} — {frozenLeft}s
            </span>
          </span>
        ) : (
          <>
            {!guess && (
              <span className="confirm-bar-prompt is-waiting">
                {t("Click the map to place your guess.")}
              </span>
            )}
            {guess && (
              <span className="confirm-bar-prompt">{t("Lock it in?")}</span>
            )}
          </>
        )}
        <button
          type="button"
          className="confirm-bar-btn"
          onClick={() => guess && onGuess(guess)}
          disabled={!guess || frozen}
        >
          {t("Guess here")}
        </button>
      </div>
    </div>
  );
}