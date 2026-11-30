"use client";

import {getMapLocationsAPI} from "@/app/_fetchers/locations";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import type {MapLocation} from "@/app/_interfaces/location";
import useEvery from "@/app/_hooks/useEvery";
import {kartaView, placeRows, sheetAfterDrag, sheetHeights, type KartaFilter, type SheetState} from "@/app/_lib/ui/karta";
import {NAT_TABS, natjecanjaGroups, natjecanjaRows, type NatGroup, type NatTab} from "@/app/_lib/ui/natjecanja";
import {color, font, shadow} from "@/app/_styles/tokens";
import {buttonBase, EmptyState, ErrorNote, PillTabs, tabPanelProps, visuallyHidden} from "@/app/_ui/sp";
import {NatEmpty, NatGroupsCard} from "@/app/_ui/natjecanja/NatjecanjaList";
import useNatjecanjaData from "@/app/_ui/natjecanja/useNatjecanjaData";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {Box} from "@mui/material";
import {useRouter} from "next/navigation";
import React, {useEffect, useMemo, useRef, useState} from "react";
import {KartaMap} from "./KartaMap";

const FILTERS: {key: KartaFilter; label: string}[] = [
  {key: "sve", label: "Sve"},
  {key: "lige", label: "Lige"},
  {key: "turniri", label: "Turniri"},
];

