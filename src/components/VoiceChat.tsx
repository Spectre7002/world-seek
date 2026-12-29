"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Radio } from "lucide-react";
import type { PublicPlayer } from "@/shared/types";
import type { VoiceMode, VoiceChatHook } from "@/lib/useVoiceChat";
import VoiceSettings from "./VoiceSettings";

interface Props extends VoiceChatHook {
  myId: string;
  players: PublicPlayer[];
}

function ModeIcon({
  mode,
  pttActive,
  micReady,
}: {
  mode: VoiceMode;
  pttActive: boolean;
  micReady: boolean;
}) {
  if (!micReady) return <Mic size={18} strokeWidth={1.5} aria-hidden="true" />;
  switch (mode) {
    case "always-on":
      return <Mic size={18} strokeWidth={1.5} aria-hidden="true" />;
    case "push-to-talk":
      return pttActive ? (
        <Mic size={18} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Radio size={18} strokeWidth={1.5} aria-hidden="true" />
      );
    case "mute":
      return <MicOff size={18} strokeWidth={1.5} aria-hidden="true" />;
  }
}

export default function VoiceChat({
  myId,
  players,
  voiceMode,
  setVoiceMode,
  micDeviceId,
  changeMic,
  micError,
  micReady,
  pttActive,
  setPttActive,
  speakingIds,
  localAnalyserRef,
  getAudioCtx,
  peerAudio,
  setPeerVolume,
  togglePeerMute,
  pttKey,
  setPttKey,
}: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const rafRef = useRef<number>(0);
  const pttDownAtRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const transmittingRef = useRef(false);
  transmittingRef.current =
    voiceMode === "always-on" || (voiceMode === "push-to-talk" && pttActive);

  const isSpeaking = speakingIds.has(myId);

  useEffect(() => {
    if (!micReady) return;
    const btnEl = btnRef.current;

    function tick() {
      const analyser = localAnalyserRef.current;
      const btn = btnRef.current;
      if (!analyser || !btn) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (!transmittingRef.current) {
        btn.style.borderColor = "";
        btn.style.color = "";
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      const buf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const level = Math.min(1, rms * 30);
      if (level > 0.05) {
        btn.style.borderColor = "var(--good)";
        btn.style.color = "var(--good)";
      } else {
        btn.style.borderColor = "";
        btn.style.color = "";
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (btnEl) {
        btnEl.style.borderColor = "";
        btnEl.style.color = "";
      }
    };
  }, [micReady, localAnalyserRef]);

  function onPttDown(e: React.MouseEvent | React.TouchEvent) {
    if (voiceMode !== "push-to-talk") return;
    e.preventDefault();
    pttDownAtRef.current = Date.now();
    setPttActive(true);
  }

  function onPttUp() {
    if (voiceMode !== "push-to-talk") return;
    if (pttDownAtRef.current !== null && Date.now() - pttDownAtRef.current >= 180) {
      suppressNextClickRef.current = true;
    }
    pttDownAtRef.current = null;
    setPttActive(false);
  }

  function handleButtonClick() {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setSettingsOpen(true);
  }

  return (
    <>
      <div className="voice-strip">
        <button
          ref={btnRef}
          type="button"
          className={`voice-btn secondary${pttActive ? " voice-btn--active" : ""}${
            micError ? " voice-btn--error" : ""
          }`}
          title={micError ?? (voiceMode === "push-to-talk" ? "Hold to talk" : "Voice settings")}
          aria-label={`Voice chat — ${isSpeaking ? "speaking" : voiceMode}`}
          onClick={handleButtonClick}
          onMouseDown={onPttDown}
          onMouseUp={onPttUp}
          onMouseLeave={onPttUp}
          onTouchStart={onPttDown}
          onTouchEnd={onPttUp}
          onTouchCancel={onPttUp}
        >
          <ModeIcon mode={voiceMode} pttActive={pttActive} micReady={micReady} />
        </button>
      </div>

      {settingsOpen && (
        <VoiceSettings
          voiceMode={voiceMode}
          onSetVoiceMode={setVoiceMode}
          micDeviceId={micDeviceId}
          onChangeMic={changeMic}
          micError={micError}
          micReady={micReady}
          localAnalyserRef={localAnalyserRef}
          getAudioCtx={getAudioCtx}
          onClose={() => setSettingsOpen(false)}
          players={players}
          myId={myId}
          peerAudio={peerAudio}
          onSetPeerVolume={setPeerVolume}
          onTogglePeerMute={togglePeerMute}
          pttKey={pttKey}
          onSetPttKey={setPttKey}
        />
      )}
    </>
  );
}
