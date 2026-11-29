// Karta (Zajednica, REDESIGN_PLAN.md package 4, canvas ZajKarta): the map's arithmetic, framework free so it can be unit
// tested. Web Mercator in 256 px tiles, as OpenStreetMap's tiles are drawn: a point's place in the world at a zoom, the
// zoom and centre that show every place, and the tiles that cover the screen.

export const TILE = 256;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 18;

export type LatLng = {lat: number; lng: number};
export type Point = {x: number; y: number};

const clampLat = (lat: number) => Math.max(-85.05112878, Math.min(85.05112878, lat));

// A point's place in the world at this zoom, in px (the world is TILE · 2^zoom wide)
export function project(p: LatLng, zoom: number): Point {
  const size = TILE * 2 ** zoom;
  const lat = (clampLat(p.lat) * Math.PI) / 180;
  return {x: ((p.lng + 180) / 360) * size, y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * size};
}

// The point at this place in the world
export function unproject(p: Point, zoom: number): LatLng {
  const size = TILE * 2 ** zoom;
  const lng = (p.x / size) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * p.y) / size;
  return {lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng};
}

// The view that shows every point with `pad` px around them on a width × height screen: the centre of their box and the
// largest whole zoom (at most `max`) they fit at. One point: that point at `max`. None: Zagreb.
export function fitView(points: LatLng[], width: number, height: number, pad = 48, max = 15): {center: LatLng; zoom: number} {
  if (points.length === 0) return {center: {lat: 45.813, lng: 15.977}, zoom: 12};
  if (points.length === 1) return {center: points[0], zoom: max};
  for (let zoom = max; zoom >= MIN_ZOOM; zoom--) {
    const px = points.map((p) => project(p, zoom));
    const xs = px.map((p) => p.x);
    const ys = px.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    if (w <= width - 2 * pad && h <= height - 2 * pad) {
      return {center: unproject({x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2}, zoom), zoom};
    }
  }
  const px = points.map((p) => project(p, MIN_ZOOM));
  return {center: unproject({x: px.reduce((a, p) => a + p.x, 0) / px.length, y: px.reduce((a, p) => a + p.y, 0) / px.length}, MIN_ZOOM), zoom: MIN_ZOOM};
}

// Where a point is on a width × height screen centred on `center`
export function toScreen(p: LatLng, center: LatLng, zoom: number, width: number, height: number): Point {
  const a = project(p, zoom);
  const c = project(center, zoom);
  return {x: a.x - c.x + width / 2, y: a.y - c.y + height / 2};
}

// The tiles that cover a width × height screen centred on `center`, with where each one's top left corner goes; tiles
// off the world's top or bottom are left out, and the world repeats sideways
export function tilesFor(center: LatLng, zoom: number, width: number, height: number): {key: string; z: number; x: number; y: number; left: number; top: number}[] {
  const c = project(center, zoom);
  const left = c.x - width / 2;
  const top = c.y - height / 2;
  const n = 2 ** zoom;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      const x = ((tx % n) + n) % n;
      tiles.push({key: `${zoom}/${tx}/${ty}`, z: zoom, x, y: ty, left: tx * TILE - left, top: ty * TILE - top});
    }
  }
  return tiles;
}

// The centre after the map was dragged by (dx, dy) px
export function panned(center: LatLng, zoom: number, dx: number, dy: number): LatLng {
  const c = project(center, zoom);
  return unproject({x: c.x - dx, y: c.y - dy}, zoom);
}

// The next whole zoom after a pinch that scaled the map by `scale`, kept between MIN_ZOOM and MAX_ZOOM
export function zoomAfterPinch(zoom: number, scale: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + Math.round(Math.log2(Math.max(scale, 0.01)))));
}

// A place's name or address matches what was typed: any case, with or without the Croatian letters (č → c, đ → d)
export function matchesSearch(text: string, typed: string): boolean {
  const fold = (s: string) => s.toLocaleLowerCase("hr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
  const q = fold(typed.trim());
  return q === "" || fold(text).includes(q);
}

// ---------- what Karta shows (KartaPage draws it) ----------

export type KartaFilter = "sve" | "lige" | "turniri";
export type KartaPlace = {location_id: number; name: string; address: string | null; lat: number; lng: number};
// what Karta needs of a Natjecanja row (NatRow)
export type KartaRow = {kind: "tournament" | "league"; placeId: number | null; otherPlaceId: number | null};
export type KartaPin = {id: number; name: string; lat: number; lng: number; kind: "league" | "tournament" | "none"};

// The pins for a filter and a search, the place whose card is open and that card's rows. A place's rows are what is
// coming there (Natjecanja's Sljedeće; a night at two places is at both). Lige keeps the places with a league night
// coming, Turniri those with a tournament; a pin is navy for a league night, green for a tournament only, grey for
// nothing coming (under Lige and Turniri, that kind's colour). The card opens on the picked place, else the first
// shown with something coming, else the first shown; under Lige and Turniri it lists only that kind.
export function kartaView<P extends KartaPlace, R extends KartaRow>(places: P[], rows: R[], filter: KartaFilter, typed: string, picked: number | null): {pins: KartaPin[]; current: P | null; rows: R[]} {
  const byPlace = new Map<number, R[]>();
  for (const r of rows) {
    for (const id of [r.placeId, r.otherPlaceId]) if (id != null) byPlace.set(id, [...(byPlace.get(id) ?? []), r]);
  }
  const has = (id: number, kind: R["kind"]) => (byPlace.get(id) ?? []).some((r) => r.kind === kind);
  const shown = places.filter((p) => (filter === "lige" ? has(p.location_id, "league") : filter === "turniri" ? has(p.location_id, "tournament") : true) && matchesSearch(`${p.name} ${p.address ?? ""}`, typed));
  const pins = shown.map((p) => ({
    id: p.location_id,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    kind: (filter === "lige" ? "league" : filter === "turniri" ? "tournament" : has(p.location_id, "league") ? "league" : has(p.location_id, "tournament") ? "tournament" : "none") as KartaPin["kind"],
  }));
  const current = shown.find((p) => p.location_id === picked) ?? shown.find((p) => byPlace.has(p.location_id)) ?? shown[0] ?? null;
  const own = current ? byPlace.get(current.location_id) ?? [] : [];
  return {pins, current, rows: filter === "sve" ? own : own.filter((r) => r.kind === (filter === "lige" ? "league" : "tournament"))};
}
