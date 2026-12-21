"use client";

import {BRAND} from "@/app/_lib/brand";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {createBlokTeamAPI, getBlokLineupAPI, getBlokTeamsAPI, startTeamSeriesAPI} from "@/app/_fetchers/blok";
import type {BlokLineupView, BlokTeamView} from "@/app/_interfaces/blok";
import {DEFAULT_TARGET, isBlokTarget, type BlokTarget, type MatchEnd} from "@/app/_lib/blok/rules";
import {orderOpponents} from "@/app/_lib/blok/view";
import {authHref} from "@/app/_lib/publicPaths";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, shadow} from "@/app/_styles/tokens";
import {NotRatedNote} from "@/app/_ui/blok/BlokParts";
import {useRead} from "@/app/_ui/blok/data";
import {BlokLineup} from "@/app/_ui/blok/Lineup";
import {BlokSubPage, DealDirPicker, MatchEndSetting, SectionTitle, SettingTitle, TargetPicker, VersusCard, ZvanjaSetting} from "@/app/_ui/blok/Settings";
import type {DealDir} from "@/app/_lib/blok/dealer";
import {playersLine, TeamList} from "@/app/_ui/blok/Teams";
import {NewTeamForm, shareInvite} from "@/app/_ui/teams/NewTeamForm";
import {ActionBar, BottomSheet, CenteredSpinner, ErrorNote, LoadingRows, PrimaryButton, SuccessNote} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import {Box} from "@mui/material";
import {useSearchParams} from "next/navigation";
import React, {useEffect, useState} from "react";

// Ekipe iz aplikacije (canvas BlokEkipe0–3, BlokEkipePostavke, BlokPoziv; note c3): one page, step by step, each step in
// the address so the phone's Back goes a step back. 1 the viewer's team (several: pick; one: it starts at the
// opponent; none: Kreiraj ekipu or Mi · Vi), 2 the opponent (Pozovi protivnike shares the Registracija link, answer
// 38), 3 the target and zvanja (41, Sa zvanjima; Treseta: and Kraj partije, S ovim dosta), 4 Tko igra ovu partiju?, then Započni igru starts a new serija
// from 0 : 0 (answer 34). Nova serija on a team's win screen opens step 3 with the serija's settings (answer 35).
// Needs a login.

type Step = "moja" | "protivnik" | "postavke" | "igraci";
const STEPS: Step[] = ["moja", "protivnik", "postavke", "igraci"];

