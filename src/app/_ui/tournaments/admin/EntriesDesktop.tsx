"use client";

import {teamTag} from "@/app/_lib/ui/teamTag";
import {registeredTeamsLabel} from "@/app/_lib/tournaments";
import TeamChipBadge from "@/app/_ui/teams/TeamChipBadge";
import useCan from "@/app/_hooks/useCan";
import {addTournamentTeamAPI, admitTournamentTeamAPI, candidateTeamsAPI, removeTournamentTeamAPI} from "@/app/_fetchers/tournament";
import {AdminTournament, CandidateTeam, EntryPlayer} from "@/app/_interfaces/tournament";
import {
  arrivalPlaceholder,
  arrivalRequest,
  arrivalsOn,
  beforeStart,
  canAdd,
  entryArrival,
  inPrijaveFilter,
  matchesRow,
  prijavaLabel,
  PrijaveFilter,
  prijaveCounts,
  PrijaveRow,
  prijaveRows,
} from "@/app/_lib/ui/tournamentPrijave";
import {Added, addedLabel, CandidateHit, markAdded} from "@/app/_lib/ui/tournamentAdd";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, tint} from "@/app/_styles/tokens";
import ArrivalAction from "@/app/_ui/arrival/ArrivalAction";
import ArrivalStatus from "@/app/_ui/arrival/ArrivalStatus";
import ArrivalTile from "@/app/_ui/arrival/ArrivalTile";
import {buttonBase, Card, ellipsis, EmptyState, ErrorNote, IconCircleButton, InfoNote, NARROW_DESKTOP, OutlineButton, SearchInput, Segmented, Spinner} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import GroupAddRoundedIcon from "@mui/icons-material/GroupAddRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import WarningRoundedIcon from "@mui/icons-material/WarningRounded";
import {Box} from "@mui/material";
import React, {useEffect, useState} from "react";
import {FillBar} from "../TournamentParts";
import {AtStartCard, clockOf, dayOn, useMinutesLeft, useTeamDay} from "./DayAdmin";
import {RepechageSwitch, repechageColumn, StageLine, stageTeamsOf, unpaidIdsOf} from "./StageParts";
import {repechageNote, repechageSummary} from "@/app/_lib/ui/tournamentStageUi";
import type {TournamentStageTeam} from "@/app/_interfaces/tournament";

// Upravljanje turnirom · Prijave on the computer (Claude Design "Ekipe večeri" K3, DECISIONS 148): one table of the
// teams in, the waiting list and Obrisane prijave, as Novo kolo's table in a league (DECISIONS 146). Ekipa · Igrači ·
// Prijava · Dolazak · Akcija, and far right the bin (Obriši prijavu, asked first: the team goes to Obrisane prijave
// without a notice and the first team waiting comes in), + on the waiting list (Uvrsti: in now, the limit growing by
// one) and Vrati prijavu on a removed team (Dodaj ekipu again). Dolazak and its one button (Potvrdi dolazak → Otišli
// → Vrati ekipu) from the tournament's day on; Kolo 1 is played by the teams in that are here, and once it is out
// Otišli takes a team out of the rest of the tournament. Filters Sve / Tu / Nisu tu / Lista čekanja / Obrisane prijave
// and a search over the table; Dodaj ekipu stays on the right.

type Props = {t: AdminTournament; onChanged: (t: AdminTournament) => void; initialFilter?: PrijaveFilter};

const GRID = "minmax(0,1fr) minmax(0,1.3fr) 160px 150px 170px 84px";
// with Švicarac + playoff's Repasaž column (FD6) on the right
const GRID_REPASAZ = "minmax(0,1fr) minmax(0,1.2fr) 130px 150px 160px 40px 76px";

