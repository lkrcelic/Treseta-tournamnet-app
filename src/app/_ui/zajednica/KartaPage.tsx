"use client";

import {getMapLocationsAPI} from "@/app/_fetchers/locations";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import type {MapLocation} from "@/app/_interfaces/location";
import {kartaView, type KartaFilter} from "@/app/_lib/ui/karta";
import {natjecanjaRows} from "@/app/_lib/ui/natjecanja";
import {color, font, shadow} from "@/app/_styles/tokens";
import {buttonBase, EmptyState, ErrorNote, LoadingRows, visuallyHidden} from "@/app/_ui/sp";
import {NatRowLink} from "@/app/_ui/natjecanja/NatjecanjaList";
import useNatjecanjaData from "@/app/_ui/natjecanja/useNatjecanjaData";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {Box} from "@mui/material";
import {useRouter} from "next/navigation";
import React, {useEffect, useMemo, useState} from "react";
import {KartaMap} from "./KartaMap";

const FILTERS: {key: KartaFilter; label: string}[] = [
  {key: "sve", label: "Sve"},
  {key: "lige", label: "Lige"},
  {key: "turniri", label: "Turniri"},
];

// Karta, from Zajednica (REDESIGN_PLAN.md package 4, canvas ZajKarta, DECISIONS 113): the places on a map, Sve · Lige ·
// Turniri, a search, and the picked place's card with what is coming there (Natjecanja's rows and states) and Otvori u
// Kartama. A place is on it when its Google Maps link gave coordinates. Public; phone only (the computer goes to Burza).
export default function KartaPage() {
  const isDesktop = useIsDesktop();
  const router = useRouter();
  const nav = useNavStack("Karta", "/zajednica");
  const {places, error: placesError, reload: reloadPlaces} = useMapLocations();
  const data = useNatjecanjaData();
  const [filter, setFilter] = useState<KartaFilter>("sve");
  const [barRef, barHeight] = useBoxHeight();
  const [cardRef, cardHeight] = useBoxHeight();
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    if (isDesktop) router.replace("/burza");
  }, [isDesktop, router]);

  // what is coming at each place: Natjecanja's Sljedeće rows (kartaView: the filter, the search, the card)
  const coming = useMemo(() => natjecanjaRows({...data.input, tab: "sljedece"}), [data.input]);
  const {pins, current, rows} = kartaView(places ?? [], coming, filter, typed, picked);
  // the filter as a radio group: the arrows move the choice (WAI-ARIA radio group)
  const onFilterKey = (e: React.KeyboardEvent) => {
    const i = FILTERS.findIndex((f) => f.key === filter);
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const f = FILTERS[(next + FILTERS.length) % FILTERS.length];
    setFilter(f.key);
    (e.currentTarget.querySelector(`[data-filter="${f.key}"]`) as HTMLElement | null)?.focus();
  };

  if (isDesktop) return null;
  // the map is fitted between the controls on top and the card at the bottom (16 px apart from each)
  const top = (barHeight ?? 110) + 32;
  const bottom = (cardHeight ?? 300) + 16;
  return (
    <Box component="main" sx={{position: "fixed", inset: 0, background: color.paper, overflow: "hidden"}}>
      <Box component="h1" sx={visuallyHidden}>
        Karta
      </Box>
      <KartaMap pins={pins} selected={current?.location_id ?? null} onSelect={setPicked} fitKey={`${filter}|${typed}`} top={top} bottom={bottom} />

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
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTyped(e.target.value)}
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
                onClick={() => setFilter(f.key)}
                sx={{...buttonBase, flex: 1, height: 38, borderRadius: "19px", background: on ? color.navy : "none", color: on ? color.white : color.ink2, fontSize: 15, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px"}}
              >
                {f.key !== "sve" && <Box component="span" aria-hidden sx={{width: 8, height: 8, borderRadius: "4px", background: on ? color.white : f.key === "lige" ? color.navy : color.green}} />}
                {f.label}
              </Box>
            );
          })}
        </Box>
      </Box>

      <Box
        ref={cardRef}
        component="section"
        aria-label={current ? current.name : "Lokacija"}
        sx={{position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "48vh", minHeight: 180, overflowY: "auto", borderRadius: "28px 28px 0 0", background: color.white, boxShadow: shadow.sheet, p: "10px 20px calc(20px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: "10px"}}
      >
        <Box aria-hidden sx={{alignSelf: "center", width: 40, height: 5, borderRadius: "3px", background: color.hairline, mb: "6px"}} />
        {placesError ? (
          <ErrorNote onRetry={reloadPlaces}>{placesError}</ErrorNote>
        ) : !places || data.loading ? (
          <LoadingRows rows={3} />
        ) : !current ? (
          <EmptyState>{typed.trim() ? "Nijedna lokacija ne odgovara traženju." : "Zasad nijedna lokacija nije na karti."}</EmptyState>
        ) : (
          <>
            <Box>
              <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 26, fontWeight: 800, lineHeight: 1.1, color: color.ink}}>
                {current.name}
              </Box>
              {current.address && (
                <Box component="p" sx={{m: "4px 0 0", fontSize: 15, color: color.muted}}>
                  {current.address}
                </Box>
              )}
            </Box>
            {Object.entries(data.errors).map(
              ([which, e]) =>
                e && (
                  <ErrorNote key={which} onRetry={e.retry}>
                    {e.text}
                  </ErrorNote>
                )
            )}
            {rows.length ? (
              <Box component="ul" aria-label="Natjecanja ovdje" sx={{listStyle: "none", m: "0 -20px", p: 0, "& > li:first-of-type": {borderTop: 0}}}>
                {rows.map((r) => (
                  <NatRowLink key={r.key} r={r} />
                ))}
              </Box>
            ) : (
              <Box component="p" sx={{m: 0, fontSize: 15, color: color.muted}}>
                Ovdje zasad ništa nije na rasporedu.
              </Box>
            )}
            {current.url && (
              <Box
                component="a"
                href={current.url}
                target="_blank"
                rel="noopener noreferrer"
                sx={{...buttonBase, flex: "none", height: 56, borderRadius: "28px", background: color.navy, color: color.white, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 17, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 22}}}
              >
                <PlaceOutlinedIcon aria-hidden />
                Otvori u Kartama
              </Box>
            )}
          </>
        )}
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

// an element's whole height (padding and all) as it changes; null until it is on screen
function useBoxHeight(): [(el: HTMLElement | null) => void, number | null] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!el) return;
    setHeight(el.offsetHeight);
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, height];
}
