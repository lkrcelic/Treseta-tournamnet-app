"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {KARTA_HOME, type KartaPin} from "@/app/_lib/ui/karta";
import {color, mapPaint, shadow} from "@/app/_styles/tokens";
import {Box} from "@mui/material";
import type * as Lib from "maplibre-gl";
import React, {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";

type MapLib = typeof Lib;

// OpenFreeMap's Positron: free, no key, OpenStreetMap's data (the user, 29.11.: "a simpler map"); repainted below
export const KARTA_STYLE = "https://tiles.openfreemap.org/styles/positron";

// what a pin's colour means, for screen readers
const KIND_WORDS: Record<KartaPin["kind"], string> = {league: "liga", tournament: "turnir", none: "ništa na rasporedu"};

// Positron's layers in the canvas's colours (ZajKarta: warm paper, white streets); a layer the style doesn't have is
// skipped, so a change on OpenFreeMap's side leaves the map drawn, only less warm
const PAINT: [string, string, string][] = [
  ["background", "background-color", mapPaint.land],
  ["park", "fill-color", mapPaint.park],
  ["landcover_wood", "fill-color", mapPaint.wood],
  ["landuse_residential", "fill-color", mapPaint.residential],
  ["water", "fill-color", mapPaint.water],
  ["waterway", "line-color", mapPaint.waterLine],
  ["building", "fill-color", mapPaint.building],
  ["building", "fill-outline-color", mapPaint.buildingLine],
  ["road_area_pier", "fill-color", mapPaint.land],
  ["road_pier", "line-color", mapPaint.land],
  ["highway_path", "line-color", mapPaint.path],
  ["highway_minor", "line-color", mapPaint.street],
  ["highway_major_inner", "line-color", mapPaint.street],
  ["highway_major_casing", "line-color", mapPaint.casing],
  ["highway_major_subtle", "line-color", mapPaint.casing],
  ["highway_motorway_casing", "line-color", mapPaint.casing],
  ["highway_motorway_subtle", "line-color", mapPaint.casing],
  ["highway_motorway_bridge_casing", "line-color", mapPaint.casing],
  ["tunnel_motorway_casing", "line-color", mapPaint.casing],
  ["railway", "line-color", mapPaint.rail],
  ["railway_transit", "line-color", mapPaint.rail],
  ["railway_service", "line-color", mapPaint.rail],
];
// what only crowds a city map: road shields, footpath names, the rails' dashes
const HIDE = ["highway-name-path", "highway-shield-non-us", "highway-shield-us-interstate", "road_shield_us", "railway_dashline", "railway_transit_dashline", "railway_service_dashline"];

function paintKarta(map: Lib.Map) {
  for (const [id, prop, value] of PAINT) if (map.getLayer(id)) map.setPaintProperty(id, prop, value);
  for (const id of HIDE) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type !== "symbol") continue;
    // street names muted, places a little darker, both on the paper
    const street = layer.id.startsWith("highway-name");
    if (!street && !layer.id.startsWith("label_") && !layer.id.includes("water")) continue;
    map.setPaintProperty(layer.id, "text-color", street ? mapPaint.label : mapPaint.place);
    map.setPaintProperty(layer.id, "text-halo-color", mapPaint.halo);
  }
}

// The module as webpack hands it over: its namespace, its default, or (a UMD build read as a module) the global it set
async function loadMapLib(): Promise<MapLib> {
  const m = (await import("maplibre-gl")) as unknown as MapLib & {default?: MapLib};
  if (typeof m.Map === "function") return m;
  if (m.default && typeof m.default.Map === "function") return m.default;
  const g = (globalThis as unknown as {maplibregl?: MapLib}).maplibregl;
  if (g) return g;
  throw new Error("maplibre-gl did not load");
}

