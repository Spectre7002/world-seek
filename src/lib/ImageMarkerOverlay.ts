"use client";

import { emojiUrl } from "@/shared/emojis";
import type { LatLng } from "@/shared/types";

// Precision teardrop map pin rendered via Google Maps OverlayView.
//
// The sharp tapered tip sits on the exact (lat, lng) click coordinate
// (`transform: translate(-50%, -100%)`), with a tiny pinpoint dot at the tip
// for 5K-level accuracy, while the player's emoji avatar (or the checkered
// finish flag for the real location) sits inside the upper circular medallion.

export interface ImageMarkerOptions {
  position: LatLng;
  /** Pin graphic mode: player emoji (default) or GeoGuessr-style finish flag. */
  variant?: "emoji" | "flag";
  /** Emoji id (see src/shared/emojis.ts). Required when variant is "emoji". */
  emoji?: string;
  /** Pin head width in px (height scales to ~1.36x). Defaults to 34. */
  size?: number;
  /** Teardrop rim color. Defaults to cartographic crimson (#e5484d). */
  color?: string;
  /** Optional hover tooltip (e.g. player name + distance). */
  title?: string;
  /** 0..1 marker opacity (e.g. a tentative, un-confirmed pin). Defaults to 1. */
  opacity?: number;
  draggable?: boolean;
  /** Streamed continuously while the marker is being dragged. */
  onDrag?: (p: LatLng) => void;
  onDragEnd?: (p: LatLng) => void;
  zIndex?: number;
}

export interface ImageMarker {
  setMap(map: google.maps.Map | null): void;
  setPosition(p: LatLng): void;
  setEmoji(emoji: string): void;
  setOpacity(o: number): void;
}

const SVG_NS = "http://www.w3.org/2000/svg";

// Lazy singleton because google.maps.OverlayView only exists after Maps loads.
let klass: (new (opts: ImageMarkerOptions) => ImageMarker) | null = null;

export function createImageMarker(opts: ImageMarkerOptions): ImageMarker {
  if (!klass) klass = buildClass();
  return new klass(opts);
}

function buildTeardropSvg(width: number, height: number, color: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 28 38");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("map-pin-svg");

  // Crisp light outer stroke so the pin stays legible over dark satellite/roads.
  const halo = document.createElementNS(SVG_NS, "path");
  halo.setAttribute(
    "d",
    "M14 1.5C7.1 1.5 1.5 7.1 1.5 14c0 8.9 10.7 19.8 12.1 21.2a.6.6 0 0 0 .8 0C15.8 33.8 26.5 22.9 26.5 14 26.5 7.1 20.9 1.5 14 1.5Z",
  );
  halo.setAttribute("fill", color);
  halo.setAttribute("stroke", "rgba(255, 255, 255, 0.94)");
  halo.setAttribute("stroke-width", "1.4");
  halo.setAttribute("stroke-linejoin", "round");
  svg.appendChild(halo);

  // Dark inner medallion that frames the enlarged emoji cleanly.
  const inner = document.createElementNS(SVG_NS, "circle");
  inner.setAttribute("cx", "14");
  inner.setAttribute("cy", "13.5");
  inner.setAttribute("r", "10.5");
  inner.setAttribute("fill", "#141415");
  svg.appendChild(inner);

  return svg;
}

