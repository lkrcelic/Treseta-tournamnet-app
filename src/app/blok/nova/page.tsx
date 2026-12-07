"use client";

import {getBlokSeriesAPI} from "@/app/_fetchers/blok";
import type {BlokSeriesRow} from "@/app/_interfaces/blok";
import {bySeriesPlayed, continueHref} from "@/app/_lib/blok/view";
import {matchesQuery} from "@/app/_lib/ui/text";
import useGuestSheet from "@/app/_store/guestSheetStore";
import {color} from "@/app/_styles/tokens";
import {ChoiceCard, MiViMark, SeriesRowCard} from "@/app/_ui/blok/BlokParts";
import {deviceSeriesRow, useSignedIn} from "@/app/_ui/blok/data";
import {BlokSubPage, SectionTitle} from "@/app/_ui/blok/Settings";
import {EmptyState, ErrorNote, LoadingRows, SearchInput} from "@/app/_ui/sp";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import {Box} from "@mui/material";
import {useEffect, useState} from "react";

// Nova partija (canvas BlokNova): a screen, not a sheet (note c1). Nova serija: Mi · Vi or Ekipe iz aplikacije; Nastavi
// seriju: every serija of the player (answer 44), searched by the sides' names. Public; Ekipe iz aplikacije asks a
// guest to log in.
export default function BlokNewPage() {
  const signedIn = useSignedIn();
  const showGuestSheet = useGuestSheet((s) => s.show);
  const [rows, setRows] = useState<BlokSeriesRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (signedIn == null) return;
    if (!signedIn) {
      const r = deviceSeriesRow();
      setRows(r ? [r] : []);
      return;
    }
    getBlokSeriesAPI()
      .then((r) => setRows(bySeriesPlayed(r)))
      .catch((e) => setError(e instanceof Error ? e.message : "Serije se nisu učitale."));
  }, [signedIn]);

  const shown = (rows ?? []).filter((r) => matchesQuery(`${r.sides[0].name} ${r.sides[1].name}`, query));

  return (
    <BlokSubPage title="Nova partija" gap={12}>
      <SectionTitle>Nova serija</SectionTitle>
      <ChoiceCard icon={<MiViMark size={15} />} iconBg={color.paper} title="Mi · Vi" text="Bez imena, odmah." href="/blok/mi-vi/nova" chevron />
      {signedIn ? (
        <ChoiceCard icon={<GroupsRoundedIcon />} iconBg={color.navy} iconInk={color.white} title="Ekipe iz aplikacije" text="Tvoja ekipa protiv druge, ide u povijest obje." href="/blok/ekipe" chevron />
      ) : (
        <ChoiceCard icon={<GroupsRoundedIcon />} iconBg={color.navy} iconInk={color.white} title="Ekipe iz aplikacije" text="Tvoja ekipa protiv druge, ide u povijest obje." onClick={() => showGuestSheet("/blok/ekipe")} chevron />
      )}
      {(rows == null || rows.length > 0 || error) && (
        <>
          <SectionTitle sx={{pt: "12px"}}>Nastavi seriju</SectionTitle>
          {error ? (
            <ErrorNote>{error}</ErrorNote>
          ) : rows == null ? (
            <LoadingRows rows={3} height={72} />
          ) : (
            <>
              {rows.length > 3 && <SearchInput variant="white" height={48} placeholder="Traži po imenu ekipe" aria-label="Traži seriju po imenu ekipe" value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} />}
              <Box component="ul" aria-label="Nastavi seriju" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: "12px"}}>
                {shown.map((r) => (
                  <Box component="li" key={`${r.kind}${r.id}`} sx={{display: "flex", flexDirection: "column"}}>
                    <SeriesRowCard row={r} href={continueHref(r)} />
                  </Box>
                ))}
              </Box>
              {shown.length === 0 && <EmptyState>Nijedna serija ne odgovara traženju.</EmptyState>}
            </>
          )}
        </>
      )}
    </BlokSubPage>
  );
}
