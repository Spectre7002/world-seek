"use client";

import { Lock } from "lucide-react";
import type { MovementMode, NmpzDuration, PublicPlayer } from "@/shared/types";
import { MOVEMENT_MODES, NMPZ_DURATIONS } from "@/shared/types";
import { emojiUrl } from "@/shared/emojis";
import { useLanguage } from "@/lib/language";

interface Props {
  players: PublicPlayer[];
  showScore?: boolean;
  showHidden?: boolean;
  hiddenLabel?: string;
  speakingIds?: Set<string>;
  showMovement?: boolean;
  movementEditable?: boolean;
  onChangeMovement?: (
    playerId: string,
    movementMode?: MovementMode,
    nmpzDuration?: NmpzDuration,
  ) => void;
}

export default function PlayerList({
  players,
  showScore,
  showHidden,
  hiddenLabel = "ready",
  speakingIds,
  showMovement,
  movementEditable,
  onChangeMovement,
}: Props) {
  const { t } = useLanguage();
  return (
    <div
      className="stack"
      style={{ gap: 6, maxHeight: "50vh", overflowY: "auto" }}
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
          <div
            className="row"
            style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}
          >
            {movementEditable ? (
              <>
                <select
                  value={p.movementMode}
                  aria-label={t("Movement") + ": " + p.name}
                  title={t("Movement")}
                  disabled={!onChangeMovement}
                  onChange={(e) =>
                    onChangeMovement?.(p.id, e.target.value as MovementMode)
                  }
                  style={{ padding: "4px 8px", fontSize: 12 }}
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
                {p.movementMode === "NMPZ" && (
                  <select
                    value={p.nmpzDuration ?? 0}
                    aria-label={t("NMPZ view time") + ": " + p.name}
                    title={t("NMPZ view time")}
                    disabled={!onChangeMovement}
                    onChange={(e) =>
                      onChangeMovement?.(
                        p.id,
                        undefined,
                        Number(e.target.value) as NmpzDuration,
                      )
                    }
                    style={{ padding: "4px 8px", fontSize: 12 }}
                  >
                    {NMPZ_DURATIONS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec === 0
                          ? `∞ (${t("No black screen")})`
                          : `${sec}${t("s_short")}`}
                      </option>
                    ))}
                  </select>
                )}
              </>
            ) : (
              showMovement &&
              p.movementMode !== "free" && (
                <span className="badge nmpz-lobby-badge">
                  {p.movementMode === "no-move" ? (
                    t("No move")
                  ) : (
                    <>
                      <Lock size={12} strokeWidth={1.5} aria-hidden="true" />
                      <span>
                        NMPZ
                        {(p.nmpzDuration ?? 0) > 0
                          ? ` · ${p.nmpzDuration}${t("s_short")}`
                          : ""}
                      </span>
                    </>
                  )}
                </span>
              )
            )}
            {showHidden && (
              <span className={`badge ${p.hasHidden ? "good" : ""}`}>
                {p.hasHidden ? t(hiddenLabel) : "…"}
              </span>
            )}
            {showScore && (
              <strong className="mono">{p.totalScore.toLocaleString()}</strong>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