function buildFinishFlagSvg(width: number, height: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 28 38");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("map-pin-svg");

  // GeoGuessr-style dark teardrop with crisp white rim.
  const body = document.createElementNS(SVG_NS, "path");
  body.setAttribute(
    "d",
    "M14 1.5C7.1 1.5 1.5 7.1 1.5 14c0 8.9 10.7 19.8 12.1 21.2a.6.6 0 0 0 .8 0C15.8 33.8 26.5 22.9 26.5 14 26.5 7.1 20.9 1.5 14 1.5Z",
  );
  body.setAttribute("fill", "#141415");
  body.setAttribute("stroke", "#ffffff");
  body.setAttribute("stroke-width", "1.8");
  body.setAttribute("stroke-linejoin", "round");
  svg.appendChild(body);

  // Bright medallion ringed with emerald accent so it stands out immediately.
  const medallion = document.createElementNS(SVG_NS, "circle");
  medallion.setAttribute("cx", "14");
  medallion.setAttribute("cy", "13.5");
  medallion.setAttribute("r", "10.2");
  medallion.setAttribute("fill", "#f8fafc");
  medallion.setAttribute("stroke", "#4cc38a");
  medallion.setAttribute("stroke-width", "1.2");
  svg.appendChild(medallion);

  // Tilted checkered finish flag (4x3 grid) inside the medallion.
  const group = document.createElementNS(SVG_NS, "g");
  group.setAttribute("transform", "translate(14, 13.5) rotate(-10) translate(-14, -13.5)");

  // Flagpole + brass finial
  const pole = document.createElementNS(SVG_NS, "line");
  pole.setAttribute("x1", "9.6");
  pole.setAttribute("y1", "8.2");
  pole.setAttribute("x2", "9.6");
  pole.setAttribute("y2", "20.2");
  pole.setAttribute("stroke", "#141415");
  pole.setAttribute("stroke-width", "1.5");
  pole.setAttribute("stroke-linecap", "round");
  group.appendChild(pole);

  const finial = document.createElementNS(SVG_NS, "circle");
  finial.setAttribute("cx", "9.6");
  finial.setAttribute("cy", "7.8");
  finial.setAttribute("r", "1.1");
  finial.setAttribute("fill", "#d99b38");
  finial.setAttribute("stroke", "#141415");
  finial.setAttribute("stroke-width", "0.5");
  group.appendChild(finial);

  // White flag backdrop + border
  const flagX = 10.4;
  const flagY = 8.4;
  const cols = 4;
  const rows = 3;
  const cellW = 2.45;
  const cellH = 2.35;

  const flagBg = document.createElementNS(SVG_NS, "rect");
  flagBg.setAttribute("x", String(flagX));
  flagBg.setAttribute("y", String(flagY));
  flagBg.setAttribute("width", String(cols * cellW));
  flagBg.setAttribute("height", String(rows * cellH));
  flagBg.setAttribute("rx", "0.8");
  flagBg.setAttribute("fill", "#ffffff");
  flagBg.setAttribute("stroke", "#141415");
  flagBg.setAttribute("stroke-width", "0.9");
  group.appendChild(flagBg);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 !== 0) continue;
      const cell = document.createElementNS(SVG_NS, "rect");
      cell.setAttribute("x", String(flagX + c * cellW));
      cell.setAttribute("y", String(flagY + r * cellH));
      cell.setAttribute("width", String(cellW));
      cell.setAttribute("height", String(cellH));
      cell.setAttribute("fill", "#111113");
      group.appendChild(cell);
    }
  }

  // Re-stroke outline crisply over checkerboard cells
  const flagOutline = document.createElementNS(SVG_NS, "rect");
  flagOutline.setAttribute("x", String(flagX));
  flagOutline.setAttribute("y", String(flagY));
  flagOutline.setAttribute("width", String(cols * cellW));
  flagOutline.setAttribute("height", String(rows * cellH));
  flagOutline.setAttribute("rx", "0.8");
  flagOutline.setAttribute("fill", "none");
  flagOutline.setAttribute("stroke", "#141415");
  flagOutline.setAttribute("stroke-width", "0.9");
  group.appendChild(flagOutline);

  svg.appendChild(group);
  return svg;
}

