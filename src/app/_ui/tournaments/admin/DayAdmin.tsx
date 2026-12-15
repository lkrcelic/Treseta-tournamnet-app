"use client";

import {restoreTableAPI, setTableOutcomeAPI, setTeamDayAPI} from "@/app/_fetchers/tournament";
import {AdminTournament, KoloView} from "@/app/_interfaces/tournament";
import {clockLabel} from "@/app/_lib/gameTime";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {count, NounForms} from "@/app/_lib/ui/text";
import {exclusionAfter} from "@/app/_lib/ui/tournamentPrijave";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {buttonBase, ConfirmSheet, ellipsis} from "@/app/_ui/sp";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import TimerOffRoundedIcon from "@mui/icons-material/TimerOffRounded";
import TimerRoundedIcon from "@mui/icons-material/TimerRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import {Box} from "@mui/material";
import React, {useEffect, useState} from "react";

// The admin's tournament day, on the phone and the computer (Claude Design "Turniri admin" M2d, M2x, M2xc, M7b, M8b;
// "Potvrda dolaska" AD1, AD2; "Nedolazak za stol" NA1): the requests behind the one button beside a team's Dolazak
// (useTeamDay; the tables are in EntriesDesktop and the phone's Prijave, DECISIONS 148), what the start time will do,
// and the tables' statuses.

export const clockOf = (iso: string) => new Intl.DateTimeFormat("hr-HR", {timeZone: "Europe/Zagreb", hour: "numeric", minute: "2-digit", hourCycle: "h23"}).format(new Date(iso));

// The day has come: Tu smo is open, or the start time has passed before Kolo 1
export const dayOn = (t: AdminTournament) => t.phase === "upcoming" && t.day != null && t.day.phase !== "before";

const NOT_HERE: NounForms = ["ekipa koja nije tu ne igra", "ekipe koje nisu tu ne igraju", "ekipa koje nisu tu ne igra"];

const textButton = {...buttonBase, flex: "none", height: 36, px: "10px", borderRadius: "10px", fontSize: 13.5, fontWeight: 700, color: color.navy, whiteSpace: "nowrap", "&:hover": {background: color.paper}} as const;

// The admin's buttons of one team on the day and after the start, with their requests; onChanged takes the answer
export function useTeamDay(t: AdminTournament, onChanged: (t: AdminTournament) => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (key: string, teamId: number, body: {arrived?: boolean; excluded?: boolean; repechage?: boolean}) => {
    setBusy(key);
    setError(null);
    try {
      onChanged(await setTeamDayAPI(t.id, teamId, body));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Promjena nije spremljena.");
      return false;
    } finally {
      setBusy(null);
    }
  };
  return {busy, error, run, setError};
}

// The navy card's numbers on the day (M2d, AD2): "Potvrda dolaska do 10:00 · još 8 min", "14 tu · 8 nije potvrdilo"
export function useMinutesLeft(iso: string | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [iso]);
  if (!iso) return null;
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 60_000));
}

export function ArrivalSummaryLine({t}: {t: AdminTournament}) {
  const left = useMinutesLeft(t.day?.closes ?? null);
  const s = t.arrival_summary;
  if (!t.day || !s) return null;
  const closes = clockOf(t.day.closes);
  return (
    <Box component="span" sx={{display: "flex", flexDirection: "column", gap: "2px", minWidth: 0}}>
      <Box component="span" sx={{fontSize: 17, fontWeight: 700}}>
        {t.day.phase === "closed" ? `Potvrda dolaska zatvorena u ${closes}` : `Potvrda dolaska do ${closes}`}
      </Box>
      <Box component="span" sx={{fontSize: 14, color: color.cream}}>
        {s.here} tu · {s.not_confirmed} nije potvrdilo{t.day.phase === "open" && left != null ? ` · još ${left} min` : ""}
      </Box>
    </Box>
  );
}

