"use client";

import {getNightSelectionAPI} from "@/app/_fetchers/league/nights";
import {NightSelectionView} from "@/app/_interfaces/league";
import {DEFAULT_TOP, defaultTop, draftError, firstOfStandings, NightListDraft, nightListCount, selectionChange, topHelp, withWay} from "@/app/_lib/nightList";
import {teamTag} from "@/app/_lib/ui/teamTag";
import {color, tint} from "@/app/_styles/tokens";
import {PhoneStepper} from "@/app/_ui/admin/AdminParts";
import TeamChipBadge from "@/app/_ui/teams/TeamChipBadge";
import {ErrorNote, LoadingRows, OutlineButton, Segmented, SwitchRow} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React, {useEffect, useMemo, useState} from "react";

type Way = "all" | "selected";
const WAYS: {key: Way; label: string}[] = [
  {key: "all", label: "Sve ekipe lige"},
  {key: "selected", label: "Samo odabrane"},
];

const helpSx = {fontSize: 13, lineHeight: 1.4, color: color.muted, pl: "4px"} as const;
const labelSx = {fontSize: 14, fontWeight: 600, color: color.ink2, pl: "4px", minWidth: 0} as const;

// Uredi večer's Tko igra ovu večer (Claude Design "Ekipe večeri" frame 2 and M2, DECISIONS 147): the night's way and
// list as saved and as the admin is changing them. enabled: an existing night (a new one is every team's until saved).
export function useNightListDraft(leagueId: number | undefined, date: string, enabled: boolean) {
  const [view, setView] = useState<NightSelectionView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [draft, setDraft] = useState<NightListDraft | null>(null);
  // the stepper's N, applied by Odaberi prvih N
  const [n, setN] = useState(DEFAULT_TOP);

  useEffect(() => {
    if (!enabled || leagueId == null) return;
    let cancelled = false;
    setLoadError(null);
    getNightSelectionAPI(leagueId, date)
      .then((v) => {
        if (cancelled) return;
        setView(v);
        setDraft({selectedOnly: v.selected_only, top: v.selected_count, picked: v.team_ids});
        setN(v.selected_count ?? defaultTop(v.teams.length));
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : "Popis večeri se nije učitao."));
    return () => {
      cancelled = true;
    };
  }, [enabled, leagueId, date, nonce]);

  const order = useMemo(() => (view?.teams ?? []).map((t) => t.team_id), [view]);
  const change = view && draft ? selectionChange(view, draft) : undefined;
  return {
    enabled: enabled && leagueId != null,
    view,
    loadError,
    retry: () => setNonce((k) => k + 1),
    draft,
    n,
    setN,
    change,
    error: draft ? draftError(draft) : null,
    setWay: (way: Way) => setDraft((d) => d && withWay(d, way, order, n)),
    pickTop: () => setDraft((d) => d && {...d, top: n, picked: firstOfStandings(order, n)}),
    toggle: (teamId: number) => setDraft((d) => d && {...d, picked: d.picked.includes(teamId) ? d.picked.filter((id) => id !== teamId) : [...d.picked, teamId]}),
    // Spremi went through: what was sent is the night's now
    saved: () => setView((v) => v && draft && {...v, selected_only: draft.selectedOnly, ...(draft.selectedOnly && {selected_count: draft.top, team_ids: [...draft.picked]})}),
  };
}

export type NightListDraftState = ReturnType<typeof useNightListDraft>;

