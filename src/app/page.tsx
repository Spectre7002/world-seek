"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, SlidersHorizontal, X, ArrowRight } from "lucide-react";
import { emitAck } from "@/lib/socket";
import { saveSession } from "@/lib/session";
import { getPlayerKey } from "@/lib/playerKey";
import { DEFAULT_EMOJI } from "@/shared/emojis";
import EmojiPicker from "@/components/EmojiPicker";
import SfxControl from "@/components/SfxControl";
import MusicControl from "@/components/MusicControl";
import type { CreateAck } from "@/shared/types";
import LanguageSwitch from "@/components/LanguageSwitch";
import { useLanguage } from "@/lib/language";
import { useDialog } from "@/lib/useDialog";

function WorldAtlasVisual({ t }: { t: (key: string) => string }) {
  return (
    <div className="home-atlas-card" aria-hidden="true">
      <div className="home-atlas-head">
        <span className="home-atlas-live">
          <span className="home-atlas-dot" />
          <span>{t("Open World · Street View")}</span>
        </span>
        <span className="mono">35.6762° N · 139.6503° E</span>
      </div>

      <div className="home-atlas-canvas">
        <svg
          className="home-atlas-svg"
          viewBox="0 0 640 360"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Coordinate graticule grid */}
          <g stroke="rgba(237,237,237,0.06)" strokeWidth="1">
            <line x1="0" y1="60" x2="640" y2="60" />
            <line x1="0" y1="120" x2="640" y2="120" />
            <line x1="0" y1="180" x2="640" y2="180" strokeDasharray="3 5" stroke="rgba(237,237,237,0.11)" />
            <line x1="0" y1="240" x2="640" y2="240" />
            <line x1="0" y1="300" x2="640" y2="300" />
            <line x1="80" y1="0" x2="80" y2="360" />
            <line x1="160" y1="0" x2="160" y2="360" />
            <line x1="240" y1="0" x2="240" y2="360" />
            <line x1="320" y1="0" x2="320" y2="360" strokeDasharray="3 5" stroke="rgba(237,237,237,0.11)" />
            <line x1="400" y1="0" x2="400" y2="360" />
            <line x1="480" y1="0" x2="480" y2="360" />
            <line x1="560" y1="0" x2="560" y2="360" />
          </g>

          {/* Simplified stylized continental silhouettes */}
          <g fill="#1c1d21" stroke="rgba(237,237,237,0.1)" strokeWidth="1">
            {/* North America */}
            <path d="M58 72 L126 56 L178 68 L192 98 L166 132 L144 156 L122 152 L96 122 L70 108 Z" />
            {/* South America */}
            <path d="M150 184 L188 188 L216 226 L194 282 L172 316 L158 292 L152 240 L140 210 Z" />
            {/* Europe */}
            <path d="M294 68 L348 56 L378 78 L368 112 L334 122 L302 114 L290 92 Z" />
            {/* Africa */}
            <path d="M296 134 L352 132 L384 166 L378 214 L354 268 L328 274 L310 226 L286 182 Z" />
            {/* Asia */}
            <path d="M382 64 L486 58 L556 84 L568 128 L528 164 L478 176 L432 162 L390 132 Z" />
            {/* Japan / East islands */}
            <path d="M558 118 L572 110 L578 124 L566 136 Z" />
            {/* Oceania */}
            <path d="M498 228 L560 224 L574 262 L542 284 L504 270 Z" />
          </g>

          {/* Search radius ring around hiding spot */}
          <circle
            cx="522"
            cy="126"
            r="38"
            fill="rgba(217,155,56,0.08)"
            stroke="rgba(217,155,56,0.45)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <circle
            cx="522"
            cy="126"
            r="16"
            fill="rgba(217,155,56,0.14)"
            stroke="rgba(217,155,56,0.6)"
            strokeWidth="1"
          />

          {/* Great-circle guess trajectory */}
          <path
            d="M332 106 Q426 68 522 126"
            stroke="#d99b38"
            strokeWidth="1.75"
            strokeDasharray="5 4"
            fill="none"
          />

          {/* Origin pin (hunter guess) */}
          <circle cx="332" cy="106" r="6" fill="#141415" stroke="#4cc38a" strokeWidth="2" />
          <circle cx="332" cy="106" r="2.2" fill="#4cc38a" />

          {/* Target pin (hiding spot) */}
          <circle cx="522" cy="126" r="6" fill="#141415" stroke="#d99b38" strokeWidth="2" />
          <circle cx="522" cy="126" r="2.2" fill="#d99b38" />

          {/* Subtle instrument crosshairs at target */}
          <g stroke="rgba(217,155,56,0.55)" strokeWidth="1">
            <line x1="522" y1="108" x2="522" y2="116" />
            <line x1="522" y1="136" x2="522" y2="144" />
            <line x1="504" y1="126" x2="512" y2="126" />
            <line x1="532" y1="126" x2="540" y2="126" />
          </g>

          {/* Scale ticks */}
          <g fill="#85858b" fontFamily="monospace" fontSize="10">
            <text x="12" y="176">0°</text>
            <text x="12" y="56">60°N</text>
            <text x="12" y="296">60°S</text>
            <text x="326" y="348">0°</text>
            <text x="486" y="348">120°E</text>
          </g>
        </svg>
      </div>

      <div className="home-atlas-telemetry">
        <div className="home-telemetry-cell">
          <span className="home-telemetry-label">{t("Game mode")}</span>
          <span className="home-telemetry-value">
            {t("Hide and Seek")} · {t("HP Mode")}
          </span>
        </div>
        <div className="home-telemetry-cell">
          <span className="home-telemetry-label">{t("Movement")}</span>
          <span className="home-telemetry-value">Move · NM · NMPZ</span>
        </div>
        <div className="home-telemetry-cell">
          <span className="home-telemetry-label">{t("Map")}</span>
          <span className="home-telemetry-value">{t("Whole world")}</span>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { t } = useLanguage();
  const router = useRouter();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(DEFAULT_EMOJI);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textChat, setTextChat] = useState(true);
  const [voiceChat, setVoiceChat] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [kicked, setKicked] = useState(false);

  const settingsDialogRef = useDialog<HTMLDivElement>(
    () => setSettingsOpen(false),
    settingsOpen,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("kicked") === "1") {
      setKicked(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  async function startGame() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await emitAck<CreateAck>("game:create", {
      gmName: name.trim(),
      gmEmoji: emoji,
      settings: { textChat, voiceChat },
      playerKey: getPlayerKey(),
    });
    if (!res.ok) {
      setError("The server is at capacity right now — please try again in a moment.");
      setBusy(false);
      return;
    }
    saveSession(res.code, {
      sessionToken: res.sessionToken,
      playerId: res.playerId,
    });
    router.push(`/game/${res.code}`);
  }

  function formatCode(raw: string): string {
    const letters = raw.toLowerCase().replace(/[^a-z]/g, "").slice(0, 6);
    if (letters.length < 3) return letters;
    if (letters.length === 3) {
      const deleting = raw.length < code.length;
      return deleting ? letters : `${letters}-`;
    }
    return `${letters.slice(0, 3)}-${letters.slice(3)}`;
  }

  function joinGame() {
    const c = code.trim().toLowerCase();
    if (!c) return;
    router.push(`/game/${encodeURIComponent(c)}`);
  }

  return (
    <div className="center-screen">
      <div className="home-page">
        <header className="home-nav">
          <Link href="/" className="home-brand">
            <img className="home-brand-mark" src="/icon.svg" alt="" />
            <span>World Seek</span>
          </Link>
          <div className="home-toolbar">
            <LanguageSwitch />
            <Link className="secondary" href="/stats">
              <BarChart3 size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>{t("Stats")}</span>
            </Link>
          </div>
        </header>

        {kicked && (
          <p className="home-notice" role="status">
            {t("You were removed from the game by a vote.")}
          </p>
        )}

        <main className="home-main-grid">
          <section className="home-hero">
            <div className="home-hero-copy">
              <h1 className="home-title">World Seek</h1>
              <p className="home-subhead">
                {t("Hide somewhere in the world. Let your friends find you on Street View.")}
              </p>
            </div>
            <WorldAtlasVisual t={t} />
          </section>

          <section className="home-forms">
            <div className="card stack">
              <div className="home-card-head">
                <h2 className="home-card-title">{t("Start a new game")}</h2>
                <span className="eyebrow">{t("Multiplayer")}</span>
              </div>

              <input
                className="player-name-input"
                placeholder={t("Your name")}
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && startGame()}
                name="player-name"
                autoComplete="off"
                data-1p-ignore
                data-lpignore="true"
                data-bwignore
              />

              <div className="stack" style={{ gap: 8 }}>
                <span className="eyebrow">{t("Pick your avatar")}</span>
                <EmojiPicker value={emoji} onChange={setEmoji} />
              </div>

              <div className="home-actions-row">
                <button
                  type="button"
                  className="btn-primary-large"
                  disabled={!name.trim() || busy}
                  onClick={startGame}
                >
                  <span>{busy ? t("Creating…") : t("Start game")}</span>
                  <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSettingsOpen(true)}
                  aria-label={t("Settings")}
                >
                  <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t("Settings")}</span>
                </button>
              </div>

              {error && (
                <p className="home-notice is-error" role="alert">
                  {t(error)}
                </p>
              )}
            </div>

            <div className="card stack" style={{ gap: 12 }}>
              <h2 className="home-card-title">{t("Join with a code")}</h2>
              <div className="home-join-row">
                <input
                  className="player-name-input code-input"
                  placeholder={t("e.g. abr-tyr")}
                  value={code}
                  maxLength={7}
                  onChange={(e) => setCode(formatCode(e.target.value))}
                  onKeyDown={(e) => e.key === "Enter" && joinGame()}
                />
                <button
                  type="button"
                  className="secondary"
                  disabled={!code.trim()}
                  onClick={joinGame}
                >
                  {t("Join game")}
                </button>
              </div>
            </div>
          </section>
        </main>

        <footer className="home-footer">
          <span>
            Initial mockup by{" "}
            <a href="https://ivanvilla.com" target="_blank" rel="noopener noreferrer">
              Ivan Villa
            </a>
            {" · Most of the game was implemented and further developed by the current maintainer"}
          </span>
          <a
            href="https://github.com/Spectre7002/world-seek"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source code on GitHub
          </a>
        </footer>
      </div>

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div
            ref={settingsDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("Settings")}
            className="modal stack"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ghost modal-x"
              onClick={() => setSettingsOpen(false)}
              aria-label={t("Close")}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h2 className="title" style={{ fontSize: 20 }}>
              {t("Settings")}
            </h2>

            <div className="stack" style={{ gap: 12 }}>
              <span className="eyebrow">{t("Game settings")}</span>
              <div className="chat-toggles">
                <label className="chat-toggle-row">
                  <span className="setting-label">{t("Text chat")}</span>
                  <button
                    type="button"
                    className={`toggle-btn${textChat ? " toggle-btn--on" : ""}`}
                    onClick={() => setTextChat((v) => !v)}
                    aria-pressed={textChat}
                  >
                    {textChat ? t("On") : t("Off")}
                  </button>
                </label>
                <label className="chat-toggle-row">
                  <span className="setting-label">{t("Voice chat")}</span>
                  <button
                    type="button"
                    className={`toggle-btn${voiceChat ? " toggle-btn--on" : ""}`}
                    onClick={() => setVoiceChat((v) => !v)}
                    aria-pressed={voiceChat}
                  >
                    {voiceChat ? t("On") : t("Off")}
                  </button>
                </label>
              </div>
            </div>

            <div className="settings-divider" />

            <div className="stack" style={{ gap: 12 }}>
              <span className="eyebrow">{t("Your settings")}</span>
              <SfxControl />
              <MusicControl />
            </div>

            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button
                type="button"
                className="secondary"
                onClick={() => setSettingsOpen(false)}
              >
                {t("Done")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