export default function EntriesDesktop({t, onChanged, initialFilter = "all"}: Props) {
  // Vrati turnir is the admin's (16.11.2026), so an organizer isn't told to use it
  const mayRestore = useCan("tournament.cancel");
  const day = useTeamDay(t, onChanged);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PrijaveFilter>(initialFilter);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const left = useMinutesLeft(t.day?.closes ?? null);

  const rows = prijaveRows(t);
  const counts = prijaveCounts(rows);
  // Švicarac + playoff (FD6): each team's stage, the Repasaž column and Ispali bez repasaža
  const stage = t.results.stage;
  const stageTeams = stageTeamsOf(stage);
  const unpaid = unpaidIdsOf(stage);
  const repCol = repechageColumn(t);
  const grid = repCol ? GRID_REPASAZ : GRID;
  const published = Math.max(0, ...t.results.kolos.filter((k) => k.published).map((k) => k.number));
  const summary = stage && repCol ? repechageSummary(stage, published) : null;
  const visible = rows.filter((r) => inPrijaveFilter(r, filter, unpaid) && matchesRow(r, query));
  const firstRemoved = visible.findIndex((r) => r.kind === "removed");
  const started = t.started_at != null;
  const done = t.phase === "finished" || t.phase === "cancelled";
  const arrivals = arrivalsOn(t);
  const placeholder = arrivalPlaceholder(t);
  const next = t.waiting_list[0];

  const act = async (teamId: number, call: () => Promise<AdminTournament>) => {
    setBusy(teamId);
    setError(null);
    day.setError(null);
    try {
      onChanged(await call());
      setConfirm(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nije uspjelo.");
    }
    setBusy(null);
  };

  const filters = [
    {key: "all" as PrijaveFilter, label: "Sve", count: counts.all},
    {key: "here" as PrijaveFilter, label: "Tu", count: counts.here},
    {key: "away" as PrijaveFilter, label: "Nisu tu", count: counts.away},
    {key: "waiting" as PrijaveFilter, label: "Lista čekanja", count: counts.waiting},
    {key: "removed" as PrijaveFilter, label: "Obrisane prijave", count: counts.removed},
    ...(repCol ? [{key: "unpaid" as PrijaveFilter, label: "Ispali bez repasaža", count: unpaid.size, alert: unpaid.size > 0}] : []),
  ];

  return (
    <Box sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "16px"}}>
      {/* the day before Kolo 1 (AD1, K3): who is here, who isn't, the waiting list, the start time */}
      {arrivals && !started && t.day && (
        <Box component="section" aria-label="Dolasci" sx={{flex: "none", display: "flex", gap: "12px"}}>
          <ArrivalTile icon={<CheckCircleRoundedIcon />} value={counts.inHere} label="Tu" tone={tint.green[12]} ink={color.green} />
          <ArrivalTile icon={<RadioButtonUncheckedRoundedIcon />} value={counts.notConfirmed} label="Nije potvrdilo" ink={color.muted} />
          <ArrivalTile icon={<HourglassTopRoundedIcon />} value={`${counts.waitingHere} od ${counts.waiting}`} label="Lista čekanja · tu" tone={tint.gold[16]} />
          <ArrivalTile
            icon={<ScheduleRoundedIcon />}
            value={clockOf(t.day.closes)}
            label={t.day.phase === "closed" ? "Potvrda dolaska je zatvorena" : `Potvrda dolaska do ${clockOf(t.day.closes)}${left != null ? ` · još ${left} min` : ""}`}
          />
        </Box>
      )}
      <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0,1fr) 360px", [NARROW_DESKTOP]: {gridTemplateColumns: "minmax(0,1fr) 310px"}, gap: "20px"}}>
        <Card component="section" aria-label="Prijave" sx={{minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: "24px"}}>
          <Box sx={{flex: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", p: "14px", borderBottom: `1px solid ${tint.navy[10]}`}}>
            <Segmented<PrijaveFilter> items={filters} value={filter} onChange={setFilter} label="Prikaz ekipa" variant="soft" asTabs={false} />
            <SearchInput
              soft
              height={46}
              placeholder="Traži ekipe ili igrače"
              aria-label="Traži ekipe ili igrače"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery("")}
              sx={{flex: 1, minWidth: 200}}
            />
            <Box sx={{flex: "none", width: 150, display: "flex", flexDirection: "column", gap: "6px"}}>
              <Box component="span" sx={{fontSize: 14, fontWeight: 700, textAlign: "right", fontVariantNumeric: "tabular-nums"}}>
                {registeredTeamsLabel(t.teams, t.max_teams)}
              </Box>
              <FillBar registered={t.teams} max={t.max_teams} />
            </Box>
          </Box>
          {(error || day.error) && <ErrorNote sx={{m: "12px 14px 0"}}>{error ?? day.error}</ErrorNote>}
          <Box
            aria-hidden
            sx={{flex: "none", height: 40, display: "grid", gridTemplateColumns: grid, gap: "12px", alignItems: "center", px: "20px", background: color.paper2, borderBottom: `1px solid ${tint.navy[10]}`, fontSize: 12, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}
          >
            <span>Ekipa</span>
            <span>Igrači</span>
            <span>Prijava</span>
            <span>Dolazak</span>
            <span>Akcija</span>
            <span />
            {repCol && <Box component="span" sx={{textAlign: "right"}}>Repasaž</Box>}
          </Box>
          {visible.length === 0 ? (
            <EmptyState>{rows.length === 0 ? "Još nema prijavljenih ekipa." : query ? "Nijedna ekipa ne odgovara pretrazi." : "Nema ekipa u ovom prikazu."}</EmptyState>
          ) : (
            <Box component="ul" aria-label="Ekipe turnira" sx={{listStyle: "none", m: 0, p: 0, flex: 1, minHeight: 0, overflowY: "auto"}}>
              {visible.map((row, i) => {
                const id = row.kind === "entry" ? row.e.team_id : row.r.team_id;
                return (
                  <React.Fragment key={`${row.kind}-${id}`}>
                    {i === firstRemoved && filter === "all" && (
                      <Box
                        component="li"
                        aria-hidden
                        sx={{height: 40, display: "flex", alignItems: "center", px: "20px", background: color.paper2, borderBottom: `1px solid ${tint.navy[10]}`, fontSize: 12, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}
                      >
                        Obrisane prijave · {counts.removed}
                      </Box>
                    )}
                    <EntryRow
                      row={row}
                      t={t}
                      grid={grid}
                      stage={stageTeams.get(id)}
                      repasaz={repCol && row.kind === "entry" && !row.waiting}
                      onRepechage={(on) => day.run(`repechage-${id}`, id, {repechage: on})}
                      repechageBusy={day.busy === `repechage-${id}`}
                      arrivals={arrivals && !done}
                      showArrival={arrivals}
                      placeholder={placeholder}
                      confirming={confirm === id}
                      busy={busy === id || day.busy === `arrival-${id}`}
                      comesIn={row.kind === "entry" && !row.waiting && next ? next.team_name : null}
                      onArrival={(here) => row.kind === "entry" && day.run(`arrival-${id}`, id, arrivalRequest(row.e, here))}
                      onAsk={() => {
                        setError(null);
                        setConfirm(confirm === id ? null : id);
                      }}
                      onCancel={() => setConfirm(null)}
                      onRemove={() => act(id, () => removeTournamentTeamAPI(t.id, id))}
                      onAdmit={() => act(id, () => admitTournamentTeamAPI(t.id, id))}
                      onRestore={() => act(id, () => addTournamentTeamAPI(t.id, id))}
                    />
                  </React.Fragment>
                );
              })}
            </Box>
          )}
        </Card>
        <Box sx={{minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px"}}>
          {canAdd(t) && <AddTeamCard t={t} onAdded={onChanged} />}
          {dayOn(t) && <AtStartCard t={t} />}
          {summary && <RepechageSummaryCard s={summary} />}
          {repCol && stage && !stage.playoff_started && published > 0 && <InfoNote icon={<InfoRoundedIcon />}>{repechageNote(stage, published + 1)}</InfoNote>}
          <InfoNote icon={<InfoRoundedIcon />}>
            {t.phase === "cancelled" ? (
              mayRestore ? (
                "Turnir je otkazan: prijave se ne mijenjaju. Vrati turnir pa se prijave ponovo otvaraju."
              ) : (
                "Turnir je otkazan: prijave se ne mijenjaju."
              )
            ) : t.phase === "finished" ? (
              "Turnir je završen: prijave i lista čekanja se više ne mijenjaju. Rezultati se ispravljaju u tabu Kola, a podaci u tabu Podaci."
            ) : started ? (
              <>
                Turnir je krenuo: prijava se više ne briše. <b>Otišli</b> vadi ekipu iz ostalih kola (odigrana ostaju u poretku), a <b>Vrati ekipu</b> je vraća dok turnir traje. Prva
                potvrđena ekipa s liste čekanja ulazi kad se mjesto oslobodi.{t.signups_open_now && " Prijave su otvorene cijeli turnir: dodana ekipa igra od idućeg kola."}
              </>
            ) : (
              <>
                <b>Dolazak</b> pokazuje stanje, a gumb do njega jedini ga mijenja: <b>Potvrdi dolazak</b> → <b>Otišli</b> (→ <b>Vrati ekipu</b> ako je greška). Kolo 1 igraju
                prijavljene ekipe koje su tu. Kanta briše prijavu u Obrisane prijave bez obavijesti, a odande je vraćaš. <b>+</b> uvrštava ekipu s liste čekanja i povećava broj
                ekipa za jedan.
              </>
            )}
          </InfoNote>
        </Box>
      </Box>
    </Box>
  );
}

const iconButton = {...buttonBase, width: 40, height: 40, flex: "none", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 21}} as const;

// the players' usernames on one line, so every row keeps its height (the full names on a hover)
function Players({players, dim}: {players: EntryPlayer[]; dim: boolean}) {
  return (
    <Box component="span" title={players.map((p) => p.name).join(" · ")} sx={{fontSize: 13.5, color: dim ? color.faint : color.ink2, ...ellipsis}}>
      {players.map((p) => p.username ?? p.name).join(" · ") || "—"}
    </Box>
  );
}

// Prijave's side card when a Swiss Kolo of Švicarac + playoff is played and its drops wait for their repasaži (FD6)
function RepechageSummaryCard({s}: {s: {kolo: number; dropped: number; paid: number; unpaid: number}}) {
  const line = (label: string, value: number, red = false) => (
    <Box sx={{display: "flex", justifyContent: "space-between", gap: "12px", py: "10px", borderTop: `1px solid ${color.divider}`, fontSize: 14}}>
      <span>{label}</span>
      <Box component="span" sx={{fontWeight: 800, color: red && value > 0 ? color.red : color.ink}}>
        {value}
      </Box>
    </Box>
  );
  return (
    <Card component="section" aria-label={`Kolo ${s.kolo} je gotovo`} sx={{flex: "none", borderRadius: "24px", p: "20px 22px", display: "flex", flexDirection: "column", gap: "8px"}}>
      <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 21, fontWeight: 800}}>
        Kolo {s.kolo} je gotovo
      </Box>
      <Box component="p" sx={{m: "0 0 4px", fontSize: 14, lineHeight: 1.45, color: color.ink2}}>
        Uključi repasaž ekipama koje plate, pa objavi Kolo {s.kolo + 1}. Ekipa kojoj uključiš repasaž igra već u Kolu {s.kolo + 1}.
      </Box>
      <Box>
        {line(`Ispalo nakon Kola ${s.kolo}`, s.dropped)}
        {line("Uključen repasaž", s.paid)}
        {line("Ispali bez repasaža, ukupno", s.unpaid, true)}
      </Box>
    </Card>
  );
}