// Karta, from Zajednica (REDESIGN_PLAN.md package 4, canvas ZajKarta, DECISIONS 113, 116): the places on a map, Sve · Lige
// · Turniri and a search. It opens on every place with none picked; a tapped pin opens the place's card from the bottom
// (Natjecanja's tabs and list for that place, and Otvori u Kartama), which its handle pulls up and down. A place is on
// it when its Google Maps link gave coordinates. Public; phone only (the computer goes to Burza).
export default function KartaPage() {
  const isDesktop = useIsDesktop();
  const router = useRouter();
  const nav = useNavStack("Karta", "/zajednica");
  const {places, error: placesError, reload: reloadPlaces} = useMapLocations();
  const [picked, setPicked] = useState<number | null>(null);
  // the card's tab, as Natjecanja's; Završeno also reads the player's place on each past league night they played
  const [tab, setTab] = useState<NatTab>("sljedece");
  const data = useNatjecanjaData({places: tab === "zavrseno" && picked != null});
  const [filter, setFilter] = useState<KartaFilter>("sve");
  const [barRef, bar] = useBox();
  const [mainRef, screen] = useBox();
  const [typed, setTyped] = useState("");
  const [sheetHeight, setSheetHeight] = useState(0);

  useEffect(() => {
    if (isDesktop) router.replace("/burza");
  }, [isDesktop, router]);

  // what is coming or played now at each place (Natjecanja's Sljedeće and Uživo): the pins' colours and Lige · Turniri
  const live = useMemo(() => natjecanjaRows({...data.input, tab: "uzivo"}), [data.input]);
  const coming = useMemo(() => natjecanjaRows({...data.input, tab: "sljedece"}), [data.input]);
  const {pins, current} = kartaView(places ?? [], coming, live, filter, typed, picked);
  // the card: the tab's rows at the picked place, by month, as Natjecanja draws them
  const tabRows = useMemo(() => (tab === "uzivo" ? live : natjecanjaRows({...data.input, tab})), [data.input, live, tab]);
  const groups = current ? natjecanjaGroups(placeRows(tabRows, current.location_id, filter), tab, data.input.night) : [];
  const liveHere = current != null && placeRows(live, current.location_id, filter).length > 0;
  // Uživo reads everything again every 30 s, as on Natjecanja
  useEvery(tab === "uzivo" && current ? 30_000 : undefined, data.reload);
  // the filter or the search shows the whole map again, with no place picked
  const pickFilter = (f: KartaFilter) => {
    setFilter(f);
    setPicked(null);
  };
  // the filter as a radio group: the arrows move the choice (WAI-ARIA radio group)
  const onFilterKey = (e: React.KeyboardEvent) => {
    const i = FILTERS.findIndex((f) => f.key === filter);
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const f = FILTERS[(next + FILTERS.length) % FILTERS.length];
    pickFilter(f.key);
    (e.currentTarget.querySelector(`[data-filter="${f.key}"]`) as HTMLElement | null)?.focus();
  };

  if (isDesktop) return null;
  // the controls on top end here (the map fits its pins below them, the card stops 12 px under them)
  const top = bar?.bottom ?? 126;
  const nothing = places && !placesError && pins.length === 0;
  return (
    <Box ref={mainRef} component="main" sx={{position: "fixed", inset: 0, background: color.paper, overflow: "hidden"}}>
      <Box component="h1" sx={visuallyHidden}>
        Karta
      </Box>
      <KartaMap pins={pins} selected={current?.location_id ?? null} onSelect={setPicked} fitKey={`${filter}|${typed}`} top={top} bottom={current ? sheetHeight : 0} />

      <Box ref={barRef} sx={{position: "absolute", top: "calc(16px + env(safe-area-inset-top))", left: 16, right: 16, display: "flex", flexDirection: "column", gap: "10px", pointerEvents: "none", "& > *": {pointerEvents: "auto"}}}>
        <Box sx={{display: "flex", gap: "10px"}}>
          <Box
            component="button"
            type="button"
            aria-label={nav.previousLabel ? `Natrag na ${nav.previousLabel}` : "Natrag"}
            onClick={nav.back}
            sx={{...buttonBase, width: 44, height: 44, flex: "none", borderRadius: "50%", background: color.white, color: color.ink, boxShadow: shadow.cardHover, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 26}}}
          >
            <ChevronLeftRoundedIcon aria-hidden />
          </Box>
          <Box component="label" sx={{flex: 1, minWidth: 0, height: 44, display: "flex", alignItems: "center", gap: "8px", px: "14px", borderRadius: "22px", background: color.white, boxShadow: shadow.cardHover, color: color.muted, "& svg": {fontSize: 22}}}>
            <SearchRoundedIcon aria-hidden />
            <Box
              component="input"
              type="search"
              value={typed}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                setTyped(e.target.value);
                setPicked(null);
              }}
              placeholder="Traži lokaciju"
              aria-label="Traži lokaciju"
              sx={{flex: 1, minWidth: 0, border: 0, outline: 0, background: "none", font: "inherit", fontSize: 16, color: color.ink}}
            />
          </Box>
        </Box>
        <Box role="radiogroup" aria-label="Prikaz" onKeyDown={onFilterKey} sx={{display: "flex", p: "4px", borderRadius: "24px", background: color.white, boxShadow: shadow.cardHover}}>
          {FILTERS.map((f) => {
            const on = f.key === filter;
            return (
              <Box
                key={f.key}
                component="button"
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                data-filter={f.key}
                onClick={() => pickFilter(f.key)}
                sx={{...buttonBase, flex: 1, height: 38, borderRadius: "19px", background: on ? color.navy : "none", color: on ? color.white : color.ink2, fontSize: 15, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px"}}
              >
                {f.key !== "sve" && <Box component="span" aria-hidden sx={{width: 8, height: 8, borderRadius: "4px", background: on ? color.white : f.key === "lige" ? color.navy : color.green}} />}
                {f.label}
              </Box>
            );
          })}
        </Box>
      </Box>

      {/* no card until a pin is tapped; only a note when the places didn't come or none is shown */}
      {(placesError || nothing) && (
        <Box sx={{position: "absolute", left: 16, right: 16, bottom: "calc(16px + env(safe-area-inset-bottom))", borderRadius: "20px", background: color.white, boxShadow: shadow.sheet, p: "14px 16px"}}>
          {placesError ? (
            <ErrorNote onRetry={reloadPlaces}>{placesError}</ErrorNote>
          ) : (
            <EmptyState>{typed.trim() ? "Nijedna lokacija ne odgovara traženju." : "Zasad nijedna lokacija nije na karti."}</EmptyState>
          )}
        </Box>
      )}
      {current && (
        <PlaceSheet
          key={current.location_id}
          place={current}
          tab={tab}
          onTab={setTab}
          groups={groups}
          liveHere={liveHere}
          loading={data.loading}
          signedIn={data.signedIn}
          errors={data.errors}
          screen={screen?.height ?? 0}
          top={top}
          onHeight={setSheetHeight}
          onClose={() => setPicked(null)}
        />
      )}
    </Box>
  );
}

