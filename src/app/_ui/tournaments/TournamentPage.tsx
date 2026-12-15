"use client";

import {arrivalAPI, signOffAPI} from "@/app/_fetchers/tournament";
import useEvery from "@/app/_hooks/useEvery";
import useNavStack from "@/app/_hooks/useNavStack";
import useOpenTable from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import {useTournament, useTournamentResults, useTournaments} from "@/app/_hooks/useTournaments";
import {nextKoloName} from "@/app/_lib/tournamentStages";
import {waitingWords} from "@/app/_lib/ui/tournamentStageUi";
import {leagueDateString} from "@/app/_lib/dates";
import {isComingUp} from "@/app/_lib/tournaments";
import {tableToPlay} from "@/app/_lib/ui/openTable";
import useAuthStore from "@/app/_store/authStore";
import {useTableChanged} from "@/app/_store/tableSignal";
import {color, font, shadow} from "@/app/_styles/tokens";
import {StartCard} from "@/app/_ui/home/StartCard";
import {buttonBase, Card, ConfirmSheet, EmptyState, ErrorNote, LoadingRows, PlayerPageTop} from "@/app/_ui/sp";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import {Box} from "@mui/material";
import {useSearchParams} from "next/navigation";
import React, {useEffect, useState} from "react";
import PlayerFrame from "./PlayerFrame";
import {EntriesPreview, InfoCard, PrizesCard, ResultsButton, SignUpCard, TournamentHead, UpcomingCard} from "./PlayerParts";
import TournamentOverview from "@/app/_ui/zavrseno/TournamentOverview";
import {useShare} from "@/app/_ui/zavrseno/ZavrsenoParts";
import SignUpSheet from "./SignUpSheet";
import {ArrivalAction, ArrivalCard, ExcludedCard, JoinedSheet, NoShowWinCard, OrganizerCard, WaitingSheet} from "./DayParts";