function EntryRow({
  row,
  t,
  grid,
  stage,
  repasaz,
  onRepechage,
  repechageBusy,
  arrivals,
  showArrival,
  placeholder,
  confirming,
  busy,
  comesIn,
  onArrival,
  onAsk,
  onCancel,
  onRemove,
  onAdmit,
  onRestore,
}: {
  row: PrijaveRow;
  t: AdminTournament;
  grid: string;
  // Švicarac + playoff: the team's stage (the line under its name) and, repasaz, its Repasaž switch
  stage: TournamentStageTeam | undefined;
  repasaz: boolean;
  onRepechage: (on: boolean) => void;
  repechageBusy: boolean;
  // Akcija works (from the day on, until the tournament is over); showArrival: Dolazak has a state
  arrivals: boolean;
  showArrival: boolean;
  placeholder: {label: string; title?: string};
  confirming: boolean;
  busy: boolean;
  comesIn: string | null;
  onArrival: (here: boolean) => void;
  onAsk: () => void;
  onCancel: () => void;
  onRemove: () => void;
  onAdmit: () => void;
  onRestore: () => void;
}) {
  const removed = row.kind === "removed";
  const name = row.kind === "entry" ? row.e.team_name : row.r.team_name;
  const ban = row.kind === "entry" ? row.e.ban : row.r.ban;
  const prijava = prijavaLabel(row);
  const status = row.kind === "entry" && showArrival ? entryArrival(row.e) : null;
  const small = {...buttonBase, flex: "none", height: 42, px: "16px", borderRadius: "12px", fontSize: 14, fontWeight: 600} as const;
  return (
    <Box
      component="li"
      aria-label={name}
      sx={{
        display: "grid",
        gridTemplateColumns: grid,
        gap: "0 12px",
        alignItems: "center",
        minHeight: 58,
        px: "20px",
        borderBottom: `1px solid ${color.divider}`,
        background: confirming ? tint.red[6] : removed || (row.kind === "entry" && row.waiting) ? color.paper2 : undefined,
      }}
    >
      <Box component="span" sx={{display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, py: "6px"}}>
        <Box component="span" sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", minWidth: 0}}>
          <Box component="span" sx={{fontSize: 15, fontWeight: 700, color: removed ? color.faint : undefined, ...ellipsis}}>
            {name}
          </Box>
          {/* Zabrana beside the name, as on every admin list of teams (DECISIONS 145) */}
          {ban && <TeamChipBadge chip={teamTag({ban})!} />}
        </Box>
        {!removed && <StageLine x={stage} />}
      </Box>
      <Players players={row.kind === "entry" ? row.e.players : row.r.players} dim={removed} />
      <Box component="span" title={prijava.title} sx={{fontSize: 13.5, fontWeight: 700, color: removed ? color.faint : row.waiting ? color.ink2 : color.ink, ...ellipsis}}>
        {prijava.label}
      </Box>
      <Box component="span" sx={{minWidth: 0}}>
        {status ? (
          <ArrivalStatus status={status} />
        ) : (
          <Box component="span" title={removed ? undefined : placeholder.title} sx={{fontSize: 13, fontWeight: 600, color: color.faint, whiteSpace: "nowrap"}}>
            {removed ? "—" : placeholder.label}
          </Box>
        )}
      </Box>
      <Box component="span">
        {status && arrivals && row.kind === "entry" && (
          <ArrivalAction state={status.state} team={name} onSet={onArrival} disabledTitle={busy ? "Spremam…" : undefined} />
        )}
      </Box>
      <Box component="span" sx={{display: "flex", justifyContent: "flex-end"}}>
        {row.kind === "entry" && row.waiting && beforeStart(t) && (
          <Box component="button" type="button" onClick={onAdmit} disabled={busy} aria-label={`Uvrsti ${name} s liste čekanja`} title="Uvrsti s liste čekanja među prijavljene" sx={{...iconButton, color: color.navy, "&:hover": {background: color.paper}}}>
            {busy && !confirming ? <Spinner size={18} /> : <AddRoundedIcon />}
          </Box>
        )}
        {row.kind === "entry" && beforeStart(t) && (
          <Box
            component="button"
            type="button"
            onClick={onAsk}
            aria-label={`Obriši prijavu: ${name}`}
            aria-expanded={confirming}
            title="Obriši prijavu: ekipa ide u Obrisane prijave"
            sx={{...iconButton, color: confirming ? color.red : color.faint, "&:hover": {background: tint.red[10], color: color.red}}}
          >
            <DeleteRoundedIcon />
          </Box>
        )}
        {removed && canAdd(t) && (
          <Box
            component="button"
            type="button"
            onClick={onRestore}
            disabled={busy}
            aria-label={`Vrati prijavu: ${name}`}
            title="Vrati prijavu: ekipa ulazi ako ima mjesta, inače na listu čekanja"
            sx={{...iconButton, color: color.navy, "&:hover": {background: color.paper}}}
          >
            {busy ? <Spinner size={18} /> : <UndoRoundedIcon />}
          </Box>
        )}
      </Box>
      {grid !== GRID && (
        <Box component="span" sx={{display: "flex", justifyContent: "flex-end"}}>
          {repasaz && <RepechageSwitch x={stage} team={name} busy={repechageBusy} onSet={onRepechage} />}
        </Box>
      )}
      {confirming && (
        <Box role="alert" sx={{gridColumn: "1 / -1", mx: "-20px", p: "14px 20px", background: tint.red[8], borderTop: `1px solid ${tint.red[20]}`, display: "flex", alignItems: "center", gap: "14px", "& > svg": {fontSize: 24, color: color.red, flex: "none"}}}>
          <WarningRoundedIcon />
          <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
            <Box component="span" sx={{fontSize: 15, fontWeight: 700}}>
              Obrisati prijavu ekipe {name}?
            </Box>
            <Box component="span" sx={{fontSize: 13, color: color.ink2}}>
              Ekipa ide u Obrisane prijave, odakle je možeš vratiti. Neće dobiti obavijest.{comesIn ? ` Prva ekipa s liste čekanja (${comesIn}) ulazi u turnir.` : ""}
            </Box>
          </Box>
          <Box component="button" type="button" onClick={onCancel} sx={{...small, border: `1.5px solid ${color.borderControl}`, background: color.white, color: color.navy}}>
            Odustani
          </Box>
          <Box
            component="button"
            type="button"
            onClick={onRemove}
            disabled={busy}
            sx={{...small, background: color.red, color: color.white, display: "flex", alignItems: "center", gap: "6px", "& svg": {fontSize: 18}}}
          >
            {busy ? <Spinner size={16} tone="white" /> : <DeleteRoundedIcon />}
            Obriši prijavu
          </Box>
        </Box>
      )}
    </Box>
  );
}

