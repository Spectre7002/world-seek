"use client";

import { useRef, useState } from "react";
import { Eye } from "lucide-react";
import type { HidingSpot, LatLng, PublicState } from "@/shared/types";
import EmojiStill from "./EmojiStill";
import MapPicker from "./MapPicker";
import StreetView, { type ResolvedPano } from "./StreetView";
import PlayerList from "./PlayerList";
import WaitingBar from "./WaitingBar";
import Timer from "./Timer";
import FloatingMap from "./FloatingMap";
import { useLanguage } from "@/lib/language";

interface Props {
  state: PublicState;
  onHide: (spot: HidingSpot) => void;
  /** Timer expired with no valid spot: let the server pick a covered location. */
  onAutoHide: () => void;
  onValidateHide: (spot: HidingSpot) => Promise<{ ok: boolean; spot?: HidingSpot; reason?: string }>;
  speakingIds?: Set<string>;
}

type Coverage = "unknown" | "checking" | "ok" | "none";

export default function HidingPhase(props: Props) {
  const { t } = useLanguage();
  const state = props.state;
  const onHide = props.onHide;
  const onAutoHide = props.onAutoHide;
  const onValidateHide = props.onValidateHide;
  const speakingIds = props.speakingIds;

  const [query, setQuery] = useState<LatLng | null>(null);
  const [queryRadius, setQueryRadius] = useState(500);
  const [resolved, setResolved] = useState<ResolvedPano | null>(null);
  const [coverage, setCoverage] = useState<Coverage>("unknown");
  const [mapValidation, setMapValidation] = useState<"unknown" | "checking" | "ok" | "outside_map" | "outside_selected_country" | "outside_selected_region" | "not_official_road">("unknown");
  const validationSeqRef = useRef(0);

  // A late joiner has no seat, so they cannot pick a spot. Show the same
  // waiting screen a hidden player sees, with spectator copy.
  if (state.youAreSpectator) {
    return (
      <div className="center-screen">
        <div className="stack" style={{ width: "min(440px, 100%)", gap: 16 }}>
          <div className="row" style={{ gap: 10 }}>
            <Eye size={22} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--accent)" }} />
            <h1 className="title">{t("Spectating")}</h1>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            {t("You joined mid-game, so you're watching this one. You'll get a seat in the next game.")}
          </p>
          <div className="card stack">
            <WaitingBar
              label={t("Players hidden")}
              current={state.hiddenCount}
              total={state.expectedHiders}
            />
            <PlayerList
              players={state.players}
              showHidden
              hiddenLabel="hidden"
              speakingIds={speakingIds}
            />
          </div>
        </div>
      </div>
    );
  }

  if (state.youHaveHidden) {
    return (
      <div className="center-screen">
        <div className="stack" style={{ width: "min(440px, 100%)", gap: 16 }}>
          <h1 className="title">{t("You're hidden 🫣")}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t("Waiting for everyone to pick a hiding spot.")}
          </p>
          <div className="card stack">
            <WaitingBar
              label={t("Players hidden")}
              current={state.hiddenCount}
              total={state.expectedHiders}
            />
            <PlayerList
              players={state.players}
              showHidden
              hiddenLabel="hidden"
              speakingIds={speakingIds}
            />
          </div>
        </div>
      </div>
    );
  }

  function pick(p: LatLng, zoom: number) {
    validationSeqRef.current += 1;
    setQuery(p);
    void zoom;
    setQueryRadius(500);
    setResolved(null);
    setCoverage("checking");
    setMapValidation("checking");
  }

  function onPano(res: ResolvedPano | null) {
    const seq = ++validationSeqRef.current;
    if (!res) {
      setResolved(null);
      setCoverage("none");
      setMapValidation("outside_map");
      return;
    }
    // Use the actual Street View road coordinate so the pin visibly snaps to it.
    setResolved(res);
    setCoverage("ok");
    setMapValidation("checking");
    const selectedPoint = {
      lat: res.lat,
      lng: res.lng,
      panoId: res.panoId,
    };
    onValidateHide(selectedPoint).then((result) => {
      if (seq !== validationSeqRef.current) return;
      if (result.ok) {
        setMapValidation("ok");
      } else {
        setMapValidation(
          result.reason === "Нельзя спрятаться за пределами выбранной страны"
            ? "outside_selected_country"
            : result.reason === "Нельзя спрятаться за пределами выбранного региона"
            ? "outside_selected_region"
            : (result.reason as typeof mapValidation) || "outside_map",
        );
      }
    });
  }

  function confirm() {
    if (resolved && coverage === "ok" && mapValidation === "ok") {
      onHide({ lat: resolved.lat, lng: resolved.lng, panoId: resolved.panoId });
    }
  }

  function handleTimeUp() {
    if (resolved && coverage === "ok" && mapValidation === "ok") {
      confirm();
      return;
    }
    // No valid spot chosen in time. The server also expires the phase on its
    // own clock, so this is a courtesy that gets the player's own spot in
    // before the server drops them somewhere random.
    onAutoHide();
  }

  const canHide = !!resolved && coverage === "ok" && mapValidation === "ok";
  const markerSpot: LatLng | null = resolved
    ? { lat: resolved.lat, lng: resolved.lng }
    : query;

  const hidingTime = state.settings.hidingTimeLimit || 0;

  return (
    <div className="full-bleed">
      <div className="round-play">
        <div className="round-streetview">
          {query ? (
            <StreetView
              mode="position"
              position={query}
              radius={queryRadius}
              selectedMap={state.settings.selectedMap}
              allowUnofficialCoverage={state.settings.allowUnofficialCoverage}
              onPano={onPano}
              onPanoError={(reason) => {
                validationSeqRef.current += 1;
                setCoverage(reason === "none" ? "none" : "ok");
                setMapValidation(reason === "not_official_road" ? "not_official_road" : "outside_map");
              }}
            />
          ) : mapValidation === "checking" ? (
            <span className="muted">{t("Checking selected map…")}</span>
          ) : mapValidation === "outside_map" ? (
            <span style={{ color: "var(--warn)" }}>{t("You cannot hide here: outside the selected region.")}</span>
          ) : mapValidation === "outside_selected_country" ? (
            <span style={{ color: "var(--warn)" }}>{t("Нельзя спрятаться за пределами выбранной страны")}</span>
          ) : mapValidation === "outside_selected_region" ? (
            <span style={{ color: "var(--warn)" }}>{t("Нельзя спрятаться за пределами выбранного региона")}</span>
          ) : (
            <div className="hiding-preview-prompt">{t("Choose a spot on the map to load Street View.")}</div>
          )}
          <div className="round-hud">
            <span>{resolved ? t("Choose your hiding spot") : t("First, choose a spot on the map")}</span>
            {(hidingTime > 0 || state.deadlineAt != null) && (
              <Timer
                seconds={hidingTime}
                deadlineAt={state.deadlineAt}
                onExpire={handleTimeUp}
              />
            )}
          </div>

          <div className="roster" role="status" aria-label={t("Hiding status")}>
            <div className="roster-head">
              <span>{t("Hiding spots")}</span>
              <span className="roster-count">
                {state.hiddenCount}/{state.expectedHiders}
              </span>
            </div>
            <div className="roster-list">
              {/* Spectators have no seat, so they are never "picking" a spot. */}
              {state.players.filter(function (p) { return !p.spectator; }).map(function (p) {
                return (
                  <div
                    key={p.id}
                    className={`roster-player ${
                      p.hasHidden ? "is-hidden" : "is-waiting"
                    }${p.connected ? "" : " is-off"}`}
                    title={
                      p.name +
                      " — " +
                      (!p.connected
                        ? t("offline")
                        : p.hasHidden
                        ? t("hidden")
                        : t("still picking"))
                    }
                  >
                    <span className="roster-avatar" aria-hidden="true">
                      <EmojiStill emoji={p.emoji} className="emoji-img" />
                    </span>
                    <span className="roster-name">{p.name}</span>
                    <span className="roster-status">
                      {!p.connected ? t("off") : p.hasHidden ? t("hidden") : t("picking…")}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <FloatingMap title={t("Pick your hiding spot")} className="hiding-map-window">
          <MapPicker
            value={markerSpot}
            onChange={pick}
            markerIcon={state.youEmoji}
            coverage
            restriction={state.mapBounds}
          />
        </FloatingMap>
        {query && (
          <div className="overlay-bar hiding-confirm-bar">
            <span className="overlay-bar-msg">
              {coverage === "checking" ? (
                <span className="confirm-bar-prompt is-waiting">{t("Loading panorama…")}</span>
              ) : coverage === "none" ? (
                <span style={{ color: "var(--warn)" }}>{t("No Street View found nearby.")}</span>
              ) : mapValidation === "not_official_road" ? (
                <span style={{ color: "var(--warn)" }}>{t("You cannot hide here: official roads only.")}</span>
              ) : mapValidation === "outside_map" ? (
                <span style={{ color: "var(--warn)" }}>{t("You cannot hide here: outside the selected region.")}</span>
              ) : mapValidation === "outside_selected_country" ? (
                <span style={{ color: "var(--warn)" }}>{t("Нельзя спрятаться за пределами выбранной страны")}</span>
              ) : mapValidation === "outside_selected_region" ? (
                <span style={{ color: "var(--warn)" }}>{t("Нельзя спрятаться за пределами выбранного региона")}</span>
              ) : (
                <span className="confirm-bar-prompt">{t("Hide in this panorama?")}</span>
              )}
            </span>
            <button type="button" className="confirm-bar-btn" onClick={confirm} disabled={!canHide}>
              {t("Hide here")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}