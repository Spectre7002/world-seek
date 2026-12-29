"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  Crosshair,
  Globe,
  Heart,
  Lock,
  Medal,
  Sprout,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import type { GameMode } from "@/shared/types";
import { formatDistance } from "@/shared/scoring";
import { emojiUrl } from "@/shared/emojis";
import { ACHIEVEMENTS } from "@/shared/achievements";
import { useLanguage } from "@/lib/language";
import { useLeaderboard, useStats } from "@/lib/useStats";
import LanguageSwitch from "@/components/LanguageSwitch";

const MODE_LABEL: Record<string, string> = {
  solo: "Solo mode",
  multiplayer: "Hide and Seek",
  hp: "HP Mode",
};

const CONTINENT_KEYS: Record<string, string> = {
  africa: "Africa",
  asia: "Asia",
  europe: "Europe",
  northamerica: "North America",
  oceania: "Oceania",
  southamerica: "South America",
};

function mapLabel(
  mapId: string,
  t: (key: string) => string,
  regionNames: Intl.DisplayNames,
): string {
  if (mapId === "global") return t("Whole world");
  if (mapId.startsWith("continent:")) {
    const code = mapId.slice("continent:".length);
    const key = CONTINENT_KEYS[code];
    return key ? t(key) : code.charAt(0).toUpperCase() + code.slice(1);
  }
  if (mapId.startsWith("country:")) {
    const code = mapId.slice("country:".length).toUpperCase();
    return regionNames.of(code) ?? code;
  }
  return mapId;
}

function AchievementGlyph({ id, unlocked }: { id: string; unlocked: boolean }) {
  if (!unlocked) return <Lock size={16} strokeWidth={1.5} aria-hidden="true" />;
  switch (id) {
    case "first_game":
      return <Sprout size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "first_perfect":
      return <Crosshair size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "sharpshooter":
      return <Target size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "first_win":
      return <Trophy size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "veteran":
      return <Medal size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "globetrotter":
      return <Globe size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "continental":
      return <Compass size={16} strokeWidth={1.5} aria-hidden="true" />;
    case "hp_survivor":
      return <Heart size={16} strokeWidth={1.5} aria-hidden="true" />;
    default:
      return <Star size={16} strokeWidth={1.5} aria-hidden="true" />;
  }
}

