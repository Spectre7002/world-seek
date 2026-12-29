"use client";

import { useState } from "react";
import { LogOut, Menu, SkipForward, UserX, X } from "lucide-react";
import type { PublicPlayer } from "@/shared/types";
import { emojiUrl } from "@/shared/emojis";
import SfxControl from "./SfxControl";
import { useLanguage } from "@/lib/language";
import { useDialog } from "@/lib/useDialog";

interface Props {
  isGameMaster: boolean;
  isSpectator?: boolean;
  onLeave: () => void;
  onClose: () => void;
  onForceAdvance?: () => void;
  canForceAdvance?: boolean;
  players?: PublicPlayer[];
  youId?: string;
  kickVotes?: Record<string, number>;
  kickVotesNeeded?: number;
  kickThresholds?: Record<string, number>;
  yourKickVotes?: string[];
  onVoteKick?: (targetId: string) => void;
}

export default function GameMenu({
  isGameMaster,
  isSpectator,
  onLeave,
  onClose,
  onForceAdvance,
  canForceAdvance,
  players,
  youId,
  kickVotes,
  kickVotesNeeded,
  kickThresholds,
  yourKickVotes,
  onVoteKick,
}: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [kicking, setKicking] = useState(false);

  const kickingRef = useDialog<HTMLDivElement>(() => setKicking(false), kicking);
  const confirmingRef = useDialog<HTMLDivElement>(() => setConfirming(false), confirming);

  const kickable = (players ?? []).filter(
    (p) => p.id !== youId && !p.isGameMaster,
  );
  const canKick = !isSpectator && Boolean(onVoteKick) && kickable.length > 0;

  return (
    <>
      {open && (
        <div className="game-menu-scrim" onClick={() => setOpen(false)} />
      )}

      <div className="game-menu">
        <button
          type="button"
          className="secondary game-menu-button"
          onClick={() => setOpen((o) => !o)}
          aria-label={t("Menu")}
          aria-expanded={open}
        >
          {open ? (
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Menu size={18} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>

        {open && (
          <div className="game-menu-panel stack">
            <div className="game-menu-row">
              <SfxControl />
            </div>
            {isGameMaster && canForceAdvance && onForceAdvance && (
              <button
                type="button"
                className="ghost game-menu-item"
                onClick={() => {
                  setOpen(false);
                  onForceAdvance();
                }}
              >
                <SkipForward size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{t("Skip phase")}</span>
              </button>
            )}
            {canKick && (
              <button
                type="button"
                className="ghost game-menu-item"
                onClick={() => {
                  setOpen(false);
                  setKicking(true);
                }}
              >
                <UserX size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{t("Vote to kick")}</span>
              </button>
            )}
            <button
              type="button"
              className="ghost game-menu-item game-menu-item--danger"
              onClick={() => {
                setOpen(false);
                setConfirming(true);
              }}
            >
              <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>{isGameMaster ? t("Close game") : t("Exit game")}</span>
            </button>
          </div>
        )}
      </div>

      {kicking && (
        <div className="modal-backdrop" onClick={() => setKicking(false)}>
          <div
            ref={kickingRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("Vote to kick")}
            className="modal stack"
            style={{ width: "min(480px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ghost modal-x"
              onClick={() => setKicking(false)}
              aria-label={t("Cancel")}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h2 className="title" style={{ fontSize: 20 }}>
              {t("Vote to kick")}
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              {t("A player is removed once enough votes are in. The host's vote counts double.")}
            </p>
            <div className="stack" style={{ gap: 8 }}>
              {kickable.map((p) => {
                const votes = kickVotes?.[p.id] ?? 0;
                const needed = kickThresholds?.[p.id] ?? kickVotesNeeded ?? 0;
                const alreadyVoted = Boolean(yourKickVotes?.includes(p.id));
                return (
                  <div key={p.id} className="player-row">
                    <div className="row" style={{ gap: 8 }}>
                      <span className="roster-avatar" aria-hidden="true">
                        <img className="emoji-img" src={emojiUrl(p.emoji)} alt="" />
                      </span>
                      <strong>{p.name}</strong>
                      {votes > 0 && needed > 0 && (
                        <span className="badge">
                          {votes}/{needed}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="secondary"
                      disabled={alreadyVoted}
                      onClick={() => onVoteKick?.(p.id)}
                    >
                      {alreadyVoted ? t("Voted") : t("Vote")}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button
                type="button"
                className="secondary"
                onClick={() => setKicking(false)}
              >
                {t("Done")}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirming && (
        <div className="modal-backdrop" onClick={() => setConfirming(false)}>
          <div
            ref={confirmingRef}
            role="dialog"
            aria-modal="true"
            aria-label={isGameMaster ? t("Close game?") : t("Exit game?")}
            className="modal stack"
            style={{ width: "min(460px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ghost modal-x"
              onClick={() => setConfirming(false)}
              aria-label={t("Cancel")}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h2 className="title" style={{ fontSize: 20 }}>
              {isGameMaster ? t("Close game?") : t("Exit game?")}
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              {isGameMaster
                ? t("This ends the game for everyone and sends all players back to the home page.")
                : t("You'll go back to the home page. The other players keep playing.")}
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="secondary"
                style={{ flex: 1 }}
                onClick={() => setConfirming(false)}
              >
                {t("Cancel")}
              </button>
              <button
                type="button"
                className="danger-btn"
                style={{ flex: 1 }}
                onClick={isGameMaster ? onClose : onLeave}
              >
                {isGameMaster ? t("Close game for everyone") : t("Exit game")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
