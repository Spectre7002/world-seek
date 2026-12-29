"use client";

import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import { Check, Copy, Minus, Play, Plus, QrCode, X } from "lucide-react";
import type {
  CaseTierKey,
  MapId,
  MovementMode,
  NmpzDuration,
  PublicState,
  Settings,
} from "@/shared/types";
import { CASE_TIER_KEYS, MOVEMENT_MODES, NMPZ_DURATIONS } from "@/shared/types";
import PlayerList from "./PlayerList";
import LanguageSwitch from "./LanguageSwitch";
import { useLanguage } from "@/lib/language";
import MapSelector from "./MapSelector";

interface Props {
  state: PublicState;
  onStart: () => void;
  onUpdateSettings?: (settings: Partial<Settings>) => void;
  onUpdatePlayerMovement?: (
    playerId: string,
    movementMode?: MovementMode,
    nmpzDuration?: NmpzDuration,
  ) => void;
  speakingIds?: Set<string>;
}

export default function Lobby(props: Props) {
  const state = props.state;
  const { t } = useLanguage();
  const onStart = props.onStart;
  const onUpdateSettings = props.onUpdateSettings;
  const speakingIds = props.speakingIds;

  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);

  const isGM = state.youAreGameMaster;
  const seatedCount = state.players.filter((p) => !p.spectator).length;
  const connectedSeatedCount = state.players.filter((p) => !p.spectator && p.connected).length;
  const isSolo = connectedSeatedCount < 2;
  const gameUrl = typeof window !== "undefined" ? window.location.href : "";

  function copyLink() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(gameUrl).then(function () {
        setCopied(true);
        setTimeout(function () {
          setCopied(false);
        }, 1500);
      });
    }
  }

  function changeRounds(delta: number) {
    if (!onUpdateSettings) return;
    const current = state.settings.multiplayerCycles || 5;
    const nextVal = Math.max(1, Math.min(10, current + delta));
    onUpdateSettings({ multiplayerCycles: nextVal, soloRounds: nextVal });
  }

  function changeHidingTime(delta: number) {
    if (!onUpdateSettings) return;
    const current = state.settings.hidingTimeLimit || 0;
    const nextVal = Math.max(0, Math.min(300, current + delta));
    onUpdateSettings({ hidingTimeLimit: nextVal });
  }

  function changeFindingTime(delta: number) {
    if (!onUpdateSettings) return;
    const current = state.settings.findingTimeLimit || 0;
    const nextVal = Math.max(0, Math.min(300, current + delta));
    onUpdateSettings({ findingTimeLimit: nextVal });
  }

  function toggleUnofficialCoverage() {
    if (onUpdateSettings) {
      onUpdateSettings({
        allowUnofficialCoverage: !state.settings.allowUnofficialCoverage,
      });
    }
  }

  function toggleCheats() {
    if (onUpdateSettings) {
      onUpdateSettings({ cheatsEnabled: !state.settings.cheatsEnabled });
    }
  }

  function toggleCase() {
    if (onUpdateSettings) {
      onUpdateSettings({ caseEnabled: !state.settings.caseEnabled });
    }
  }

  function toggleTextChat() {
    if (onUpdateSettings) {
      onUpdateSettings({ textChat: !state.settings.textChat });
    }
  }

  function toggleVoiceChat() {
    if (onUpdateSettings) {
      onUpdateSettings({ voiceChat: !state.settings.voiceChat });
    }
  }

  const enabledTiers: CaseTierKey[] =
    state.settings.caseTiers && state.settings.caseTiers.length > 0
      ? state.settings.caseTiers
      : CASE_TIER_KEYS;

  function toggleCaseTier(tier: CaseTierKey) {
    if (!onUpdateSettings) return;
    const isOn = enabledTiers.includes(tier);
    if (isOn && enabledTiers.length === 1) return;
    const next = isOn
      ? enabledTiers.filter((k) => k !== tier)
      : CASE_TIER_KEYS.filter((k) => k === tier || enabledTiers.includes(k));
    onUpdateSettings({ caseTiers: next });
  }

  function selectGameMode(gameMode: "classic" | "hp") {
    if (onUpdateSettings && state.settings.gameMode !== gameMode) {
      onUpdateSettings({
        gameMode,
        ...(gameMode === "hp" ? { hidingTimeLimit: 0 } : {}),
      });
    }
  }

  function selectMovementMode(movementMode: MovementMode) {
    if (onUpdateSettings && state.settings.movementMode !== movementMode) {
      onUpdateSettings({ movementMode });
    }
  }

  function selectNmpzDuration(nmpzDuration: NmpzDuration) {
    if (onUpdateSettings && (state.settings.nmpzDuration ?? 0) !== nmpzDuration) {
      onUpdateSettings({ nmpzDuration });
    }
  }

  const seed = state.settings.seed ?? "";
  const isDaily = seed.startsWith("daily-");
  const [seedDraft, setSeedDraft] = useState(seed);

  useEffect(() => {
    setSeedDraft(seed);
  }, [seed]);

  function applySeed() {
    if (!onUpdateSettings) return;
    onUpdateSettings({ seed: seedDraft.trim() });
  }

  function useDailySeed() {
    if (!onUpdateSettings) return;
    onUpdateSettings({ seed: "daily" });
  }

  function useRandomSeed() {
    if (!onUpdateSettings) return;
    onUpdateSettings({ seed: "random" });
  }

  function clearSeed() {
    if (!onUpdateSettings) return;
    onUpdateSettings({ seed: "" });
  }

  function renderTime(seconds: number) {
    if (seconds === 0) {
      return (
        <span className="time-unlimited">
          <span className="infinity-glyph">∞</span>
          <span>({t("No limit")})</span>
        </span>
      );
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0 && secs > 0) {
      return mins + t(" min ") + secs + t(" sec");
    }
    if (mins > 0) {
      return mins + t(" min");
    }
    return secs + t(" sec");
  }

  const currentRoundsVal = state.settings.multiplayerCycles || 5;
  const hidingTimeVal = state.settings.hidingTimeLimit || 0;
  const findingTimeVal = state.settings.findingTimeLimit || 0;

  return (
    <>
      <div className="center-screen">
        <div className="stack lobby-shell">
          <div className="lobby-header">
            <div className="row" style={{ gap: 12 }}>
              <h1 className="title">{t("Game lobby")}</h1>
              <span className="badge good">
                {isSolo ? t("Solo mode") : state.is1v1 ? t("1v1 Duel") : t("Multiplayer")}
              </span>
            </div>
            <LanguageSwitch />
          </div>

          <div className="lobby-invite-bar">
            <span className="code-pill">{state.code}</span>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="secondary qr-button"
                onClick={() => setShowQR(true)}
                aria-label={t("Show QR code")}
              >
                <QrCode size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button type="button" className="secondary" onClick={copyLink}>
                {copied ? (
                  <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>{copied ? t("Copied!") : t("Copy link")}</span>
              </button>
            </div>
          </div>

          <div className="card stack" style={{ gap: 12 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="eyebrow">
                {t("Players")} ({seatedCount})
              </span>
              <span className="mono muted">
                {seatedCount}/10 {t("participants")}
              </span>
            </div>
            <PlayerList
              players={state.players}
              speakingIds={speakingIds}
              showMovement
              movementEditable={isGM}
              onChangeMovement={props.onUpdatePlayerMovement}
            />
          </div>

          <div className="lobby-settings-grid">
            {/* Left column: core match settings */}
            <div className="card stack" style={{ gap: 16 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="eyebrow">{t("Match settings ⚙️")}</span>
                {!isGM && <span className="badge">{t("Host only")}</span>}
              </div>

              {state.settings.gameMode !== "hp" && (
                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Number of rounds")}</span>
                    <span className="setting-desc">
                      {isSolo
                        ? t("Locations to guess per game")
                        : t("Hide-and-seek cycles per game")}
                    </span>
                  </div>
                  {isGM ? (
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        onClick={() => changeRounds(-1)}
                        disabled={currentRoundsVal <= 1}
                        aria-label="Decrease rounds"
                      >
                        <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <span className="stepper-val">{currentRoundsVal}</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        onClick={() => changeRounds(1)}
                        disabled={currentRoundsVal >= 10}
                        aria-label="Increase rounds"
                      >
                        <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <span className="setting-value-static">
                      {currentRoundsVal} {t("rounds")}
                    </span>
                  )}
                </div>
              )}

              {state.settings.gameMode !== "hp" && !isSolo && (
                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Hiding timer")}</span>
                    <span className="setting-desc">{t("Time to choose a spot")}</span>
                  </div>
                  {isGM ? (
                    <div className="stepper-control">
                      <button
                        type="button"
                        className="stepper-btn"
                        onClick={() => changeHidingTime(-15)}
                        disabled={hidingTimeVal <= 0}
                        aria-label="Decrease hiding timer"
                      >
                        <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <span className="stepper-val-text">{renderTime(hidingTimeVal)}</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        onClick={() => changeHidingTime(15)}
                        disabled={hidingTimeVal >= 300}
                        aria-label="Increase hiding timer"
                      >
                        <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <span className="setting-value-static">{renderTime(hidingTimeVal)}</span>
                  )}
                </div>
              )}

              <div className="setting-row">
                <div className="setting-info">
                  <span className="setting-label">{t("Finding timer")}</span>
                  <span className="setting-desc">{t("Time to make a guess")}</span>
                </div>
                {isGM ? (
                  <div className="stepper-control">
                    <button
                      type="button"
                      className="stepper-btn"
                      onClick={() => changeFindingTime(-15)}
                      disabled={findingTimeVal <= 0}
                      aria-label="Decrease finding timer"
                    >
                      <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <span className="stepper-val-text">{renderTime(findingTimeVal)}</span>
                    <button
                      type="button"
                      className="stepper-btn"
                      onClick={() => changeFindingTime(15)}
                      disabled={findingTimeVal >= 300}
                      aria-label="Increase finding timer"
                    >
                      <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <span className="setting-value-static">{renderTime(findingTimeVal)}</span>
                )}
              </div>

              <div className="setting-row">
                <div className="setting-info">
                  <span className="setting-label">{t("Game mode")}</span>
                  <span className="setting-desc">{t("Classic (Points) / HP Mode (Health)")}</span>
                </div>
                <div className="game-mode-buttons" role="group" aria-label={t("Game mode")}>
                  <button
                    type="button"
                    className={`coverage-toggle${state.settings.gameMode === "classic" ? " is-on" : ""}`}
                    aria-pressed={state.settings.gameMode === "classic"}
                    disabled={!isGM}
                    onClick={() => selectGameMode("classic")}
                  >
                    {isSolo ? t("Classic") : t("Hide and Seek")}
                  </button>
                  <button
                    type="button"
                    className={`coverage-toggle${state.settings.gameMode === "hp" ? " is-on" : ""}`}
                    aria-pressed={state.settings.gameMode === "hp"}
                    disabled={!isGM || isSolo}
                    onClick={() => selectGameMode("hp")}
                  >
                    {t("HP Mode")}
                  </button>
                </div>
              </div>

              <div className="setting-row setting-row--stacked">
                <div className="setting-info">
                  <span className="setting-label">{t("Movement")}</span>
                  <span className="setting-desc">
                    {t("NMPZ locks the panorama: no walking, and optionally no looking around.")}
                  </span>
                </div>
                <div className="game-mode-buttons" role="group" aria-label={t("Movement")}>
                  {MOVEMENT_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`coverage-toggle${
                        state.settings.movementMode === mode ? " is-on" : ""
                      }`}
                      aria-pressed={state.settings.movementMode === mode}
                      disabled={!isGM}
                      onClick={() => selectMovementMode(mode)}
                    >
                      {mode === "free"
                        ? t("Free movement")
                        : mode === "no-move"
                          ? t("No move")
                          : t("NMPZ")}
                    </button>
                  ))}
                </div>
              </div>

              {state.settings.movementMode === "NMPZ" && (
                <div className="setting-row setting-row--stacked">
                  <div className="setting-info">
                    <span className="setting-label">{t("NMPZ view time")}</span>
                    <span className="setting-desc">
                      {t("How long Street View stays visible before turning black")}
                    </span>
                  </div>
                  <div className="nmpz-time-list" role="group" aria-label={t("NMPZ view time")}>
                    {NMPZ_DURATIONS.map((sec) => {
                      const active = (state.settings.nmpzDuration ?? 0) === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          className={`coverage-toggle nmpz-time-chip${active ? " is-on" : ""}${
                            sec === 0 ? " nmpz-time-chip--infinity" : ""
                          }`}
                          aria-pressed={active}
                          disabled={!isGM}
                          title={sec === 0 ? t("No black screen") : undefined}
                          onClick={() => selectNmpzDuration(sec)}
                        >
                          {sec === 0 ? (
                            <span className="infinity-glyph">∞</span>
                          ) : (
                            `${sec}${t("s_short")}`
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {!isSolo && (
                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Allow unofficial coverage")}</span>
                    <span className="setting-desc">
                      {t("Buildings and unofficial photospheres for hiding spots")}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`coverage-toggle${state.settings.allowUnofficialCoverage ? " is-on" : ""}`}
                    role="switch"
                    aria-checked={state.settings.allowUnofficialCoverage}
                    disabled={!isGM}
                    onClick={toggleUnofficialCoverage}
                  >
                    {state.settings.allowUnofficialCoverage
                      ? t("Official and unofficial")
                      : t("Official only")}
                  </button>
                </div>
              )}
            </div>

            {/* Right column: Map & additional features */}
            <div className="stack" style={{ gap: 16 }}>
              <div className="card stack map-settings-card" style={{ gap: 16 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div className="setting-info">
                    <span className="setting-label">{t("Map")}</span>
                    <span className="setting-desc">{t("Location pool for this game")}</span>
                  </div>
                  {!isGM && <span className="badge">{t("Host only")}</span>}
                </div>
                <MapSelector
                  catalog={state.maps}
                  value={state.settings.selectedMap}
                  disabled={!isGM}
                  onChange={function (mapId: MapId) {
                    if (onUpdateSettings) onUpdateSettings({ selectedMap: mapId });
                  }}
                />
              </div>

              <div className="card stack" style={{ gap: 16 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="eyebrow">{t("Additional 🌟")}</span>
                  {!isGM && <span className="badge">{t("Host only")}</span>}
                </div>

                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Text chat")}</span>
                    <span className="setting-desc">
                      {t("In-game text messages and system notices")}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`coverage-toggle${state.settings.textChat ? " is-on" : ""}`}
                    role="switch"
                    aria-checked={state.settings.textChat}
                    disabled={!isGM}
                    onClick={toggleTextChat}
                  >
                    {state.settings.textChat ? t("Enabled") : t("Disabled")}
                  </button>
                </div>

                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Voice chat")}</span>
                    <span className="setting-desc">
                      {t("Real-time WebRTC voice channel")}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`coverage-toggle${state.settings.voiceChat ? " is-on" : ""}`}
                    role="switch"
                    aria-checked={state.settings.voiceChat}
                    disabled={!isGM}
                    onClick={toggleVoiceChat}
                  >
                    {state.settings.voiceChat ? t("Enabled") : t("Disabled")}
                  </button>
                </div>

                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Enable Cheats 🔮")}</span>
                    <span className="setting-desc">
                      {t("Opens the menu for adjusting target offset and radius")}
                    </span>
                  </div>
                  <div>
                    <button
                      type="button"
                      className={`coverage-toggle${state.settings.cheatsEnabled ? " is-on" : ""}`}
                      role="switch"
                      aria-checked={state.settings.cheatsEnabled}
                      disabled={!isGM}
                      onClick={toggleCheats}
                    >
                      {state.settings.cheatsEnabled ? t("Enabled") : t("Disabled")}
                    </button>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-info">
                    <span className="setting-label">{t("Special Case 🎁")}</span>
                    <span className="setting-desc">{t("Random rewards / odds")}</span>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <select
                      value={state.settings.caseOddsMode}
                      onChange={(e) =>
                        onUpdateSettings &&
                        onUpdateSettings({ caseOddsMode: e.target.value as any })
                      }
                      disabled={!isGM}
                    >
                      <option value="standard">{t("Standard")}</option>
                      <option value="better_odds">{t("Better")}</option>
                    </select>
                    <button
                      type="button"
                      className={`coverage-toggle${state.settings.caseEnabled ? " is-on" : ""}`}
                      role="switch"
                      aria-checked={state.settings.caseEnabled}
                      disabled={!isGM}
                      onClick={toggleCase}
                    >
                      {state.settings.caseEnabled ? t("Enabled") : t("Disabled")}
                    </button>
                  </div>
                </div>

                {state.settings.caseEnabled && (
                  <div className="setting-row setting-row--stacked">
                    <div className="setting-info">
                      <span className="setting-label">{t("Case tiers")}</span>
                      <span className="setting-desc">
                        {t("Which rarities can drop from a case")}
                      </span>
                    </div>
                    <div className="case-tier-list" role="group" aria-label={t("Case tiers")}>
                      {CASE_TIER_KEYS.map((tier) => {
                        const on = enabledTiers.includes(tier);
                        return (
                          <button
                            key={tier}
                            type="button"
                            className={`case-tier-chip${on ? " is-on" : ""}`}
                            aria-pressed={on}
                            disabled={!isGM || (on && enabledTiers.length === 1)}
                            onClick={() => toggleCaseTier(tier)}
                          >
                            {t(tier)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {state.settings.gameMode !== "classic" || isSolo ? (
                  <div className="setting-row setting-row--stacked">
                    <div className="setting-info">
                      <span className="setting-label">{t("Seed / daily challenge")}</span>
                      <span className="setting-desc">
                        {t("Same seed, same locations. Leave empty for random.")}
                      </span>
                    </div>
                    <div className="seed-controls">
                      <input
                        className="seed-input"
                        value={seedDraft}
                        maxLength={40}
                        placeholder={t("random")}
                        disabled={!isGM}
                        aria-label={t("Seed")}
                        onChange={(e) => setSeedDraft(e.target.value)}
                        onBlur={applySeed}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") applySeed();
                        }}
                      />
                      <button
                        type="button"
                        className={`coverage-toggle${isDaily ? " is-on" : ""}`}
                        disabled={!isGM}
                        onClick={useDailySeed}
                      >
                        {t("Daily")}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={!isGM}
                        onClick={useRandomSeed}
                      >
                        {t("Random")}
                      </button>
                      {seed && (
                        <button
                          type="button"
                          className="ghost"
                          disabled={!isGM}
                          onClick={clearSeed}
                        >
                          {t("Clear")}
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {isGM ? (
            <div className="card stack lobby-start-card" style={{ gap: 8 }}>
              <button type="button" className="btn-primary-large" onClick={onStart}>
                <Play size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {state.is1v1
                    ? t("Start 1v1 Duel")
                    : isSolo
                      ? t("Play solo")
                      : t("Start game")}
                </span>
              </button>
              {isSolo && (
                <p className="muted" style={{ margin: 0, textAlign: "center" }}>
                  {t(
                    "You're alone in the room. Guess locations picked by the server. Invite a friend to compete!",
                  )}
                </p>
              )}
            </div>
          ) : (
            <div className="card" style={{ textAlign: "center" }}>
              <p className="muted" style={{ margin: 0 }}>
                {t("Waiting for the host to start the game…")}
              </p>
            </div>
          )}
        </div>
      </div>

      {showQR && (
        <div className="qr-overlay" onClick={() => setShowQR(false)}>
          <button
            type="button"
            className="ghost modal-x"
            onClick={() => setShowQR(false)}
            aria-label={t("Close dialog")}
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <h2 className="title" style={{ fontSize: 22 }}>
            {t("Scan to join")}
          </h2>
          <div className="qr-code-wrap" onClick={(e) => e.stopPropagation()}>
            <QRCode
              value={gameUrl}
              size={220}
              fgColor="#141415"
              bgColor="#ffffff"
              style={{ width: "min(68vw, 48vh, 280px)", height: "auto", display: "block" }}
            />
          </div>
          <span className="code-pill">{state.code}</span>
        </div>
      )}
    </>
  );
}