function buildClass(): new (opts: ImageMarkerOptions) => ImageMarker {
  class ImageMarkerOverlay extends google.maps.OverlayView implements ImageMarker {
    private position: LatLng;
    private readonly variant: "emoji" | "flag";
    private emoji: string;
    private opacity: number;
    private readonly size: number;
    private readonly color: string;
    private readonly title?: string;
    private readonly draggable: boolean;
    private readonly onDrag?: (p: LatLng) => void;
    private readonly onDragEnd?: (p: LatLng) => void;
    private readonly zIndex: number;
    private wrap: HTMLDivElement | null = null;
    private img: HTMLImageElement | null = null;
    private grab: { dx: number; dy: number } | null = null;
    private activeMap: google.maps.Map | null = null;

    constructor(o: ImageMarkerOptions) {
      super();
      this.position = o.position;
      this.variant = o.variant ?? "emoji";
      this.emoji = o.emoji ?? "";
      this.opacity = o.opacity ?? 1;
      this.size = Math.min(46, Math.max(28, o.size ?? 34));
      this.color = o.color ?? "#e5484d";
      this.title = o.title;
      this.draggable = !!o.draggable;
      this.onDrag = o.onDrag;
      this.onDragEnd = o.onDragEnd;
      this.zIndex = o.zIndex ?? 0;
    }

    override onAdd(): void {
      const width = this.size;
      const height = Math.round(this.size * (38 / 28));
      const emojiSize = Math.round(this.size * 0.68);
      const emojiTop = Math.round(this.size * (13.5 / 28));

      const wrap = document.createElement("div");
      wrap.className = this.variant === "flag" ? "map-pin is-flag" : "map-pin";
      wrap.style.width = `${width}px`;
      wrap.style.height = `${height}px`;
      wrap.style.zIndex = String(this.zIndex);
      wrap.style.pointerEvents = this.draggable || this.title ? "auto" : "none";
      wrap.style.cursor = this.draggable ? "grab" : "default";
      wrap.style.opacity = String(this.opacity);
      if (this.title) wrap.title = this.title;

      if (this.variant === "flag") {
        const svg = buildFinishFlagSvg(width, height);
        wrap.appendChild(svg);
      } else {
        const svg = buildTeardropSvg(width, height, this.color);
        wrap.appendChild(svg);

        const img = document.createElement("img");
        img.className = "map-pin-img";
        img.src = emojiUrl(this.emoji);
        img.draggable = false;
        img.alt = "";
        img.style.width = `${emojiSize}px`;
        img.style.height = `${emojiSize}px`;
        img.style.top = `${emojiTop}px`;
        wrap.appendChild(img);
        this.img = img;
      }

      // Tiny exact-coordinate anchor dot right underneath the pin tip.
      const dot = document.createElement("span");
      dot.className = "map-pin-tip-dot";
      dot.style.backgroundColor = this.variant === "flag" ? "#4cc38a" : this.color;
      wrap.appendChild(dot);

      this.wrap = wrap;
      this.getPanes()!.overlayMouseTarget.appendChild(wrap);

      if (this.draggable) wrap.addEventListener("pointerdown", this.onPointerDown);
    }

    override draw(): void {
      if (!this.wrap) return;
      const proj = this.getProjection();
      if (!proj) return;
      const pt = proj.fromLatLngToDivPixel(
        new google.maps.LatLng(this.position.lat, this.position.lng),
      );
      if (!pt) return;
      this.wrap.style.left = `${pt.x}px`;
      this.wrap.style.top = `${pt.y}px`;
    }

    override onRemove(): void {
      if (this.wrap) {
        this.wrap.removeEventListener("pointerdown", this.onPointerDown);
        this.wrap.removeEventListener("pointermove", this.onPointerMove);
        this.wrap.removeEventListener("pointerup", this.onPointerUp);
        this.wrap.removeEventListener("pointercancel", this.onPointerUp);
        this.wrap.remove();
      }
      if (this.activeMap) {
        this.activeMap.setOptions({ gestureHandling: "greedy" });
        this.activeMap = null;
      }
      this.grab = null;
      this.wrap = null;
      this.img = null;
    }

    setPosition(p: LatLng): void {
      this.position = p;
      this.draw();
    }

    setEmoji(emoji: string): void {
      this.emoji = emoji;
      if (this.img) this.img.src = emojiUrl(emoji);
    }

    setOpacity(o: number): void {
      this.opacity = o;
      if (this.wrap) this.wrap.style.opacity = String(o);
    }

    // --- dragging (pointer-based; disables map panning while active) ---
    private containerPx(e: PointerEvent): { x: number; y: number } {
      const map = this.getMap() as google.maps.Map;
      const rect = map.getDiv().getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    private onPointerDown = (e: PointerEvent): void => {
      if (!this.wrap) return;
      e.preventDefault();
      e.stopPropagation();
      const map = this.getMap() as google.maps.Map | null;
      if (!map) return;
      this.activeMap = map;
      map.setOptions({ gestureHandling: "none" });
      this.wrap.style.cursor = "grabbing";
      this.wrap.setPointerCapture(e.pointerId);
      const proj = this.getProjection();
      const anchor = proj.fromLatLngToContainerPixel(
        new google.maps.LatLng(this.position.lat, this.position.lng),
      );
      const p = this.containerPx(e);
      this.grab = anchor ? { dx: p.x - anchor.x, dy: p.y - anchor.y } : { dx: 0, dy: 0 };
      this.wrap.addEventListener("pointermove", this.onPointerMove);
      this.wrap.addEventListener("pointerup", this.onPointerUp);
      this.wrap.addEventListener("pointercancel", this.onPointerUp);
    };

    private onPointerMove = (e: PointerEvent): void => {
      if (!this.grab) return;
      e.preventDefault();
      const proj = this.getProjection();
      const p = this.containerPx(e);
      const ll = proj.fromContainerPixelToLatLng(
        new google.maps.Point(p.x - this.grab.dx, p.y - this.grab.dy),
      );
      if (ll) {
        this.setPosition({ lat: ll.lat(), lng: ll.lng() });
        this.onDrag?.(this.position);
      }
    };

    private onPointerUp = (e: PointerEvent): void => {
      if (!this.wrap) return;
      this.grab = null;
      this.wrap.style.cursor = "grab";
      try {
        this.wrap.releasePointerCapture(e.pointerId);
      } catch {
        /* capture may already be gone */
      }
      this.wrap.removeEventListener("pointermove", this.onPointerMove);
      this.wrap.removeEventListener("pointerup", this.onPointerUp);
      this.wrap.removeEventListener("pointercancel", this.onPointerUp);
      const map = (this.getMap() as google.maps.Map | null) ?? this.activeMap;
      map?.setOptions({ gestureHandling: "greedy" });
      this.activeMap = null;
      this.onDragEnd?.(this.position);
    };
  }

  return ImageMarkerOverlay;
}