// Dodaj ekipu's search, on the computer's card and the phone's sheet: teams not signed up yet by name or a player's
// name or username (from 2 letters), each with why it can't be added; add() signs one up and keeps it in the hits
// marked with where it went (Dodano, or its place on the waiting list), so the add is confirmed in place (#30)
export function useCandidateSearch(t: AdminTournament, onAdded: (t: AdminTournament) => void) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CandidateHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      candidateTeamsAPI(t.id, q)
        .then((found) => {
          if (!cancelled) setHits(found);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, t.id]);

  const add = async (team: CandidateTeam) => {
    setAdding(team.team_id);
    setError(null);
    try {
      const after = await addTournamentTeamAPI(t.id, team.team_id);
      onAdded(after);
      setHits((h) => markAdded(h, team.team_id, after));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ekipa nije dodana.");
    }
    setAdding(null);
  };
  return {query, setQuery, hits, loading, adding, error, add};
}

// where a team just added went, in place of its Dodaj: green Dodano, or gold Na čekanju · N. on a full tournament
export function AddedMark({added}: {added: Added}) {
  const waiting = added.position != null;
  return (
    <Box
      component="span"
      role="status"
      sx={{flex: "none", display: "inline-flex", alignItems: "center", gap: "4px", height: 32, px: "10px", borderRadius: "10px", background: waiting ? tint.gold[16] : tint.green[12], color: waiting ? color.ink : color.green, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", "& svg": {fontSize: 17}}}
    >
      {waiting ? <HourglassTopRoundedIcon aria-hidden /> : <CheckRoundedIcon aria-hidden />}
      {addedLabel(added)}
    </Box>
  );
}

// Dodaj ekipu on the computer; Nova ekipa goes to the league's Nova ekipa
function AddTeamCard({t, onAdded}: {t: AdminTournament; onAdded: (t: AdminTournament) => void}) {
  const router = useTransitionRouter();
  const {query, setQuery, hits, loading, adding, error, add} = useCandidateSearch(t, onAdded);

  const full = t.max_teams != null && t.teams >= t.max_teams;
  return (
    <Card component="section" aria-labelledby="add-entry" sx={{flex: "none", p: "20px", display: "flex", flexDirection: "column", gap: "12px", borderRadius: "24px"}}>
      <Box component="h2" id="add-entry" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800}}>
        Dodaj ekipu
      </Box>
      <SearchInput soft height={50} placeholder="Traži postojeće ekipe" aria-label="Traži postojeće ekipe" value={query} onChange={(e) => setQuery(e.target.value)} />
      {full && (
        <Box sx={{fontSize: 13, lineHeight: 1.45, color: color.ink2}}>Turnir je pun: dodana ekipa ide na listu čekanja.</Box>
      )}
      {hits != null && (
        <Box aria-live="polite" sx={{display: "flex", flexDirection: "column", border: `1px solid ${tint.navy[10]}`, borderRadius: "16px", overflow: "hidden"}}>
          {loading && hits.length === 0 ? (
            <Box sx={{p: "16px 14px", display: "flex", gap: "10px", alignItems: "center", fontSize: 14, color: color.muted}}>
              <Spinner size={18} /> Tražim…
            </Box>
          ) : hits.length === 0 ? (
            <Box sx={{p: "18px 14px", fontSize: 14, color: color.muted}}>Nema takvih ekipa izvan turnira.</Box>
          ) : (
            hits.map((h) => (
              <Box key={h.team_id} sx={{minHeight: 58, display: "flex", alignItems: "center", gap: "10px", pl: "14px", pr: "8px", py: "6px", borderBottom: `1px solid ${color.divider}`}}>
                <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column"}}>
                  <Box component="span" sx={{fontSize: 15, fontWeight: 600, ...ellipsis}}>
                    {h.team_name}
                  </Box>
                  <Box component="span" sx={{fontSize: 13, color: h.reason ? color.red : color.muted, ...ellipsis}}>
                    {h.reason ?? (h.players.map((p) => p.username ?? p.name).join(" · ") || "—")}
                  </Box>
                </Box>
                {h.added ? (
                  <AddedMark added={h.added} />
                ) : (
                  <IconCircleButton
                    label={`Dodaj ${h.team_name} na turnir`}
                    size={44}
                    disabled={adding != null || h.reason != null}
                    onClick={() => add(h)}
                    sx={{borderRadius: "12px", background: h.reason ? color.lineFill : color.navy, color: h.reason ? color.faint : color.white, boxShadow: "none", "& svg": {fontSize: 24}}}
                  >
                    {adding === h.team_id ? <Spinner size={20} tone="white" /> : <AddRoundedIcon />}
                  </IconCircleButton>
                )}
              </Box>
            ))
          )}
        </Box>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <OutlineButton onClick={() => router.push("/teams?new=1")} height={50} tone={color.navy} sx={{borderWidth: "1.5px", borderColor: tint.navy[25], fontSize: 15}}>
        <GroupAddRoundedIcon sx={{fontSize: 22}} />
        Nova ekipa
      </OutlineButton>
    </Card>
  );
}
