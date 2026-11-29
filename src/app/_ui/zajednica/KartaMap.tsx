"use client";

import {fitView, panned, tilesFor, toScreen, zoomAfterPinch, type KartaPin, type LatLng} from "@/app/_lib/ui/karta";
import {color, shadow, tint} from "@/app/_styles/tokens";
import {Box} from "@mui/material";
import React, {useEffect, useRef, useState} from "react";

// what a pin's colour means, for screen readers
const KIND_WORDS: Record<KartaPin["kind"], string> = {league: "liga", tournament: "turnir", none: "ništa na rasporedu"};

// Karta's map (canvas ZajKarta): OpenStreetMap's tiles under the places' pins, navy a league's place, green a
// tournament's, grey one with nothing coming. One finger drags it, two pinch it a whole zoom step at a time; a tap on a
// pin picks the place. No map library: the arithmetic is _lib/ui/karta.ts. fitKey: when it changes (the filter, the
// search), the view fits the pins again. top / bottom: how much of the map the controls and the place's card cover;
// the pins are fitted between them, and a pin off the screen is left out (and out of the tab order).
export function KartaMap({pins, selected, onSelect, fitKey, top, bottom}: {pins: KartaPin[]; selected: number | null; onSelect: (id: number) => void; fitKey: string; top: number; bottom: number}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{w: number; h: number} | null>(null);
  const [view, setView] = useState<{center: LatLng; zoom: number} | null>(null);
  const pointers = useRef(new Map<number, {x: number; y: number}>());
  const gesture = useRef<{x: number; y: number; moved: boolean; dist: number | null; scale: number} | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({w: el.clientWidth, h: el.clientHeight}));
    ro.observe(el);
    setSize({w: el.clientWidth, h: el.clientHeight});
    return () => ro.disconnect();
  }, []);

  // fit the pins between the controls and the card when what is shown changes
  const fitSig = `${fitKey}|${pins.map((p) => p.id).join(",")}|${size ? `${size.w}x${size.h}` : ""}|${top}|${bottom}`;
  useEffect(() => {
    if (!size) return;
    const usable = Math.max(120, size.h - top - bottom);
    const fit = fitView(
      pins.map((p) => ({lat: p.lat, lng: p.lng})),
      size.w,
      usable,
      40
    );
    // the fitted centre goes to the middle of the part between them
    setView({center: panned(fit.center, fit.zoom, 0, (top - bottom) / 2), zoom: fit.zoom});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSig]);

  const down = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pointers.current.size === 1) gesture.current = {x: e.clientX, y: e.clientY, moved: false, dist: null, scale: 1};
    if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = Array.from(pointers.current.values());
      gesture.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.current.moved = true;
    }
  };
  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pointers.current.size >= 2 && g.dist) {
      const [a, b] = Array.from(pointers.current.values());
      g.scale = Math.hypot(a.x - b.x, a.y - b.y) / g.dist;
      setScale(g.scale);
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 6) return;
    if (!g.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    g.moved = true;
    g.x = e.clientX;
    g.y = e.clientY;
    // from the view as it is now, not as last drawn: moves between two renders add up
    setView((v) => v && {center: panned(v.center, v.zoom, dx, dy), zoom: v.zoom});
  };
  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g && g.dist && pointers.current.size < 2) {
      const scaled = g.scale;
      setView((v) => v && {center: v.center, zoom: zoomAfterPinch(v.zoom, scaled)});
      setScale(1);
      g.dist = null;
      // the finger still down goes on dragging from where it is now, not from where the gesture began
      const rest = Array.from(pointers.current.values())[0];
      if (rest) {
        g.x = rest.x;
        g.y = rest.y;
      }
    }
    if (pointers.current.size === 0) window.setTimeout(() => (gesture.current = null), 0);
  };

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  return (
    <Box
      ref={box}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      sx={{position: "absolute", inset: 0, overflow: "hidden", background: color.lineFill, touchAction: "none", userSelect: "none"}}
    >
      {view && (
        <Box sx={{position: "absolute", inset: 0, transform: scale !== 1 ? `scale(${scale})` : undefined, transformOrigin: "50% 50%"}}>
          {tilesFor(view.center, view.zoom, w, h).map((t) => (
            <Box
              key={t.key}
              component="img"
              src={`https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`}
              alt=""
              draggable={false}
              loading="lazy"
              onError={(e: React.SyntheticEvent<HTMLImageElement>) => (e.currentTarget.style.visibility = "hidden")}
              sx={{position: "absolute", left: t.left, top: t.top, width: 256, height: 256, filter: "saturate(.55) sepia(.12)"}}
            />
          ))}
          {pins.map((p) => {
            const s = toScreen(p, view.center, view.zoom, w, h);
            if (s.x < -24 || s.x > w + 24 || s.y < -4 || s.y > h + 48) return null;
            const on = p.id === selected;
            const fill = p.kind === "league" ? color.navy : p.kind === "tournament" ? color.green : color.faint;
            return (
              <Box
                key={p.id}
                component="button"
                type="button"
                aria-label={`${p.name}, ${KIND_WORDS[p.kind]}`}
                aria-pressed={on}
                onClick={() => !gesture.current?.moved && onSelect(p.id)}
                sx={{
                  position: "absolute",
                  left: s.x - 22,
                  top: s.y - 44,
                  width: 44,
                  height: 48,
                  p: 0,
                  border: 0,
                  background: "none",
                  cursor: "pointer",
                  zIndex: on ? 2 : 1,
                  transform: on ? "scale(1.2)" : undefined,
                  transformOrigin: "50% 100%",
                  filter: `drop-shadow(${shadow.pill})`,
                }}
              >
                <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden>
                  <path d="M12 2C7.6 2 4 5.5 4 9.9c0 5.6 7 11.6 7.3 11.9.4.3 1 .3 1.4 0 .3-.3 7.3-6.3 7.3-11.9C20 5.5 16.4 2 12 2z" fill={fill} />
                  <circle cx="12" cy="10" r="3.2" fill={color.white} />
                </svg>
              </Box>
            );
          })}
        </Box>
      )}
      {/* OpenStreetMap asks for its credit, with a link, on every map drawn from its tiles: just above the card */}
      <Box
        component="a"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        sx={{position: "absolute", right: 6, bottom: bottom + 6, zIndex: 3, px: "6px", py: "2px", borderRadius: "6px", fontSize: 10.5, color: color.muted, background: tint.white[90], textDecoration: "none"}}
      >
        © OpenStreetMap
      </Box>
    </Box>
  );
}