export default function BlokTeamsPage() {
  const router = useTransitionRouter();
  const q = useSearchParams();
  const step: Step = STEPS.includes(q.get("korak") as Step) ? (q.get("korak") as Step) : "moja";
  const mineId = Number(q.get("ekipa1")) || null;
  const otherId = Number(q.get("ekipa2")) || null;
  const asked = Number(q.get("do"));
  const target: BlokTarget = isBlokTarget(asked) ? asked : DEFAULT_TARGET;
  const declarations = q.get("zvanja") !== "0";
  const dealDir: DealDir = q.get("smjer") === "-1" ? -1 : 1;
  // Kraj partije (Treseta's): kraj=prolaz, or S ovim dosta
  const matchEnd: MatchEnd = q.get("kraj") === "prolaz" ? "NA_PROLAZ" : "S_OVIM_DOSTA";
  const {data: teams, error, reload, setData} = useRead(getBlokTeamsAPI, []);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [invited, setInvited] = useState<string | null>(null);

  const href = (p: Partial<{korak: Step; ekipa1: number | null; ekipa2: number | null; do: number; zvanja: boolean; kraj: MatchEnd; smjer: DealDir}>) => {
    const v = {korak: step, ekipa1: mineId, ekipa2: otherId, do: target, zvanja: declarations, kraj: matchEnd, smjer: dealDir, ...p};
    const params = new URLSearchParams({korak: v.korak});
    if (v.ekipa1) params.set("ekipa1", String(v.ekipa1));
    if (v.ekipa2) params.set("ekipa2", String(v.ekipa2));
    if (v.korak === "postavke" || v.korak === "igraci") {
      params.set("do", String(v.do));
      params.set("zvanja", v.zvanja ? "1" : "0");
      if (v.kraj === "NA_PROLAZ") params.set("kraj", "prolaz");
      if (v.smjer === -1) params.set("smjer", "-1");
    }
    return `/blok/ekipe?${params}`;
  };
  const go = (p: Parameters<typeof href>[0]) => router.push(href(p));
  const swap = (p: Parameters<typeof href>[0]) => router.router.replace(href(p), {scroll: false});

  const mine = teams?.mine.find((t) => t.id === mineId) ?? null;
  const other = teams?.others.find((t) => t.id === otherId) ?? null;
  // with one team, the page starts at the opponent (note c3); not on the computer, which goes to its Početna
  const isDesktop = useIsDesktop();
  useEffect(() => {
    if (!isDesktop && teams && step === "moja" && !mineId && teams.mine.length === 1) swap({korak: "protivnik", ekipa1: teams.mine[0].id});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, step, mineId, isDesktop]);

  const pairWins = (t: BlokTeamView) => teams?.pairs.find((p) => p.a === mineId && p.b === t.id) ?? null;
  const opponentLine = (t: BlokTeamView) => {
    const p = pairWins(t);
    return p ? `${playersLine(t)} · ${p.wins[0]} : ${p.wins[1]} u Bloku` : playersLine(t);
  };
  const opponents = teams ? orderOpponents(teams.others, teams.pairs, mineId) : [];

  const inviteOpponents = async () => {
    const url = `${window.location.origin}${authHref("/signup", "/blok/ekipe")}`;
    const r = await shareInvite(`Napravite račun u ${BRAND.name.replace("Liga", "Ligi")} i svoju ekipu, pa igramo trešetu u Bloku: ${url}`);
    setInvited(r === "shared" ? "Poziv je poslan. Kad naprave račun i ekipu, bit će na popisu." : r === "copied" ? "Poveznica je kopirana. Pošalji je protivnicima." : r === "failed" ? "Poveznica se nije mogla podijeliti." : null);
  };

  const created = async (name: string, partnerId: number) => {
    setBusy(true);
    setActionError(null);
    try {
      const team = await createBlokTeamAPI(name, partnerId);
      const fresh = await getBlokTeamsAPI();
      setData(fresh);
      setCreating(false);
      go({korak: "protivnik", ekipa1: team.id, ekipa2: null});
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Ekipa nije napravljena.");
    }
    setBusy(false);
  };

  const slots: [{name: string; placeholder?: boolean; photoUrl?: string | null}, {name: string; placeholder?: boolean; photoUrl?: string | null}] = [
    mine ? {name: mine.name, photoUrl: mine.photoUrl} : {name: "Tvoja ekipa", placeholder: true},
    other ? {name: other.name, photoUrl: other.photoUrl} : {name: "Protivnik", placeholder: true},
  ];
  const picking = step === "moja" || step === "protivnik";

  let body: React.ReactNode;
  if (error) body = <ErrorNote onRetry={reload}>{error}</ErrorNote>;
  else if (!teams) body = <LoadingRows rows={4} height={64} />;
  else if (step === "moja" && teams.mine.length === 0) {
    // Ekipe 0: no team yet
    body = (
      <>
        <Box sx={{background: color.white, borderRadius: "24px", boxShadow: shadow.card, p: "26px 22px 22px", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", textAlign: "center"}}>
          <Box component="span" aria-hidden sx={{width: 64, height: 64, borderRadius: "50%", background: color.paper, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 32}}}>
            <GroupsRoundedIcon />
          </Box>
          <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800}}>
            Još nemaš ekipu
          </Box>
          <Box component="p" sx={{m: 0, fontSize: 14.5, lineHeight: 1.45, color: color.ink2}}>
            Ekipa ste ti i partner s kojim igraš. Napravi je jednom i koristi je u Bloku, ligama i turnirima.
          </Box>
          <PrimaryButton icon={<AddRoundedIcon />} onClick={() => setCreating(true)} height={52} sx={{mt: "6px"}}>
            Kreiraj ekipu
          </PrimaryButton>
        </Box>
        <Box component={TransitionLink} href="/blok/mi-vi/nova" sx={{alignSelf: "center", minHeight: 40, display: "flex", alignItems: "center", fontSize: 15, fontWeight: 600, color: color.navy}}>
          Ili igraj Mi · Vi, bez ekipa
        </Box>
      </>
    );
  } else if (step === "moja") {
    body = (
      <>
        <SectionTitle>Izaberi svoju ekipu</SectionTitle>
        <TeamList
          label="Tvoje ekipe"
          placeholder="Traži svoju ekipu"
          side={0}
          teams={teams.mine}
          picked={mineId}
          sub={playersLine}
          first={{title: "Kreiraj ekipu", text: "Nova ekipa, pozovi igrače", onClick: () => setCreating(true)}}
          onPick={(t) => go({korak: "protivnik", ekipa1: t.id, ekipa2: otherId === t.id ? null : otherId})}
        />
      </>
    );
  } else if (step === "protivnik") {
    body = (
      <>
        <SectionTitle>Izaberi protivnika</SectionTitle>
        <TeamList
          label="Protivnici"
          placeholder="Traži protivnika"
          side={1}
          teams={opponents}
          picked={otherId}
          sub={opponentLine}
          first={{title: "Pozovi protivnike", text: "Protivnika nema u aplikaciji? Pošalji im poveznicu", onClick: inviteOpponents}}
          onPick={(t) => swap({ekipa2: t.id})}
        />
        {invited && <SuccessNote>{invited}</SuccessNote>}
      </>
    );
  } else if (step === "postavke") {
    body = (
      <>
        <SettingTitle>Igra se do</SettingTitle>
        <TargetPicker value={target} onChange={(t) => swap({do: t})} />
        <ZvanjaSetting declarations={declarations} onChange={(d) => swap({zvanja: d})} />
        <MatchEndSetting value={matchEnd} onChange={(e) => swap({kraj: e})} />
        <SettingTitle>Smjer miješanja</SettingTitle>
        <DealDirPicker value={dealDir} onChange={(d) => swap({smjer: d})} />
      </>
    );
  }

  const start = async (players: [[number, number], [number, number]]) => {
    if (!mineId || !otherId) return;
    setBusy(true);
    setActionError(null);
    try {
      const {gameId} = await startTeamSeriesAPI({team1Id: mineId, team2Id: otherId, target, declarations, matchEnd, dealDir, players});
      router.replace(`/blok/partija/${gameId}`);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Serija nije započeta.");
      setBusy(false);
    }
  };

  return (
    // the steps that pick a team fill the screen and scroll only their list
    <BlokSubPage title="Ekipe iz aplikacije" fallback="/blok/nova" gap={12} fill={picking && (teams?.mine.length ?? 0) > 0}>
      {step !== "igraci" && (
        <>
          <SettingTitle>Tko igra</SettingTitle>
          <VersusCard slots={slots} active={step === "moja" ? 0 : step === "protivnik" ? 1 : null} onPick={picking || step === "postavke" ? (i) => go({korak: i === 0 ? "moja" : "protivnik"}) : undefined} />
        </>
      )}
      {step === "igraci" && mineId && otherId ? (
        <LineupStep team1Id={mineId} team2Id={otherId} busy={busy} error={actionError} onStart={start} />
      ) : (
        body
      )}
      {(step === "protivnik" || step === "postavke") && (
        <ActionBar note={<NotRatedNote text="Nije rejtingirano" />}>
          {step === "protivnik" ? (
            <PrimaryButton disabled={!mine || !other} onClick={() => go({korak: "postavke"})}>
              Kreni
            </PrimaryButton>
          ) : (
            <PrimaryButton disabled={!mine || !other} onClick={() => go({korak: "igraci"})}>
              Dalje
            </PrimaryButton>
          )}
        </ActionBar>
      )}
      <BottomSheet open={creating} onClose={() => setCreating(false)} title="Nova ekipa" closable tall busy={busy}>
        <NewTeamForm
          me={null}
          inviteText={(teammate) => `${teammate ? `${teammate}, ` : ""}napravi račun u ${BRAND.name.replace("Liga", "Ligi")} pa igramo trešetu u Bloku: ${window.location.origin}${authHref("/signup", "/blok/ekipe")}`}
          submitLabel="Kreiraj ekipu"
          busy={busy}
          error={actionError}
          onSubmit={created}
        />
      </BottomSheet>
    </BlokSubPage>
  );
}

// Tko igra ovu partiju? of the new serija
function LineupStep({team1Id, team2Id, busy, error, onStart}: {team1Id: number; team2Id: number; busy: boolean; error: string | null; onStart: (players: [[number, number], [number, number]]) => void}) {
  const [lineup, setLineup] = useState<BlokLineupView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    getBlokLineupAPI({team1Id, team2Id})
      .then(setLineup)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Igrači se nisu učitali."));
  }, [team1Id, team2Id]);
  if (loadError) return <ErrorNote>{loadError}</ErrorNote>;
  if (!lineup) return <CenteredSpinner />;
  return <BlokLineup lineup={lineup} fromLastGame={false} busy={busy} error={error} onStart={onStart} />;
}