// The picked place's card (a bottom sheet): a grey handle on top says it moves. Under the name, Natjecanja's tabs and
// its list by month for this place (the user, 29.11.: "mora biti isto" as Natjecanja; every league night on its own
// date, finished and cancelled under Završeno). It opens at half the screen at most; the handle and the name pull it up
// to just under the controls or down; only the list between the tabs and Otvori u Kartama scrolls, and well below its
// half it closes and lets the place go. A tap on the handle moves it between the two; Escape or Zatvori (for a screen
// reader) closes it. onHeight: how much of the map it covers once it settles at half (the map keeps the pin and its
// credit above it), 0 when pulled up to full.
function PlaceSheet({
  place,
  tab,
  onTab,
  groups,
  liveHere,
  loading,
  signedIn,
  errors,
  screen,
  top,
  onHeight,
  onClose,
}: {
  place: MapLocation;
  tab: NatTab;
  onTab: (t: NatTab) => void;
  groups: NatGroup[];
  liveHere: boolean;
  loading: boolean;
  signedIn: boolean;
  errors: ReturnType<typeof useNatjecanjaData>["errors"];
  screen: number;
  top: number;
  onHeight: (h: number) => void;
  onClose: () => void;
}) {
  const [state, setState] = useState<SheetState>("half");
  const [drag, setDrag] = useState<number | null>(null);
  const [gripRef, gripBox] = useBox();
  const [tabsRef, tabsBox] = useBox();
  const [bodyRef, bodyBox] = useBox();
  const [footRef, footBox] = useBox();
  const grip = useRef<{y: number; from: number; moved: boolean} | null>(null);
  const measured = gripBox != null && tabsBox != null && bodyBox != null && footBox != null && screen > 0;
  const {half, full} = sheetHeights((gripBox?.height ?? 0) + (tabsBox?.height ?? 0) + (bodyBox?.height ?? 0) + (footBox?.height ?? 0), screen, top + 12);
  const grows = full > half;
  // a card that shrank to half or less (its rows came) is half, whatever it was pulled to
  const at: SheetState = grows ? state : "half";
  // and stays half: a later, longer tab doesn't spring it back up
  useEffect(() => {
    if (!grows && state === "full") setState("half");
  }, [grows, state]);
  const settled = at === "full" ? full : half;
  const height = drag ?? settled;

  // pulled up to full it leaves no map to keep the pin and the map's credit in, so the map keeps them where they are
  useEffect(() => {
    if (measured) onHeight(at === "full" ? 0 : settled);
  }, [measured, at, settled, onHeight]);
  useEffect(() => () => onHeight(0), [onHeight]);
  // Escape closes it wherever the focus is (after a tap on a pin it stays on the pin)
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const down = (e: React.PointerEvent) => {
    grip.current = {y: e.clientY, from: height, moved: false};
  };
  const move = (e: React.PointerEvent) => {
    const g = grip.current;
    if (!g) return;
    // a mouse let go off the grip before the drag began: no drag on the next hover
    if (e.buttons === 0) {
      grip.current = null;
      return;
    }
    const dy = e.clientY - g.y;
    if (!g.moved && Math.abs(dy) < 6) return;
    // captured only once it moves, so a tap on the handle stays the handle's click
    if (!g.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    g.moved = true;
    setDrag(Math.max(0, Math.min(full, g.from - dy)));
  };
  const up = (e: React.PointerEvent) => {
    const g = grip.current;
    grip.current = null;
    if (!g?.moved) return;
    setDrag(null);
    const to = sheetAfterDrag(Math.max(0, Math.min(full, g.from - (e.clientY - g.y))), half, full);
    if (to === "closed") onClose();
    else setState(to);
  };
  const handle = <Box component="span" aria-hidden sx={{width: 40, height: 5, borderRadius: "3px", background: color.hairline}} />;

  return (
    <Box
      component="section"
      aria-label={place.name}
      sx={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 3,
        height: measured ? height : "auto",
        maxHeight: measured ? undefined : "50%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: "28px 28px 0 0",
        background: color.white,
        boxShadow: shadow.sheet,
        transition: drag == null ? "height .25s ease" : "none",
        animation: "kartaSheetIn .22s ease-out",
        "@keyframes kartaSheetIn": {from: {transform: "translateY(100%)"}, to: {transform: "none"}},
      }}
    >
      {/* the grip: the handle and the place's name and address pull the card up and down */}
      <Box ref={gripRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} sx={{flex: "none", touchAction: "none", cursor: "grab", p: "6px 20px 10px", userSelect: "none"}}>
        {grows ? (
          <Box
            component="button"
            type="button"
            aria-label={at === "full" ? "Smanji karticu" : "Proširi karticu"}
            aria-expanded={at === "full"}
            onClick={() => setState(at === "full" ? "half" : "full")}
            sx={{...buttonBase, display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 24, mb: "6px", background: "none"}}
          >
            {handle}
          </Box>
        ) : (
          <Box sx={{display: "flex", alignItems: "center", justifyContent: "center", height: 24, mb: "6px"}}>{handle}</Box>
        )}
        <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800, lineHeight: 1.15, color: color.ink}}>
          {place.name}
        </Box>
        {place.address && (
          <Box component="p" sx={{m: "4px 0 0", fontSize: 14, color: color.muted}}>
            {place.address}
          </Box>
        )}
      </Box>
      {/* Natjecanja's tabs, fixed under the name */}
      <Box ref={tabsRef} sx={{flex: "none", p: "0 20px 10px"}}>
        <PillTabs<NatTab> items={NAT_TABS.map((t) => ({...t, live: t.key === "uzivo" && liveHere}))} value={tab} onChange={onTab} label="Natjecanja ovdje" idPrefix="karta-natjecanja" size="list" />
      </Box>
      {/* a new tab starts at its top (keyed by it), not where the last one was scrolled to */}
      <Box key={tab} sx={{flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain"}}>
        <Box ref={bodyRef} {...tabPanelProps("karta-natjecanja", tab)} sx={{display: "flex", flexDirection: "column", gap: "10px", p: "2px 20px 6px"}}>
          {Object.entries(errors).map(
            ([which, e]) =>
              e && (
                <ErrorNote key={which} onRetry={e.retry}>
                  {e.text}
                </ErrorNote>
              )
          )}
          <NatGroupsCard groups={groups} loading={loading} rows={2} empty={<NatEmpty tab={tab} signedIn={signedIn} back="/zajednica/karta" here />} />
        </Box>
      </Box>
      {/* fixed under the list: only the competitions scroll (the user, 29.11.) */}
      <Box ref={footRef} sx={{flex: "none", p: "10px 20px calc(16px + env(safe-area-inset-bottom))"}}>
        {place.url && (
          <Box
            component="a"
            href={place.url}
            target="_blank"
            rel="noopener noreferrer"
            sx={{...buttonBase, height: 50, borderRadius: "25px", background: color.navy, color: color.white, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 16, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 18}}}
          >
            <PlaceOutlinedIcon aria-hidden />
            Otvori u Kartama
          </Box>
        )}
        <Box component="button" type="button" onClick={onClose} sx={visuallyHidden}>
          Zatvori karticu
        </Box>
      </Box>
    </Box>
  );
}

// the places with coordinates (GET /api/locations/map), again on reload()
function useMapLocations(): {places: MapLocation[] | null; error: string | null; reload: () => void} {
  const [places, setPlaces] = useState<MapLocation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError(null);
    getMapLocationsAPI()
      .then((list) => !cancelled && setPlaces(list))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "Karta se nije učitala."));
    return () => {
      cancelled = true;
    };
  }, [nonce]);
  return {places, error, reload: () => setNonce((n) => n + 1)};
}

// an element's whole height (padding and all) and where its bottom edge is on the screen, as they change; null until
// it is on screen
function useBox(): [(el: HTMLElement | null) => void, {height: number; bottom: number} | null] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<{height: number; bottom: number} | null>(null);
  useEffect(() => {
    if (!el) return;
    const read = () =>
      setBox((b) => {
        const next = {height: el.offsetHeight, bottom: Math.round(el.getBoundingClientRect().bottom)};
        return b && b.height === next.height && b.bottom === next.bottom ? b : next;
      });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, box];
}