// A tournament's page (Claude Design "Natjecanja" R1–R5, D1–D2, W1, G0; "Potvrda dolaska" P1–P9; "Nedolazak za stol"
// N5, N6, N8; "Zabrana prijava" ZP1). Before it starts: the navy card of the sign-ups (Prijavi se, or the team signed
// up or waiting, with Tu smo on the day), the organizer, the details, the prizes and the teams signed up. On the day:
// the player's table (Nastavi igru / Započni igru), a table won without play, the team out of the tournament, joining
// (Želimo uskočiti) and leaving (Odlazimo), and Poredak i rezultati. Once it is over: the start screen of a finished
// competition (TournamentOverview: Vaš turnir or the winner, then Poredak, Rezultati kola, Moje partije, Statistika,
// Ekipe and the place; DECISIONS 176) and Podijeli in the top row. Public: a visitor sees it read-only.
// ?prijava=1 (a visitor's Prijavi se, back from logging in) opens the sign-up sheet at once.
export default function TournamentPage({id}: {id: number}) {
  const meId = useAuthStore((s) => s.user?.id ?? null);
  const signedIn = meId != null;
  const {tournament: t, error, notFound, reload, refresh} = useTournament(id);
  const nav = useNavStack(t ? t.name : null, "/turniri");
  const params = useSearchParams();
  const [sheet, setSheet] = useState(false);
  const [withdraw, setWithdraw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [arrivalBusy, setArrivalBusy] = useState<ArrivalAction | null>(null);
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  const [joined, setJoined] = useState<string | null>(null);
  // a sign-up that went on the waiting list: the sheet with the team's place, once the page has it (DECISIONS #93)
  const [waitSheet, setWaitSheet] = useState(false);
  const {table: openTable, reload: reloadTable} = useOpenTable("tournament");
  const game = useStartGame({scope: "tournament"});
  const {tournaments} = useTournaments();
  const today = leagueDateString();
  const share = useShare(t ? t.name : "Turnir", t?.winner ? `${t.name}: pobjednik ${t.winner.team_name}` : t ? t.name : "");

  // a tournament being played (or on its day, the arrival window) comes in again every 20 s, and the player's table with
  // it on the same tick, so a Kolo published or a table closed meanwhile shows without a reload (#85)
  const live = t?.phase === "active" || (t?.day != null && t.day.phase !== "before" && t.phase === "upcoming");
  // Švicarac + playoff being played: the stages, for what the team's card says between its tables (DECISIONS 174)
  const staged = t?.format === "SWISS_PLAYOFF" && t.phase === "active";
  const stages = useTournamentResults(staged ? id : null);
  useEvery(live ? 20_000 : undefined, () => {
    refresh();
    reloadTable();
    if (staged) stages.refresh();
  });
  // an answer to "Jesu li … za stolom?" given over this page: Pobjeda bez igre at once, not on the next tick
  useTableChanged(refresh);
  useEffect(() => {
    if (t && params.get("prijava") === "1" && signedIn && t.signups_open_now && !t.me) setSheet(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t?.id]);

  const arrival = async (action: ArrivalAction) => {
    if (!t || arrivalBusy) return;
    setArrivalBusy(action);
    setArrivalError(null);
    try {
      await arrivalAPI(t.id, action);
      reload();
    } catch (e) {
      setArrivalError(e instanceof Error ? e.message : "Nije spremljeno.");
    }
    setArrivalBusy(null);
  };

  const signOff = async () => {
    if (!t?.me) return;
    setBusy(true);
    setWithdrawError(null);
    try {
      await signOffAPI(t.id, t.me.team_id);
      setWithdraw(false);
      reload();
    } catch (e) {
      setWithdrawError(e instanceof Error ? e.message : "Ekipa nije odjavljena.");
    }
    setBusy(false);
  };

  const others = (tournaments ?? []).filter((x) => isComingUp(x, leagueDateString()) && x.id !== id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const myTable = tableToPlay(openTable, id, t?.my_last_table);
  // the day has started (the start time or Kolo 1): no more signing off
  const dayClosed = t?.day?.phase === "closed";
  // a table of the Kolo being played won without play (Pobjeda bez igre)
  const wonWithoutPlay = t?.my_last_table && t.my_last_table.won && t.my_last_table.kolo === t.live_kolo ? t.my_last_table : null;

  return (
    <PlayerFrame>
      <PlayerPageTop kind="Turnir" nav={nav} right={t?.phase === "finished" ? share.button : undefined} />
      {share.notice && (
        <Card role="status" sx={{p: "10px 16px", fontSize: 14}}>
          {share.notice}
        </Card>
      )}
      {notFound ? (
        <Card>
          <EmptyState>Ovaj turnir ne postoji.</EmptyState>
        </Card>
      ) : error && !t ? (
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
      ) : !t ? (
        <Card>
          <LoadingRows rows={6} height={56} />
        </Card>
      ) : (
        <>
          <TournamentHead t={t} today={today} />
          {t.phase === "upcoming" && (
            <>
              {t.me ? (
                <ArrivalCard t={t} busy={arrivalBusy} error={arrivalError} onAction={arrival} />
              ) : (
                <SignUpCard t={t} meId={meId} signedIn={signedIn} onSignUp={() => setSheet(true)} />
              )}
              {(t.me || t.my_ban) && <OrganizerCard phone={t.organizer_phone} />}
              <InfoCard t={t} hidePlace={t.me?.status === "REGISTERED"} />
              <PrizesCard prizes={t.prizes} startsOpen={t.me != null} />
              <EntriesPreview t={t} meId={meId} />
              {t.me && !dayClosed && (
                <Box
                  component="button"
                  type="button"
                  onClick={() => setWithdraw(true)}
                  sx={{...buttonBase, alignSelf: "center", height: 48, display: "flex", alignItems: "center", gap: "8px", px: "16px", borderRadius: "14px", color: color.red, fontSize: 15, fontWeight: 700, "& svg": {fontSize: 20}}}
                >
                  <LogoutRoundedIcon aria-hidden />
                  {t.me.status === "WAITING" ? "Makni se s liste čekanja" : "Odjavi se s turnira"}
                </Box>
              )}
            </>
          )}
          {t.phase === "active" && (
            <>
              {t.me?.excluded ? (
                <ExcludedCard t={t} />
              ) : myTable ? (
                <StartCard table={myTable} starting={game.starting} onStart={game.start} />
              ) : wonWithoutPlay ? (
                <NoShowWinCard last={wonWithoutPlay} next={nextKoloName(t, t.live_kolo ?? 0)} />
              ) : t.me && (t.me.status === "WAITING" || !t.me.active || t.me.plays_from) ? (
                <ArrivalCard t={t} busy={arrivalBusy} error={arrivalError} onAction={arrival} />
              ) : !t.me && t.signups_open_now ? (
                // Otvorene prijave: a team can still come in while the tournament is played (DECISIONS #88)
                <SignUpCard t={t} meId={meId} signedIn={signedIn} onSignUp={() => setSheet(true)} />
              ) : (
                t.me?.status === "REGISTERED" && <WaitingCard team={t.me.team_name} {...waitingWords(t, staged ? stages.results : null)} onLeave={() => arrival("leave")} leaving={arrivalBusy === "leave"} />
              )}
              {game.error && <ErrorNote>{game.error}</ErrorNote>}
              <ResultsButton t={t} />
              {t.me && <OrganizerCard phone={t.organizer_phone} />}
            </>
          )}
          {/* over: the start screen of a finished competition (canvas NZ T1, T2; DECISIONS 176) */}
          {t.phase === "finished" && <TournamentOverview t={t} />}
          {t.phase === "cancelled" && (
            <>
              <Card sx={{p: "16px 18px", fontSize: 15, lineHeight: 1.5}}>Turnir je otkazan. Prijave su zatvorene i turnir se neće igrati.</Card>
              <InfoCard t={t} />
            </>
          )}
          {t.phase !== "upcoming" && others.length > 0 && (
            <Box component="section" aria-label="Nadolazeći turniri" sx={{display: "flex", flexDirection: "column", gap: "8px", pt: "6px"}}>
              <Box component="h2" sx={{m: 0, px: "4px", fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
                Nadolazeći turniri
              </Box>
              <Box component="ul" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: "10px"}}>
                {others.map((o) => (
                  <UpcomingCard key={o.id} t={o} />
                ))}
              </Box>
            </Box>
          )}
          {signedIn && t.phase === "upcoming" && (
            <SignUpSheet
              t={t}
              open={sheet}
              onClose={() => setSheet(false)}
              onDone={(status, team) => {
                setSheet(false);
                if (status === "WAITING") setWaitSheet(true);
                else if (t.day && team) setJoined(team);
                reload();
              }}
            />
          )}
          {joined && <JoinedSheet open={joined != null} onClose={() => setJoined(null)} t={t} team={joined} />}
          {t.me?.status === "WAITING" && (
            <WaitingSheet
              open={waitSheet}
              onClose={() => setWaitSheet(false)}
              onLeave={() => {
                setWaitSheet(false);
                setWithdraw(true);
              }}
              t={t}
              me={t.me}
            />
          )}
          {t.me && (
            <ConfirmSheet
              open={withdraw}
              onClose={() => setWithdraw(false)}
              onConfirm={signOff}
              title={t.me.status === "WAITING" ? `Maknuti ekipu ${t.me.team_name} s liste čekanja?` : `Odjaviti ekipu ${t.me.team_name} s turnira?`}
              text="Ekipa više neće biti na popisu prijavljenih. Možeš se ponovo prijaviti dok su prijave otvorene."
              action="Odjavi ekipu"
              icon={<LogoutRoundedIcon />}
              busy={busy}
              error={withdrawError}
            />
          )}
        </>
      )}
    </PlayerFrame>
  );
}

// On the day, between the player's tables: their team, what comes next (waitingWords), and Odlazimo (asked first)
function WaitingCard({team, text, leave, onLeave, leaving}: {team: string; text: string; leave: boolean; onLeave: () => void; leaving: boolean}) {
  const [asking, setAsking] = useState(false);
  return (
    <Box component="section" aria-label="Tvoja ekipa" sx={{flex: "none", borderRadius: "24px", background: color.navy, color: color.white, p: "18px", display: "flex", flexDirection: "column", gap: "8px", boxShadow: shadow.hero}}>
      <Box component="h2" sx={{m: 0, fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
        Tvoja ekipa
      </Box>
      <Box sx={{fontFamily: font.display, fontSize: 30, fontWeight: 800, lineHeight: 1, overflowWrap: "anywhere"}}>{team}</Box>
      <Box sx={{fontSize: 15, lineHeight: 1.45, color: color.cream}}>{text}</Box>
      {leave && (
        <Box
          component="button"
          type="button"
          onClick={() => setAsking(true)}
          sx={{...buttonBase, alignSelf: "center", height: 44, px: "14px", borderRadius: "12px", color: color.cream, fontSize: 15, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: "3px"}}
        >
          Odlazimo
        </Box>
      )}
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          await onLeave();
          setAsking(false);
        }}
        title="Odlazite s turnira?"
        text="Ekipa postaje Neaktivna i ne igra sljedeća kola. Odigrana kola ostaju u poretku."
        action="Odlazimo"
        icon={<LogoutRoundedIcon />}
        busy={leaving}
        error={null}
      />
    </Box>
  );
}
