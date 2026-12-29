"use client";

import { useEffect, useRef, useState } from "react";
import {
  getMusicSettings,
  MUSIC_SETTINGS_EVENT,
  type MusicSettings,
} from "@/lib/musicSettings";

const MUSIC_SRC = "/music/background.mp3";
let musicAvailabilityPromise: Promise<boolean> | null = null;

function checkMusicAvailable(): Promise<boolean> {
  if (!musicAvailabilityPromise) {
    musicAvailabilityPromise = fetch(MUSIC_SRC, { method: "HEAD" })
      .then((res) => res.ok)
      .catch(() => false);
  }
  return musicAvailabilityPromise;
}

export default function AmbientMusic(props: { active: boolean }) {
  const [settings, setSettings] = useState<MusicSettings>({ enabled: true, volume: 0.16 });
  const [available, setAvailable] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const enabled = settings.enabled;

  useEffect(() => {
    let mounted = true;
    void checkMusicAvailable().then((ok) => {
      if (mounted) setAvailable(ok);
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function play() {
    const audio = audioRef.current;
    if (!audio || !audio.paused) return;
    try {
      await audio.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotAllowedError")) {
        console.error("Unable to play background music.", error);
      }
    }
  }

  useEffect(() => {
    function syncSettings() {
      const nextSettings = getMusicSettings();
      setSettings(nextSettings);
      const audio = audioRef.current;
      if (!audio) return;
      audio.volume = nextSettings.volume;
      if (props.active && nextSettings.enabled) void play();
    }
    syncSettings();
    window.addEventListener(MUSIC_SETTINGS_EVENT, syncSettings);
    return () => window.removeEventListener(MUSIC_SETTINGS_EVENT, syncSettings);
  }, [props.active]);

  useEffect(() => {
    if (!available) return;
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = settings.volume;

    if (!props.active) {
      audio.pause();
    } else if (!enabled) {
      audio.pause();
    } else {
      void play();
    }
  }, [props.active, enabled, settings.volume, available]);

  if (!props.active || !available) return null;

  return (
    <audio
      className="ambient-audio"
      ref={audioRef}
      src={MUSIC_SRC}
      loop
      preload="none"
    />
  );
}
