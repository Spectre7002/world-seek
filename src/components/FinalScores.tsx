"use client";

import Link from "next/link";
import { BarChart3, Heart, RotateCcw, Trophy } from "lucide-react";
import type { PublicState } from "@/shared/types";
import { emojiUrl } from "@/shared/emojis";
import RoundHistory from "./RoundHistory";
import { useLanguage } from "@/lib/language";

interface Props {
  state: PublicState;
  onReturnToLobby: () => void;
  onRematch?: () => void;
}

export default function FinalScores(props: Props) {
  const { t } = useLanguage();
  const state = props.state;
  const onReturnToLobby = props.onReturnToLobby;
  const onRematch = props.onRematch;

  const isHpMode = state.settings.gameMode === "hp";
  const seated = state.players.filter((p) => !p.spectator);
  const ranked = isHpMode
    ? [...seated].sort(
        (a, b) =>
          b.hp - a.hp ||
          (b.guessMultiplier ?? 1) - (a.guessMultiplier ?? 1) ||
          b.totalScore - a.totalScore,
      )
    : seated;
  const top = ranked[0];
  const topScore = top ? top.totalScore : 0;
  const winners = isHpMode
    ? top
      ? ranked.filter(
          (p) =>
            p.hp === top.hp &&
            (p.guessMultiplier ?? 1) === (top.guessMultiplier ?? 1) &&
            p.totalScore === top.totalScore,
        )
      : []
    : ranked.filter((p) => p.totalScore === topScore && topScore > 0);
  const winnerIds = new Set(winners.map((w) => w.id));

  let winnerText = "";
  if (isHpMode) {
    if (winners.length === 0) {
      winnerText = t("Game over");
    } else if (winners.length === 1) {
      winnerText = t("Winner: {name}").replace("{name}", winners[0].name);
    } else {
      winnerText = t("It's a tie: {names}").replace(
        "{names}",
        winners.map((w) => w.name).join(", "),
      );
    }
  } else if (state.solo) {
    winnerText = t("You scored {score} points").replace(
      "{score}",
      topScore.toLocaleString(),
    );
  } else if (topScore === 0 || winners.length === 0) {
    winnerText = t("No points scored");
  } else if (winners.length === 1) {
    winnerText = t("Winner: {name}").replace("{name}", winners[0].name);
  } else {
    const winnerNames = winners.map((w) => w.name);
    winnerText = t("It's a tie: {names}").replace("{names}", winnerNames.join(", "));
  }

  return (
    <div className="center-screen">
      <div className="stack" style={{ width: "min(500px, 100%)", gap: 20 }}>
        <div className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 10 }}>
            <Trophy
              size={22}
              strokeWidth={1.5}
              aria-hidden="true"
              style={{ color: "var(--accent)" }}
            />
            <h1 className="title" style={{ fontSize: 30 }}>
              {t("Game over")}
            </h1>
          </div>
          <p className="secondary-text" style={{ margin: 0 }}>
            {winnerText}
          </p>
        </div>

        <div className="card stack" style={{ gap: 8 }}>
          {ranked.map(function (p, i) {
            const isWinRow = winnerIds.has(p.id);
            return (
              <div
                key={p.id}
                className={`player-row${isWinRow ? " is-winner" : ""}`}
              >
                <div className="row" style={{ gap: 10 }}>
                  <span
                    className="mono"
                    style={{
                      width: 24,
                      textAlign: "right",
                      color: isWinRow ? "var(--accent)" : "var(--text-dim)",
                    }}
                  >
                    {isWinRow ? 1 : i + 1}
                  </span>
                  <span className="roster-avatar" aria-hidden="true">
                    <img className="emoji-img" src={emojiUrl(p.emoji)} alt="" />
                  </span>
                  <strong>{p.name}</strong>
                  {p.id === state.youId && <span className="badge">{t("you")}</span>}
                </div>
                <strong
                  className="mono"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  {state.settings.gameMode === "hp" ? (
                    <>
                      <Heart
                        size={14}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        style={{ color: p.hp > 2500 ? "var(--good)" : "var(--danger)" }}
                      />
                      <span>{p.hp.toLocaleString()}</span>
                      <span className="muted">· {(p.guessMultiplier ?? 1).toFixed(1)}x</span>
                    </>
                  ) : (
                    p.totalScore.toLocaleString()
                  )}
                </strong>
              </div>
            );
          })}
        </div>

        <RoundHistory state={state} />

        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {state.youAreGameMaster ? (
            <>
              {onRematch && (
                <button type="button" onClick={onRematch} style={{ flex: 1 }}>
                  <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t("Rematch")}</span>
                </button>
              )}
              <button
                type="button"
                className="secondary"
                onClick={onReturnToLobby}
                style={{ flex: 1 }}
              >
                {t("Back to lobby")}
              </button>
            </>
          ) : (
            <p className="muted" style={{ flex: 1, margin: 0 }}>
              {t("Waiting for the host to return to the lobby...")}
            </p>
          )}
          <Link className="secondary" href="/stats">
            <BarChart3 size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>{t("Stats")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