// U 10:00: what the start time will do (AD1)
export function AtStartCard({t, sx}: {t: AdminTournament; sx?: object}) {
  const s = t.arrival_summary;
  if (!t.day || !s || t.day.phase === "closed" || t.phase !== "upcoming") return null;
  const lines: {icon: React.ReactNode; text: string}[] = [];
  if (s.will_be_inactive.length > 0) {
    lines.push({
      icon: <PersonOffRoundedIcon />,
      // not confirmed, or Otišla: "1 ekipa koja nije tu ne igra", "2 ekipe koje nisu tu ne igraju"
      text: `${count(s.will_be_inactive.length, NOT_HERE)} (${s.will_be_inactive.length === 1 ? "ostaje prijavljena" : "ostaju prijavljene"}).`,
    });
  }
  if (s.will_come_in.length > 0) {
    lines.push({icon: <PlayArrowRoundedIcon />, text: `${s.will_come_in.join(", ")} (lista čekanja, tu) ${s.will_come_in.length === 1 ? "ulazi" : "ulaze"} umjesto njih.`});
  }
  if (lines.length === 0) lines.push({icon: <CheckCircleRoundedIcon />, text: "Sve prijavljene ekipe su potvrdile dolazak."});
  return (
    <Box component="section" aria-label={`U ${clockOf(t.day.closes)}`} sx={{flex: "none", p: "16px 18px", borderRadius: "22px", background: color.white, boxShadow: shadow.card, display: "flex", flexDirection: "column", gap: "10px", ...sx}}>
      <Box component="h2" sx={{m: 0, display: "flex", alignItems: "center", gap: "6px", fontFamily: font.display, fontSize: 19, fontWeight: 800, "& svg": {fontSize: 20, color: color.navy}}}>
        <ScheduleRoundedIcon aria-hidden />U {clockOf(t.day.closes)}
      </Box>
      {lines.map((l) => (
        <Box key={l.text} sx={{display: "flex", gap: "8px", fontSize: 14, lineHeight: 1.4, "& svg": {fontSize: 18, color: color.ink2, flex: "none", mt: "1px"}}}>
          {l.icon}
          <span>{l.text}</span>
        </Box>
      ))}
      <Box sx={{fontSize: 13, color: color.muted}}>„Potvrdi dolazak” je za ekipe bez mobitela.</Box>
    </Box>
  );
}

// ---------- the tables' statuses (M7b, NA1) ----------

const STATE_TONE: Record<string, {bg: string; ink: string; icon: React.ReactNode}> = {
  asking: {bg: tint.gold[16], ink: color.ink, icon: <TimerRoundedIcon />},
  no_show: {bg: tint.red[10], ink: color.red, icon: <PersonOffRoundedIcon />},
  time_expired: {bg: tint.navy[10], ink: color.navy, icon: <TimerOffRoundedIcon />},
  skipped: {bg: color.lineFill, ink: color.ink2, icon: <TimerOffRoundedIcon />},
};

// The chip of a table with a status of the tournament day; "Upit · 1:52" counts down
export function StateChip({label, kind, skipAt}: {label: string; kind: string; skipAt?: string}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!skipAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [skipAt]);
  const tone = STATE_TONE[kind] ?? {bg: color.lineFill, ink: color.ink2, icon: null};
  const text = skipAt ? `Upit · ${clockLabel(Date.parse(skipAt) - now)}` : label;
  return (
    <Box component="span" sx={{flex: "none", display: "inline-flex", alignItems: "center", gap: "4px", height: 26, px: "8px", borderRadius: "8px", background: tone.bg, color: tone.ink, fontSize: 12.5, fontWeight: 800, letterSpacing: ".04em", textTransform: "uppercase", whiteSpace: "nowrap", "& svg": {fontSize: 15}}}>
      {tone.icon}
      {text}
    </Box>
  );
}

