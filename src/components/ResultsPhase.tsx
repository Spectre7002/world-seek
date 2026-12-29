"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Flag, Heart, ShieldCheck, Sparkles, Trophy, Zap } from "lucide-react";
import type { PublicGuess, PublicState, RoundResult } from "@/shared/types";
import { formatDistance } from "@/shared/scoring";
import { emojiUrl } from "@/shared/emojis";
import MapPicker, { type MapLine, type MapMarker } from "./MapPicker";
import RoundHistory from "./RoundHistory";
import { useLanguage } from "@/lib/language";

const PALETTE = [
  "#d99b38",
  "#4cc38a",
  "#5ba4cf",
  "#e07a5f",
  "#a3b18a",
  "#c98a5b",
  "#7ca5b8",
  "#b56576",
];

const MAX_ROUND_POINTS = 5000;
const RESULTS_FIT_PADDING: google.maps.Padding = {
  top: 72,
  right: 64,
  bottom: 205,
  left: 64,
};

function scoreTier(points: number): "perfect" | "high" | "mid" | "low" {
  if (points >= 4990) return "perfect";
  if (points >= 4000) return "high";
  if (points >= 2200) return "mid";
  return "low";
}

function CountUpNumber({
  value,
  from = 0,
  duration = 1050,
  delay = 140,
  prefix = "",
  onComplete,
}: {
  value: number;
  from?: number;
  duration?: number;
  delay?: number;
  prefix?: string;
  onComplete?: () => void;
}) {
  const [display, setDisplay] = useState(from);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let frame = 0;
    let timer = 0;
    let cancelled = false;
    setDisplay(from);

    const startAnim = () => {
      if (cancelled) return;
      if (from === value) {
        setDisplay(value);
        onCompleteRef.current?.();
        return;
      }
      const startTime = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min((now - startTime) / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 4);
        const next = Math.round(from + (value - from) * ease);
        setDisplay(next);
        if (progress < 1) {
          frame = requestAnimationFrame(tick);
        } else {
          onCompleteRef.current?.();
        }
      };
      frame = requestAnimationFrame(tick);
    };

    if (delay > 0) {
      timer = window.setTimeout(startAnim, delay);
    } else {
      startAnim();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [value, from, duration, delay]);

  return (
    <span className="mono tabular">
      {prefix}
      {display.toLocaleString()}
    </span>
  );
}

function AnimatedStandingNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);

  useEffect(() => {
    const start = displayRef.current;
    if (start === value) return;
    const startTime = performance.now();
    const duration = 900;
    let frame = 0;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const progress = Math.min((now - startTime) / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 4);
      const next = Math.round(start + (value - start) * ease);
      displayRef.current = next;
      setDisplay(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return <span className="mono tabular">{display.toLocaleString()}</span>;
}

interface Props {
  state: PublicState;
  onNext: () => void;
  caseHint?: any;
}

interface HeroGuessInfo {
  kind: "guess";
  guess: PublicGuess;
  isMine: boolean;
  isWinner: boolean;
}

interface HeroMissedInfo {
  kind: "missed";
  name: string;
  emoji: string;
  damage: number;
}

type HeroSubject = HeroGuessInfo | HeroMissedInfo | null;

function ResultsView({
  state,
  result,
  onNext,
  caseHint,
}: {
  state: PublicState;
  result: RoundResult;
  onNext: () => void;
  caseHint?: any;
}) {
  const { language, t } = useLanguage();
  const isHpMode = state.settings.gameMode === "hp";
  const [barReady, setBarReady] = useState(false);
  const [scoreLanded, setScoreLanded] = useState(false);

  useEffect(() => {
    setBarReady(false);
    setScoreLanded(false);
    const timer = window.setTimeout(() => setBarReady(true), 120);
    return () => window.clearTimeout(timer);
  }, [state.roundKey]);

  const liveActive = state.players.filter(
    (player) => !player.spectator && !player.hpEliminated && player.connected,
  );
  const hpEliminated =
    liveActive.length >= 2
      ? liveActive.some((player) => player.hp <= 0)
      : state.players.some(
          (player) => !player.spectator && !player.hpEliminated && player.hp <= 0,
        );
  const isLast = isHpMode
    ? hpEliminated || state.currentRound + 1 >= state.totalRounds
    : state.solo
      ? state.currentRound + 1 >= state.totalRounds
      : state.currentRound + 1 >= state.totalRounds &&
        state.subRound !== undefined &&
        state.subRound + 1 >= state.totalSubRounds!;

  const topPoints =
    result.guesses.length > 0
      ? Math.max(...result.guesses.map((g) => g.points))
      : 0;

  const { markers, lines } = useMemo(() => {
    const builtMarkers: MapMarker[] = [
      {
        lat: result.real.lat,
        lng: result.real.lng,
        kind: "flag",
        color: "#4cc38a",
        size: 40,
        zIndex: 1200,
        title: state.serverPickedLocation
          ? t("The real spot")
          : result.targetName + "'s " + t("real hiding spot"),
      },
    ];
    const builtLines: MapLine[] = [];

    for (let i = 0; i < result.guesses.length; i++) {
      const g = result.guesses[i];
      const color = PALETTE[i % PALETTE.length];
      builtMarkers.push({
        lat: g.lat,
        lng: g.lng,
        icon: g.emoji,
        color,
        size: 36,
        zIndex: g.playerId === state.youId ? 600 : 200 + i,
        title: `${g.name} · ${formatDistance(g.distanceKm)} · ${g.points.toLocaleString()} ${t("points")}`,
      });
      builtLines.push({
        from: { lat: g.lat, lng: g.lng },
        to: result.real,
        color,
        dashed: true,
      });
    }

    return { markers: builtMarkers, lines: builtLines };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, state.serverPickedLocation, state.youId, language]);

  const standings = state.players
    .filter((p) => !p.spectator)
    .sort((a, b) =>
      isHpMode
        ? b.hp - a.hp ||
          (b.guessMultiplier ?? 1) - (a.guessMultiplier ?? 1) ||
          b.totalScore - a.totalScore
        : b.totalScore - a.totalScore || a.name.localeCompare(b.name),
    );

  // Pick the GeoGuessr hero card subject:
  // 1. Your own guess (standard experience in solo, HP, and classic guessing).
  // 2. Your missed HP round (if you timed out in HP).
  // 3. Otherwise (hider or spectator) highlight the round's best guess.
  const myGuess = result.guesses.find((g) => g.playerId === state.youId);
  const myMissed = isHpMode
    ? (result.missed ?? []).find((m) => m.playerId === state.youId)
    : undefined;
  const bestGuess = result.guesses[0];

  let hero: HeroSubject = null;
  if (myGuess) {
    const isWinner = isHpMode
      ? (myGuess.damage ?? 0) === 0 && myGuess.points === topPoints
      : myGuess.points === topPoints && topPoints > 0;
    hero = { kind: "guess", guess: myGuess, isMine: true, isWinner };
  } else if (myMissed) {
    hero = {
      kind: "missed",
      name: myMissed.name,
      emoji: myMissed.emoji,
      damage: myMissed.damage,
    };
  } else if (bestGuess) {
    hero = {
      kind: "guess",
      guess: bestGuess,
      isMine: false,
      isWinner: bestGuess.points > 0,
    };
  }

  const heroPoints = hero?.kind === "guess" ? hero.guess.points : 0;
  const heroPercent = Math.max(0, Math.min(100, (heroPoints / MAX_ROUND_POINTS) * 100));
  const heroTier = scoreTier(heroPoints);
  const roundBadgeText = isHpMode
    ? `${t("Round")} ${state.currentRound + 1}`
    : `${t("Round")} ${state.currentRound + 1} ${t("of")} ${state.totalRounds}`;

  return (
    <div className="full-bleed">
      <div className={`results-stage${state.solo ? " is-solo" : ""}`}>
        <div className="results-map-area">
          <div className="overlay-top results-top-pill">
            {!state.serverPickedLocation ? (
              <span className="roster-avatar" aria-hidden="true">
                <img className="emoji-img" src={emojiUrl(result.targetEmoji)} alt="" />
              </span>
            ) : (
              <Flag
                size={15}
                strokeWidth={2}
                aria-hidden="true"
                style={{ color: "var(--good)" }}
              />
            )}
            <span>
              {state.serverPickedLocation ? (
                <>{t("This was the spot 📍")}</>
              ) : (
                <>
                  <strong>{result.targetName}</strong>
                  {t(" was hiding here 📍")}
                </>
              )}
            </span>
            <span className="badge">{roundBadgeText}</span>
          </div>

          <MapPicker
            markers={markers}
            lines={lines}
            fitToContent
            fitPadding={RESULTS_FIT_PADDING}
            caseHint={caseHint}
          />

          {hero && (
            <div
              key={`hero-${state.roundKey}`}
              className={`results-hero-card is-tier-${heroTier}${
                scoreLanded ? " is-landed" : ""
              }`}
              role="status"
              aria-live="polite"
            >
              {hero.kind === "guess" ? (
                <>
                  <div className="results-hero-head">
                    <span className="results-hero-who">
                      <span className="roster-avatar" aria-hidden="true">
                        <img
                          className="emoji-img"
                          src={emojiUrl(hero.guess.emoji)}
                          alt=""
                        />
                      </span>
                      <span>
                        {hero.isMine ? t("Your guess") : `${t("Best guess")} · ${hero.guess.name}`}
                      </span>
                    </span>
                    {heroTier === "perfect" ? (
                      <span className="results-hero-badge is-perfect">
                        <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
                        <span>{t("Perfect!")}</span>
                      </span>
                    ) : (
                      !state.solo &&
                      hero.isWinner && (
                        <span className="results-hero-badge is-winner">
                          <Trophy size={12} strokeWidth={2} aria-hidden="true" />
                          <span>#1</span>
                        </span>
                      )
                    )}
                  </div>

                  <div className="results-hero-score-row">
                    <div className="results-hero-points-wrap">
                      <span
                        className={`results-hero-points is-tier-${heroTier}${
                          scoreLanded ? " is-popped" : ""
                        }`}
                      >
                        <CountUpNumber
                          value={hero.guess.points}
                          duration={1050}
                          delay={160}
                          onComplete={() => setScoreLanded(true)}
                        />
                      </span>
                      <span className="results-hero-pts-label">
                        {t("points")}
                        <span className="results-hero-max mono">
                          {" "}
                          / {MAX_ROUND_POINTS.toLocaleString()}
                        </span>
                      </span>
                      {scoreLanded && hero.guess.points > 0 && (
                        <span
                          className={`results-score-burst is-tier-${heroTier}`}
                          aria-hidden="true"
                        >
                          +{hero.guess.points.toLocaleString()}
                        </span>
                      )}
                    </div>

                    {isHpMode && (
                      <div
                        className={`results-hero-hp-pill${
                          (hero.guess.damage ?? 0) === 0 ? " is-safe" : " is-hit"
                        }`}
                      >
                        {(hero.guess.damage ?? 0) === 0 ? (
                          <>
                            <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
                            <span>{t("No damage")}</span>
                          </>
                        ) : (
                          <>
                            <Zap size={14} strokeWidth={2} aria-hidden="true" />
                            <span className="mono">
                              -{(hero.guess.damage ?? 0).toLocaleString()} HP
                            </span>
                          </>
                        )}
                        {(hero.guess.appliedMultiplier ?? 1) > 1 && (
                          <span className="results-hero-mult mono">
                            ×{(hero.guess.appliedMultiplier ?? 1).toFixed(1)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="results-meter" aria-hidden="true">
                    <div
                      className={`results-meter-fill is-tier-${heroTier}`}
                      style={{ width: `${barReady ? heroPercent : 0}%` }}
                    />
                  </div>

                  <div className="results-hero-distance">
                    <Flag size={13} strokeWidth={2} aria-hidden="true" />
                    <strong className="mono">
                      {formatDistance(hero.guess.distanceKm)}
                    </strong>
                    <span>{t("from the location")}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="results-hero-head">
                    <span className="results-hero-who">
                      <span className="roster-avatar" aria-hidden="true">
                        <img className="emoji-img" src={emojiUrl(hero.emoji)} alt="" />
                      </span>
                      <span>{t("No guess submitted")}</span>
                    </span>
                  </div>
                  <div className="results-hero-score-row">
                    <div className="results-hero-points-wrap">
                      <span className="results-hero-points is-tier-low">
                        <span className="mono tabular">0</span>
                      </span>
                      <span className="results-hero-pts-label">{t("points")}</span>
                    </div>
                    <div className="results-hero-hp-pill is-hit">
                      <Zap size={14} strokeWidth={2} aria-hidden="true" />
                      <span className="mono">-{hero.damage.toLocaleString()} HP</span>
                    </div>
                  </div>
                  <div className="results-meter" aria-hidden="true">
                    <div className="results-meter-fill is-tier-low" style={{ width: "0%" }} />
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <section className={`results-dock${state.solo ? " is-solo" : ""}`}>
          {state.solo ? (
            <div className="results-dock-solo">
              <div className="results-dock-solo-history">
                <RoundHistory state={state} limit={5} highlightKey={state.roundKey} />
              </div>
              <div className="results-dock-cta">
                {state.youAreGameMaster ? (
                  <button
                    type="button"
                    className="btn-primary-large confirm-bar-btn"
                    onClick={onNext}
                  >
                    <span>{isLast ? t("See final scores") : t("Next round")}</span>
                    <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : (
                  <p className="muted" style={{ margin: 0 }}>
                    {t("Waiting for the host to continue…")}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="results-dock-grid">
              <div className="results-dock-col">
                <div className="results-dock-col-head">
                  <span className="eyebrow">{t("This round's guesses")}</span>
                  <span className="eyebrow mono">{roundBadgeText}</span>
                </div>

                <div className="results-guess-list">
                  {result.guesses.map((g, idx) => {
                    const isWinner = isHpMode
                      ? (g.damage ?? 0) === 0 &&
                        result.guesses.length > 0 &&
                        g.points === topPoints
                      : g.points === topPoints && topPoints > 0;
                    const pct = Math.max(
                      0,
                      Math.min(100, (g.points / MAX_ROUND_POINTS) * 100),
                    );
                    const tier = scoreTier(g.points);
                    const color = PALETTE[idx % PALETTE.length];

                    return (
                      <div
                        key={g.playerId}
                        className={`result-guess-card${isWinner ? " is-winner" : ""}${
                          g.playerId === state.youId ? " is-me" : ""
                        }`}
                        style={{ animationDelay: `${160 + idx * 75}ms` }}
                      >
                        <div className="result-guess-main">
                          <div className="row" style={{ gap: 8, minWidth: 0 }}>
                            <span
                              className="result-color-dot"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <span className="roster-avatar" aria-hidden="true">
                              <img
                                className="emoji-img"
                                src={emojiUrl(g.emoji)}
                                alt=""
                              />
                            </span>
                            <strong className="result-guess-name">
                              {g.name}
                              {g.playerId === state.youId && (
                                <span className="badge" style={{ marginLeft: 6 }}>
                                  {t("you")}
                                </span>
                              )}
                            </strong>
                            <span className="result-distance-chip mono">
                              {formatDistance(g.distanceKm)}
                            </span>
                          </div>

                          <div className="row" style={{ gap: 10, flexShrink: 0 }}>
                            <span className="result-points-chip">
                              <strong className={`is-tier-${tier}`}>
                                <CountUpNumber
                                  value={g.points}
                                  duration={850}
                                  delay={200 + idx * 75}
                                />
                              </strong>
                              <span className="muted"> {t("points")}</span>
                            </span>
                            {isHpMode && (
                              <strong
                                className="mono result-hp-delta"
                                style={{
                                  color:
                                    (g.damage ?? 0) === 0
                                      ? "var(--good)"
                                      : "var(--danger)",
                                }}
                              >
                                {(g.damage ?? 0) === 0
                                  ? "0 HP"
                                  : `-${g.damage?.toLocaleString() ?? 0} HP`}
                              </strong>
                            )}
                          </div>
                        </div>

                        <div className="result-mini-meter" aria-hidden="true">
                          <div
                            className={`result-mini-meter-fill is-tier-${tier}`}
                            style={{ width: `${barReady ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {isHpMode &&
                    (result.missed ?? []).map((m, idx) => (
                      <div
                        key={`missed-${m.playerId}`}
                        className="result-guess-card is-missed"
                        style={{
                          animationDelay: `${160 + (result.guesses.length + idx) * 75}ms`,
                        }}
                      >
                        <div className="result-guess-main">
                          <div className="row" style={{ gap: 8, minWidth: 0 }}>
                            <span className="roster-avatar" aria-hidden="true">
                              <img
                                className="emoji-img"
                                src={emojiUrl(m.emoji)}
                                alt=""
                              />
                            </span>
                            <strong className="result-guess-name">{m.name}</strong>
                            <span className="mono muted">{t("no guess")}</span>
                          </div>
                          <div className="row" style={{ gap: 10 }}>
                            <span className="mono muted">0 {t("points")}</span>
                            <strong
                              className="mono result-hp-delta"
                              style={{ color: "var(--danger)" }}
                            >
                              -{m.damage.toLocaleString()} HP
                            </strong>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>

                <RoundHistory state={state} limit={4} highlightKey={state.roundKey} />
              </div>

              <div className="results-dock-col results-dock-col--standings">
                <div className="results-dock-col-head">
                  <span className="eyebrow">
                    {t("Standings")} {isHpMode ? "(HP)" : ""}
                  </span>
                </div>

                <div className="results-standings-list">
                  {standings.map((p) => {
                    const hpPercent = Math.max(0, Math.min(100, (p.hp / 10000) * 100));
                    return (
                      <div
                        key={p.id}
                        className="player-row"
                        style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}
                      >
                        <div className="row" style={{ justifyContent: "space-between" }}>
                          <div className="row" style={{ gap: 8, minWidth: 0 }}>
                            <span className="roster-avatar" aria-hidden="true">
                              <img
                                className="emoji-img"
                                src={emojiUrl(p.emoji)}
                                alt=""
                              />
                            </span>
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {p.name}{" "}
                              {p.id === state.youId && (
                                <span className="badge">{t("you")}</span>
                              )}
                            </span>
                          </div>
                          {isHpMode ? (
                            <strong
                              className="mono"
                              style={{
                                display: "inline-flex",
                                gap: 6,
                                alignItems: "center",
                                flexShrink: 0,
                              }}
                            >
                              <Heart
                                size={14}
                                strokeWidth={1.5}
                                aria-hidden="true"
                                style={{
                                  color:
                                    hpPercent > 25 ? "var(--good)" : "var(--danger)",
                                }}
                              />
                              <AnimatedStandingNumber value={p.hp} />
                              <span className="muted">
                                · {(p.guessMultiplier ?? 1).toFixed(1)}x
                              </span>
                            </strong>
                          ) : (
                            <strong>
                              <AnimatedStandingNumber value={p.totalScore} />
                            </strong>
                          )}
                        </div>
                        {isHpMode && (
                          <div className="hp-bar-bg">
                            <div
                              className="hp-bar-fill"
                              style={{
                                width: `${hpPercent}%`,
                                backgroundColor:
                                  hpPercent > 25 ? "var(--good)" : "var(--danger)",
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="results-dock-cta">
                  {state.youAreGameMaster ? (
                    <button
                      type="button"
                      className="btn-primary-large confirm-bar-btn"
                      onClick={onNext}
                      style={{ width: "100%" }}
                    >
                      <span>{isLast ? t("See final scores") : t("Next round")}</span>
                      <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  ) : (
                    <p className="muted" style={{ margin: 0 }}>
                      {t("Waiting for the host to continue…")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ResultsPhase(props: Props) {
  const { t } = useLanguage();
  const result = props.state.result;

  if (!result) {
    return (
      <div className="center-screen">
        <p className="muted">{t("Tallying the round…")}</p>
      </div>
    );
  }

  return (
    <ResultsView
      key={props.state.roundKey}
      state={props.state}
      result={result}
      onNext={props.onNext}
      caseHint={props.caseHint}
    />
  );
}
