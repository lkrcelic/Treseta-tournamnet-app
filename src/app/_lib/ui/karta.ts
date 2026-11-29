// Karta (Zajednica, REDESIGN_PLAN.md package 4, canvas ZajKarta; DECISIONS 113, 116): what the map shows and how its
// card moves, framework free so it can be unit tested. The map itself is MapLibre's (KartaMap).

export type LatLng = {lat: number; lng: number};

// Zagreb, where the map opens when no place is on it
export const KARTA_HOME: LatLng = {lat: 45.813, lng: 15.977};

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

const atPlace = (r: KartaRow, id: number) => r.placeId === id || r.otherPlaceId === id;
const KIND: Record<Exclude<KartaFilter, "sve">, KartaRow["kind"]> = {lige: "league", turniri: "tournament"};

// The pins for a filter and a search, and the picked place. A place counts what is coming there (Natjecanja's Sljedeće)
// and what is played there now (Uživo), a night at two places at both: Lige keeps the places with a league night,
// Turniri those with a tournament; a pin is navy for a league night, green for a tournament only, grey for neither
// (under Lige and Turniri, that kind's colour), so a place playing tonight isn't grey. Nothing is picked until a pin is
// tapped (the user, 29.11.: the map opens on every place, no pin on); a picked place the filter or the search hides is
// none.
export function kartaView<P extends KartaPlace>(places: P[], coming: KartaRow[], live: KartaRow[], filter: KartaFilter, typed: string, picked: number | null): {pins: KartaPin[]; current: P | null} {
  const active = [...coming, ...live];
  const has = (id: number, kind: KartaRow["kind"]) => active.some((r) => r.kind === kind && atPlace(r, id));
  const shown = places.filter((p) => (filter === "sve" || has(p.location_id, KIND[filter])) && matchesSearch(`${p.name} ${p.address ?? ""}`, typed));
  const pins = shown.map((p) => ({
    id: p.location_id,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    kind: (filter !== "sve" ? KIND[filter] : has(p.location_id, "league") ? "league" : has(p.location_id, "tournament") ? "tournament" : "none") as KartaPin["kind"],
  }));
  return {pins, current: picked == null ? null : shown.find((p) => p.location_id === picked) ?? null};
}

// The place card's rows for one of Natjecanja's tabs (DECISIONS 116: the card shows what Natjecanja shows, by its
// tabs, every league night on its own date, finished and cancelled ones under Završeno): the tab's rows at this place,
// under Lige and Turniri only that kind
export function placeRows<R extends KartaRow>(rows: R[], placeId: number, filter: KartaFilter): R[] {
  return rows.filter((r) => atPlace(r, placeId) && (filter === "sve" || r.kind === KIND[filter]));
}

// ---------- the card (a bottom sheet) ----------

// How far up the place's card stands: half (as it opens on a tap) or full (pulled up, its list scrolls)
export type SheetState = "half" | "full";

// The card's heights for a phone: half shows up to half the screen, full up to just under the controls on top; a card
// shorter than that is as tall as its content, so both may be the same (then it doesn't pull up).
export function sheetHeights(content: number, screen: number, topControls: number): {half: number; full: number} {
  const full = Math.max(0, Math.min(content, screen - topControls));
  return {half: Math.min(full, Math.round(screen * 0.5)), full};
}

// Where the card settles when the finger lets go at this height: closed once it is pulled well below its half (the
// place is let go), else the nearer of half and full
export function sheetAfterDrag(height: number, half: number, full: number): SheetState | "closed" {
  if (height < half * 0.7) return "closed";
  return full > half && height > (half + full) / 2 ? "full" : "half";
}