// The section under the night's places: Sve ekipe lige or Samo odabrane, then Prvih iz Ukupnog poretka with Odaberi
// prvih N and a switch per team in Ukupni poredak's order. A night with a second place is every team's (one place).
// phone: the shorter label and the list as long as it is (the sheet scrolls); on the desktop's card it scrolls itself.
export function NightListFields({list, second, phone = false, onChange}: {list: NightListDraftState; second: boolean; phone?: boolean; onChange: () => void}) {
  const {view, draft} = list;
  if (list.loadError) {
    return (
      <Section>
        <ErrorNote onRetry={list.retry}>{list.loadError}</ErrorNote>
      </Section>
    );
  }
  if (!view || !draft) {
    return (
      <Section>
        <LoadingRows rows={2} height={44} />
      </Section>
    );
  }
  const total = view.teams.length;
  const way: Way = draft.selectedOnly ? "selected" : "all";
  const changed = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
    f(...a);
    onChange();
  };
  return (
    <Section count={nightListCount(draft, total)}>
      <Segmented<Way>
        items={WAYS}
        value={way}
        // a night at two places is every team's
        onChange={changed((w: Way) => {
          if (w === "all" || !second) list.setWay(w);
        })}
        label="Tko igra ovu večer"
        variant="track"
        asTabs={false}
        size={40}
      />
      {!draft.selectedOnly ? (
        <Box sx={helpSx}>
          {second ? (
            "Večer samo za odabrane ekipe igra se na jednom mjestu: za Samo odabrane makni drugu lokaciju."
          ) : (
            <>
              Ovu večer vide i igraju sve ekipe lige, kao i dosad. Za finale odaberi <b>Samo odabrane</b>.
            </>
          )}
        </Box>
      ) : (
        <>
          <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px"}}>
            <Box sx={labelSx}>{phone ? "Prvih iz poretka" : "Prvih iz Ukupnog poretka"}</Box>
            <Box sx={{width: phone ? 170 : 180, flex: "none"}}>
              <PhoneStepper label="Prvih iz Ukupnog poretka" value={list.n} onChange={list.setN} min={2} max={Math.max(2, total)} less="Manje ekipa" more="Više ekipa" />
            </Box>
          </Box>
          <OutlineButton height={52} onClick={changed(list.pickTop)} sx={{borderRadius: "14px", border: `1px solid ${tint.navy[20]}`, background: color.white, fontSize: 15, fontWeight: 700}}>
            Odaberi prvih {list.n}
          </OutlineButton>
          <Box sx={helpSx}>{topHelp(view.after)}</Box>
          <Box
            component="ul"
            aria-label="Ekipe lige"
            sx={{listStyle: "none", m: 0, px: "12px", py: phone ? 0 : "4px", borderRadius: "16px", background: color.paper2, ...(!phone && {maxHeight: 336, overflowY: "auto"})}}
          >
            {view.teams.map((t) => {
              const on = draft.picked.includes(t.team_id);
              const tag = teamTag({ban: t.ban});
              return (
                <Box component="li" key={t.team_id}>
                  <SwitchRow checked={on} onChange={changed(() => list.toggle(t.team_id))} sx={{minHeight: 48, pl: 0, pr: 0, borderBottom: `1px solid ${tint.navy[8]}`, fontSize: 16, fontWeight: 500}}>
                    <Box component="span" aria-hidden sx={{flex: "none", width: phone ? 22 : 26, textAlign: "right", fontSize: phone ? 14 : 15, fontWeight: 700, color: color.muted}}>
                      {t.rank}
                    </Box>
                    <Box component="span" sx={{minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
                      {t.name}
                    </Box>
                    {tag && <TeamChipBadge chip={tag} />}
                  </SwitchRow>
                </Box>
              );
            })}
          </Box>
          {list.error && <Box sx={{...helpSx, color: color.red}}>{list.error}</Box>}
        </>
      )}
    </Section>
  );
}

// The divider, Tko igra ovu večer and its count ("16 / 28 igra"), then the fields
function Section({count, children}: {count?: string; children: React.ReactNode}) {
  return (
    <>
      <Box aria-hidden sx={{height: "1px", background: tint.navy[8], my: "2px"}} />
      <Box role="group" aria-labelledby="night-list-label" sx={{display: "flex", flexDirection: "column", gap: "10px"}}>
        <Box sx={{display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px"}}>
          <Box id="night-list-label" sx={labelSx}>
            Tko igra ovu večer
          </Box>
          {count && (
            <Box component="span" sx={{fontSize: 13, fontWeight: 700, color: color.muted}}>
              {count}
            </Box>
          )}
        </Box>
        {children}
      </Box>
    </>
  );
}