export default function StatsPage() {
  const { language, t } = useLanguage();
  const regionNames = useMemo(
    () => new Intl.DisplayNames([language], { type: "region" }),
    [language],
  );
  const { stats, loading } = useStats();
  const [mapFilter, setMapFilter] = useState<string>("");
  const [modeFilter, setModeFilter] = useState<GameMode | "">("");
  const board = useLeaderboard({
    mapId: mapFilter || undefined,
    mode: modeFilter || undefined,
    limit: 20,
  });

  const earned = useMemo(function () {
    const set = new Set(stats ? stats.achievements : []);
    return ACHIEVEMENTS.map(function (def) {
      return { def: def, unlocked: set.has(def.id) };
    });
  }, [stats]);

  const unlockedCount = earned.filter((a) => a.unlocked).length;
  const maxModeGames = useMemo(() => {
    if (!stats) return 1;
    const counts = Object.values(stats.byMode).map((m) => m.games);
    return Math.max(1, ...counts);
  }, [stats]);

  return (
    <div className="center-screen">
      <div className="stats-page">
        <header className="stats-header">
          <div className="stack" style={{ gap: 4 }}>
            <span className="eyebrow">{t("Your record")}</span>
            <h1 className="title" style={{ fontSize: 32 }}>
              {t("Stats")}
            </h1>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <LanguageSwitch />
            <Link className="secondary" href="/">
              <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>{t("Back to start")}</span>
            </Link>
          </div>
        </header>

        {loading && <p className="muted">{t("Loading...")}</p>}

        {!loading && stats && stats.games === 0 && (
          <div className="card stack" style={{ gap: 8 }}>
            <strong style={{ fontWeight: 500 }}>{t("No finished games yet")}</strong>
            <p className="muted" style={{ margin: 0 }}>
              {t("Play a game to the end and your results will show up here.")}
            </p>
          </div>
        )}

        {!loading && stats && stats.games > 0 && (
          <section className="stats-grid" aria-label={t("Overview")}>
            <Stat label={t("Games")} value={stats.games.toLocaleString()} />
            <Stat label={t("Wins")} value={stats.wins.toLocaleString()} />
            <Stat
              label={t("Best score")}
              value={stats.bestScore.toLocaleString()}
              accent
            />
            <Stat
              label={t("Best guess")}
              value={
                stats.bestDistanceKm === null
                  ? "—"
                  : formatDistance(stats.bestDistanceKm)
              }
            />
            <Stat
              label={t("Perfect guesses")}
              value={stats.perfectGuesses.toLocaleString()}
            />
            <Stat
              label={t("Average score")}
              value={Math.round(stats.totalScore / stats.games).toLocaleString()}
            />
          </section>
        )}

        <div className="stats-columns">
          <div className="stack">
            <section className="card stack" style={{ gap: 16 }}>
              <div
                className="row"
                style={{ justifyContent: "space-between", flexWrap: "wrap" }}
              >
                <span className="eyebrow">{t("All-time leaderboard")}</span>
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <select
                    className="player-name-input"
                    style={{ width: 176 }}
                    value={mapFilter}
                    onChange={(e) => setMapFilter(e.target.value)}
                    aria-label={t("Map")}
                  >
                    <option value="">{t("All maps")}</option>
                    {board.maps.map(function (id) {
                      return (
                        <option key={id} value={id}>
                          {mapLabel(id, t, regionNames)}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    className="player-name-input"
                    style={{ width: 156 }}
                    value={modeFilter}
                    onChange={(e) => setModeFilter(e.target.value as GameMode | "")}
                    aria-label={t("Game mode")}
                  >
                    <option value="">{t("All modes")}</option>
                    <option value="multiplayer">{t("Hide and Seek")}</option>
                    <option value="hp">{t("HP Mode")}</option>
                    <option value="solo">{t("Solo mode")}</option>
                  </select>
                </div>
              </div>

              {board.loading && <p className="muted">{t("Loading...")}</p>}
              {!board.loading && board.entries.length === 0 && (
                <p className="muted" style={{ margin: 0 }}>
                  {t("No games recorded for this filter yet.")}
                </p>
              )}
              {board.entries.length > 0 && (
                <div className="stack" style={{ gap: 6 }}>
                  {board.entries.map(function (entry, i) {
                    return (
                      <div key={entry.playerKey} className="player-row">
                        <div className="row" style={{ gap: 10 }}>
                          <span
                            className="mono muted"
                            style={{ width: 24, textAlign: "right" }}
                          >
                            {i + 1}
                          </span>
                          <span className="roster-avatar" aria-hidden="true">
                            <img className="emoji-img" src={emojiUrl(entry.emoji)} alt="" />
                          </span>
                          <strong>{entry.name}</strong>
                          <span className="muted">{mapLabel(entry.mapId, t, regionNames)}</span>
                        </div>
                        <strong className="mono">{entry.score.toLocaleString()}</strong>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {!loading && stats && stats.recent.length > 0 && (
              <section className="card stack" style={{ gap: 12 }}>
                <span className="eyebrow">{t("Recent games")}</span>
                <div className="stack" style={{ gap: 6 }}>
                  {stats.recent.map(function (record) {
                    const mine = record.players.find(function (p) {
                      return p.playerKey === stats.playerKey;
                    });
                    return (
                      <div key={record.id} className="player-row">
                        <div className="row" style={{ gap: 8 }}>
                          <span className="badge">#{mine ? mine.rank : "—"}</span>
                          <strong>{mapLabel(record.mapId, t, regionNames)}</strong>
                          <span className="muted">
                            {t(MODE_LABEL[record.mode] ?? record.mode)}
                          </span>
                        </div>
                        <strong className="mono">
                          {mine ? mine.totalScore.toLocaleString() : "—"}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <div className="stack">
            {!loading && stats && stats.games > 0 && (
              <section className="card stack" style={{ gap: 12 }}>
                <span className="eyebrow">{t("By mode")}</span>
                <div className="stack" style={{ gap: 8 }}>
                  {Object.keys(stats.byMode).map(function (mode) {
                    const row = stats.byMode[mode];
                    const share = Math.round((row.games / maxModeGames) * 100);
                    return (
                      <div key={mode} className="player-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 4 }}>
                        <div className="row" style={{ justifyContent: "space-between" }}>
                          <strong>{t(MODE_LABEL[mode] ?? mode)}</strong>
                          <span className="mono muted">
                            {row.games} {t("games")} · {row.wins} {t("wins")} · {t("best")}{" "}
                            {row.bestScore.toLocaleString()}
                          </span>
                        </div>
                        <div className="mode-bar-track">
                          <div className="mode-bar-fill" style={{ width: `${share}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="card stack" style={{ gap: 12 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="eyebrow">{t("Achievements")}</span>
                <span className="mono muted">
                  {unlockedCount} / {earned.length}
                </span>
              </div>
              <div className="achievement-grid">
                {earned.map(function (entry) {
                  return (
                    <div
                      key={entry.def.id}
                      className={`achievement${entry.unlocked ? " achievement--on" : ""}`}
                      title={entry.def.description[language]}
                    >
                      <span className="achievement-icon" aria-hidden="true">
                        <AchievementGlyph id={entry.def.id} unlocked={entry.unlocked} />
                      </span>
                      <div className="stack" style={{ gap: 2 }}>
                        <strong style={{ fontSize: 13, fontWeight: 500 }}>
                          {entry.def.name[language]}
                        </strong>
                        <span className="muted" style={{ fontSize: 12 }}>
                          {entry.def.description[language]}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        <p className="muted" style={{ margin: 0 }}>
          {t(
            "Stats are stored on this server and keyed to this browser. Clearing site data starts a fresh record.",
          )}
        </p>
      </div>
    </div>
  );
}

function Stat(props: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="stat-card">
      <span className="stat-card-label">{props.label}</span>
      <span className={`stat-card-value${props.accent ? " is-accent" : ""}`}>
        {props.value}
      </span>
    </div>
  );
}
