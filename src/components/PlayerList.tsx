"use client";

import type { MovementMode, PublicPlayer } from "@/shared/types";
import { MOVEMENT_MODES } from "@/shared/types";
import { emojiUrl } from "@/shared/emojis";
import { useLanguage } from "@/lib/language";

interface Props {
  players: PublicPlayer[];
  showScore?: boolean;
  showHidden?: boolean;
  hiddenLabel?: string;
  speakingIds?: Set<string>;
  /** Show the per-player movement selector (host, lobby only). */
  movementEditable?: boolean;
  onChangeMovement?: (playerId: string, movementMode: MovementMode) => void;
}

export default function PlayerList({
  players,
  showScore,
  showHidden,
  hiddenLabel = "ready",
  speakingIds,
  movementEditable,
  onChangeMovement,
}: Props) {
  const { t } = useLanguage();
  return (
    <div
      className="stack"
      style={{ gap: 8, maxHeight: "50vh", overflowY: "auto" }}
    >
      {players.map((p) => (
        <div key={p.id} className="player-row">
          <div className="row" style={{ gap: 8 }}>
            <span
              className={`roster-avatar${speakingIds?.has(p.id) ? " is-speaking" : ""}`}
              aria-hidden="true"
            >
              <img className="emoji-img" src={emojiUrl(p.emoji)} alt="" />
            </span>
            <strong>{p.name}</strong>
            {p.isGameMaster && <span className="badge">{t("host")}</span>}
            {p.spectator && <span className="badge">{t("Spectator")}</span>}
            {!p.connected && <span className="badge off">{t("offline")}</span>}
          </div>
          <div className="row" style={{ gap: 8 }}>
            {movementEditable && (
              <select
                value={p.movementMode}
                aria-label={t("Movement") + ": " + p.name}
                title={t("Movement")}
                disabled={!onChangeMovement}
                onChange={(e) =>
                  onChangeMovement?.(p.id, e.target.value as MovementMode)
                }
                style={{ padding: "4px 8px", borderRadius: 4, fontSize: 12 }}
              >
                {MOVEMENT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode === "free"
                      ? t("Free movement")
                      : mode === "no-move"
                        ? t("No move")
                        : t("NMPZ")}
                  </option>
                ))}
              </select>
            )}
            {showHidden && (
              <span className={`badge ${p.hasHidden ? "good" : ""}`}>
                {p.hasHidden ? t(hiddenLabel) : "…"}
              </span>
            )}
            {showScore && (
              <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                {p.totalScore.toLocaleString()}
              </strong>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