// The Kolo's tables whose day went other than a plain game (Upit, Nedolazak, Vrijeme isteklo, Preskočen), each with its
// line and a link to the table (the admin scorepad corrects the result). A skipped table and a no-show have Vrati stol
// and Uredi ishod.
export function TableStates({t, kolo, onChanged}: {t: AdminTournament; kolo: KoloView; onChanged: (t: AdminTournament) => void}) {
  const [restoring, setRestoring] = useState<KoloView["tables"][number] | null>(null);
  const [editing, setEditing] = useState<KoloView["tables"][number] | null>(null);
  const [outcome, setOutcome] = useState<Outcome>("SKIPPED");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const restore = async () => {
    if (!restoring) return;
    setBusy(true);
    setError(null);
    try {
      onChanged(await restoreTableAPI(t.id, restoring.id));
      setRestoring(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Stol nije vraćen.");
    } finally {
      setBusy(false);
    }
  };
  const saveOutcome = async () => {
    if (!editing) return;
    if (outcome === outcomeOf(editing)) {
      setEditing(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onChanged(await setTableOutcomeAPI(t.id, editing.id, outcome));
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ishod nije spremljen.");
    } finally {
      setBusy(false);
    }
  };
  const special = kolo.tables.filter((x) => x.state && ["asking", "no_show", "time_expired", "skipped"].includes(x.state.kind));
  if (special.length === 0) return null;
  return (
    <Box component="section" aria-label="Statusi stolova" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "8px"}}>
      <Box component="ul" sx={{listStyle: "none", m: 0, p: 0, borderRadius: "20px", background: color.white, boxShadow: shadow.card, overflow: "hidden"}}>
        {special.map((x, i) => (
          <Box component="li" key={x.id} sx={{borderTop: i ? `1px solid ${color.line}` : "none"}}>
            <Box
              component={TransitionLink}
              href={`/turniri/${t.id}/stol/${x.id}`}
              sx={{display: "flex", alignItems: "center", gap: "10px", p: "12px 10px 12px 14px", color: color.ink, textDecoration: "none"}}
            >
              <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px"}}>
                <Box sx={{display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap"}}>
                  <Box component="span" sx={{fontSize: 14, fontWeight: 800}}>
                    Stol {x.table_number}
                  </Box>
                  <StateChip label={x.state!.label} kind={x.state!.kind} skipAt={x.state!.skip_at} />
                </Box>
                <Box component="span" sx={{fontSize: 14, fontWeight: 600, ...ellipsis}}>
                  {x.team1.team_name} · {x.team2.team_name}
                </Box>
                {x.state!.note && (
                  <Box component="span" sx={{fontSize: 13, lineHeight: 1.4, color: color.ink2}}>
                    {x.state!.note}
                  </Box>
                )}
              </Box>
              <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 24, color: color.navy, flex: "none"}} />
            </Box>
            {(x.state!.kind === "skipped" || x.state!.kind === "no_show") && (
              <Box sx={{display: "flex", flexWrap: "wrap", gap: "4px", p: "0 10px 10px 8px"}}>
                <Box
                  component="button"
                  type="button"
                  aria-label={`Uredi ishod Stola ${x.table_number}`}
                  onClick={() => {
                    setError(null);
                    setOutcome(outcomeOf(x));
                    setEditing(x);
                  }}
                  sx={{...textButton, display: "flex", alignItems: "center", gap: "4px", "& svg": {fontSize: 18}}}
                >
                  <EditRoundedIcon aria-hidden />
                  Uredi ishod
                </Box>
                <Box
                  component="button"
                  type="button"
                  aria-label={`Vrati Stol ${x.table_number} u igru`}
                  onClick={() => {
                    setError(null);
                    setRestoring(x);
                  }}
                  sx={{...textButton, display: "flex", alignItems: "center", gap: "4px", "& svg": {fontSize: 18}}}
                >
                  <UndoRoundedIcon aria-hidden />
                  Vrati stol
                </Box>
              </Box>
            )}
          </Box>
        ))}
      </Box>
      <ConfirmSheet
        open={restoring != null}
        onClose={() => setRestoring(null)}
        onConfirm={restore}
        title={restoring ? `Vratiti Stol ${restoring.table_number} u igru?` : ""}
        text={
          restoring
            ? `${restoring.team1.team_name} i ${restoring.team2.team_name} igraju ovaj stol kao da su potvrdili da su tu.${restoring.state?.kind === "no_show" ? " Upisani rezultat nedolaska se briše." : ""} Ekipe koje je ovaj stol isključio vraćaju se u turnir${kolo.number === 1 ? ", a zabrana prijava im se ukida" : ""}. Neobjavljena skica sljedećeg kola se briše i slaže ponovo kad kolo završi.`
            : ""
        }
        action="Vrati stol"
        icon={<UndoRoundedIcon />}
        busy={busy}
        error={restoring ? error : null}
      />
      <ConfirmSheet
        open={editing != null}
        onClose={() => setEditing(null)}
        onConfirm={saveOutcome}
        title={editing ? `Ishod Stola ${editing.table_number}` : ""}
        text={editing ? outcomeText(editing, outcome, kolo.number) : ""}
        extra={editing ? <OutcomePicker table={editing} value={outcome} current={outcomeOf(editing)} onChange={setOutcome} disabled={busy} /> : null}
        action="Spremi ishod"
        icon={<EditRoundedIcon />}
        danger={false}
        busy={busy}
        error={editing ? error : null}
      />
      <Box sx={{px: "4px", fontSize: 13, lineHeight: 1.4, color: color.muted}}>Ispravak rezultata odmah mijenja poredak i rejting, i nakon kraja turnira.</Box>
    </Box>
  );
}