// Karta's map (canvas ZajKarta, DECISIONS 113, 116): MapLibre over OpenFreeMap's vector tiles, pinch and drag as any map
// app, no rotation. The places' pins are our own buttons in MapLibre's markers: navy a league's place, green a
// tournament's, grey one with nothing coming; a tap picks the place, a tap on the map away from the pins lets it go.
// fitKey: when it changes (the filter, the search), the view fits every pin again, below the controls (top px).
// bottom: how much of the map the open card covers, so a picked pin is moved above it.
export function KartaMap({pins, selected, onSelect, fitKey, top, bottom}: {pins: KartaPin[]; selected: number | null; onSelect: (id: number | null) => void; fitKey: string; top: number; bottom: number}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Lib.Map | null>(null);
  const lib = useRef<MapLib | null>(null);
  const markers = useRef(new Map<number, Lib.Marker>());
  const [holders, setHolders] = useState<Map<number, HTMLElement>>(new Map());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef({pins, onSelect, top});
  latest.current = {pins, onSelect, top};

  // the map, once
  useEffect(() => {
    let gone = false;
    let made: Lib.Map | null = null;
    const pinned = markers.current;
    loadMapLib()
      .then((maplibre) => {
        if (gone || !box.current) return;
        lib.current = maplibre;
        made = new maplibre.Map({
          container: box.current,
          style: KARTA_STYLE,
          center: [KARTA_HOME.lng, KARTA_HOME.lat],
          zoom: 11,
          minZoom: 4,
          maxZoom: 18,
          attributionControl: {compact: true},
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          renderWorldCopies: false,
          // MapLibre's own words, in Croatian
          locale: {"Map.Title": "Karta", "AttributionControl.ToggleAttribution": "Izvor karte", "AttributionControl.MapFeedback": "Javi grešku na karti"},
        });
        made.touchZoomRotate.disableRotation();
        made.keyboard.disableRotation();
        made.on("style.load", () => made && paintKarta(made));
        // the credit starts as its ⓘ (it opens on a tap), not as a strip over the pins near the card
        made.once("load", () => box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
        // a tile or the style that didn't come leaves the map blank there; nothing to tell the player
        made.on("error", () => undefined);
        made.on("click", (e) => {
          if (!(e.originalEvent.target as HTMLElement | null)?.closest(".maplibregl-marker")) latest.current.onSelect(null);
        });
        map.current = made;
        setReady(true);
      })
      .catch(() => {
        if (gone) return;
        // a phone that can't draw it (no WebGL): what MapLibre put in the box before it gave up goes too
        box.current?.querySelectorAll(".maplibregl-canvas-container, .maplibregl-control-container").forEach((n) => n.remove());
        setFailed(true);
      });
    return () => {
      gone = true;
      pinned.forEach((m) => m.remove());
      pinned.clear();
      made?.remove();
      map.current = null;
      // a map made again (Fast Refresh) draws its pins anew
      setReady(false);
      setHolders(new Map());
    };
  }, []);

  // a marker per pin, kept while its place is shown
  const pinsSig = pins.map((p) => `${p.id}:${p.lat}:${p.lng}`).join("|");
  useEffect(() => {
    const m = map.current;
    const maplibre = lib.current;
    if (!ready || !m || !maplibre) return;
    const ids = new Set(latest.current.pins.map((p) => p.id));
    markers.current.forEach((mk, id) => {
      if (ids.has(id)) return;
      mk.remove();
      markers.current.delete(id);
    });
    for (const p of latest.current.pins) {
      let mk = markers.current.get(p.id);
      if (!mk) {
        mk = new maplibre.Marker({element: document.createElement("div"), anchor: "bottom"}).setLngLat([p.lng, p.lat]).addTo(m);
        // MapLibre makes the holder a "Map marker" button; the pin inside is the button, with the place's name
        mk.getElement().removeAttribute("role");
        mk.getElement().removeAttribute("aria-label");
        mk.getElement().removeAttribute("tabindex");
      }
      mk.setLngLat([p.lng, p.lat]);
      markers.current.set(p.id, mk);
    }
    setHolders(new Map(Array.from(markers.current, ([id, mk]) => [id, mk.getElement()])));
  }, [ready, pinsSig]);

  // every pin in view below the controls, when the map opens and when the filter or the search changes
  const first = useRef(true);
  useEffect(() => {
    const m = map.current;
    const maplibre = lib.current;
    if (!ready || !m || !maplibre) return;
    const shown = latest.current.pins;
    const duration = first.current ? 0 : 400;
    first.current = false;
    if (shown.length === 0) {
      m.jumpTo({center: [KARTA_HOME.lng, KARTA_HOME.lat], zoom: 11});
      return;
    }
    const bounds = new maplibre.LngLatBounds();
    for (const p of shown) bounds.extend([p.lng, p.lat]);
    m.fitBounds(bounds, {padding: {top: latest.current.top + 56, bottom: 48, left: 40, right: 40}, maxZoom: 15, duration});
  }, [ready, fitKey, pinsSig]);

  // the picked pin above the card: moved to the middle of what the card leaves when it would be under it or the controls
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || selected == null) return;
    const p = latest.current.pins.find((x) => x.id === selected);
    if (!p) return;
    const at = m.project([p.lng, p.lat]);
    const h = m.getContainer().clientHeight;
    if (at.y > h - bottom - 12 || at.y < latest.current.top + 52) m.easeTo({center: [p.lng, p.lat], offset: [0, (latest.current.top - bottom) / 2], duration: 300});
  }, [ready, selected, bottom]);

  // the picked pin over the others
  useEffect(() => {
    markers.current.forEach((mk, id) => (mk.getElement().style.zIndex = id === selected ? "2" : "1"));
  }, [selected, holders]);

  const byId = new Map(pins.map((p) => [p.id, p]));
  return (
    <Box
      ref={box}
      sx={{
        position: "absolute",
        inset: 0,
        // its own stacking context: the pins and MapLibre's controls stay under the bar, the note and the card
        zIndex: 0,
        isolation: "isolate",
        background: mapPaint.land,
        // MapLibre's credit (OpenFreeMap, OpenMapTiles, OpenStreetMap) stays above the card
        "& .maplibregl-ctrl-bottom-right": {bottom: `${bottom}px`},
        "& .maplibregl-ctrl-attrib": {fontSize: 11},
        "& .maplibregl-marker": {lineHeight: 0},
      }}
    >
      {failed && (
        <Box component="p" sx={{position: "absolute", left: 24, right: 24, top: "40%", m: 0, textAlign: "center", fontSize: 15, color: color.muted}}>
          Karta se na ovom uređaju ne može prikazati.
        </Box>
      )}
      {Array.from(holders, ([id, el]) => {
        const p = byId.get(id);
        if (!p) return null;
        const on = id === selected;
        const fill = p.kind === "league" ? color.navy : p.kind === "tournament" ? color.green : color.faint;
        return createPortal(
          <Box
            component="button"
            type="button"
            aria-label={`${p.name}, ${KIND_WORDS[p.kind]}`}
            aria-pressed={on}
            onClick={() => onSelect(id)}
            sx={{
              display: "block",
              width: 44,
              height: 48,
              p: 0,
              border: 0,
              background: "none",
              cursor: "pointer",
              transform: on ? "scale(1.25)" : undefined,
              transformOrigin: "50% 100%",
              transition: "transform .15s ease",
              filter: `drop-shadow(${shadow.pill})`,
            }}
          >
            <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden>
              <path d="M12 2C7.6 2 4 5.5 4 9.9c0 5.6 7 11.6 7.3 11.9.4.3 1 .3 1.4 0 .3-.3 7.3-6.3 7.3-11.9C20 5.5 16.4 2 12 2z" fill={fill} />
              <circle cx="12" cy="10" r="3.2" fill={color.white} />
            </svg>
          </Box>,
          el,
          String(id)
        );
      })}
    </Box>
  );
}