type Outcome = "TEAM1" | "TEAM2" | "SKIPPED";
type KoloTableRow = KoloView["tables"][number];

// The result a skipped table or a no-show has now
const outcomeOf = (x: KoloTableRow): Outcome => (x.state?.kind === "skipped" ? "SKIPPED" : x.team1_wins >= x.team2_wins ? "TEAM1" : "TEAM2");

function outcomeText(x: KoloTableRow, o: Outcome, koloNumber: number): string {
  const ban = koloNumber === 1;
  if (o === "SKIPPED") {
    return `Meč se ne boduje, ${x.team1.team_name} i ${x.team2.team_name} su isključeni iz turnira${ban ? " i dobivaju zabranu prijava" : ""}.`;
  }
  const [win, lose] = o === "TEAM1" ? [x.team1, x.team2] : [x.team2, x.team1];
  return `${win.team_name} dobivaju svaku partiju stola 5 : 0 i ostaju u turniru${ban ? " bez zabrane prijava" : ""}. ${lose.team_name} su isključeni${ban ? " i dobivaju zabranu prijava" : ""}. Neobjavljena skica sljedećeg kola slaže se ponovo.`;
}

// Uredi ishod's choices: either team's win, or nobody's (Preskočen)
function OutcomePicker({table, value, current, onChange, disabled}: {table: KoloTableRow; value: Outcome; current: Outcome; onChange: (o: Outcome) => void; disabled: boolean}) {
  const options: {value: Outcome; label: string}[] = [
    {value: "TEAM1", label: `Pobjeda: ${table.team1.team_name}`},
    {value: "TEAM2", label: `Pobjeda: ${table.team2.team_name}`},
    {value: "SKIPPED", label: "Nitko · preskočen"},
  ];
  return (
    <Box role="radiogroup" aria-label="Ishod stola" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "8px"}}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Box
            key={o.value}
            component="button"
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.label}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            sx={{
              ...buttonBase,
              display: "flex",
              alignItems: "center",
              gap: "10px",
              minHeight: 52,
              px: "14px",
              borderRadius: "14px",
              border: `1.5px solid ${on ? color.navy : color.borderControl}`,
              background: on ? tint.navy[10] : color.white,
              color: color.ink,
              fontSize: 15,
              fontWeight: on ? 700 : 600,
              textAlign: "left",
              "& svg": {fontSize: 22, color: on ? color.navy : color.muted, flex: "none"},
            }}
          >
            {on ? <CheckCircleRoundedIcon aria-hidden /> : <RadioButtonUncheckedRoundedIcon aria-hidden />}
            <Box component="span" sx={{flex: 1, minWidth: 0, ...ellipsis}}>
              {o.label}
            </Box>
            {o.value === current && (
              <Box component="span" sx={{flex: "none", fontSize: 12.5, fontWeight: 700, color: color.muted}}>
                sada
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

// Poredak's excluded teams: they keep their place with their Kolos played, dimmed, with the reason
export function ExcludedStandings({t}: {t: AdminTournament}) {
  const out = t.results.standings.filter((s) => s.excluded);
  if (out.length === 0) return null;
  return (
    <Box component="section" aria-label="Isključene ekipe" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "6px", p: "12px 14px", borderRadius: "18px", background: color.lineFill}}>
      {out.map((s) => (
        <Box key={s.team_id} sx={{display: "flex", alignItems: "center", gap: "8px", fontSize: 14, opacity: 0.85, minWidth: 0}}>
          <Box component="span" sx={{fontWeight: 700, ...ellipsis}}>
            {t.results.standings.indexOf(s) + 1}. {s.team.team_name}
          </Box>
          <Box component="span" sx={{flex: "none", color: color.red, fontWeight: 600}}>
            {exclusionAfter(s.excluded!)}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
