"use client";

import {Slot} from "@/app/_lib/locations";
import {getLeagueArrivalsAPI, setLeagueArrivalsAPI, setNightListAPI} from "@/app/_fetchers/league/arrival";
import {createMultipleRoundsAPI, DraftWaitingError, RepeatMatchupsError} from "@/app/_fetchers/round/createMultipleRounds";
import {getCreateRoundDraftAPI, saveCreateRoundDraftAPI} from "@/app/_fetchers/round/createRoundDraft";
import useLeagueTeams, {LeagueTeam} from "@/app/_hooks/useLeagueTeams";
import {updateCachedLeague} from "@/app/_hooks/useLeagues";
import {LeagueArrivals, LeagueArrivalView} from "@/app/_interfaces/leagueArrival";
import {leagueClock, leagueNightString} from "@/app/_lib/dates";
import {novoKoloClosed} from "@/app/_lib/leagueArrival";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {CreateRoundDraft, MAX_ROUNDS, MAX_WINDOW} from "@/app/_lib/createRoundDraft";
import {onBeforeLogout} from "@/app/_utils/beforeLogout";
import {FIRST_SMOKING_TABLES, smokingSummary} from "@/app/_lib/ui/smoking";
import {ArrivalStatusView, teamTag} from "@/app/_lib/ui/teamTag";
import {arrivalCounts, ArrivalFilter, inArrivalFilter, listedFirst, matchesTeam, nightArrival, offListArrival, onList, playsTonight, tonightList} from "@/app/_lib/ui/nightTeams";
import {withShortTeam} from "@/app/_lib/ui/shortTeam";
import TeamChipBadge from "@/app/_ui/teams/TeamChipBadge";
import ArrivalAction from "@/app/_ui/arrival/ArrivalAction";
import ArrivalStatus from "@/app/_ui/arrival/ArrivalStatus";
import ArrivalTile from "@/app/_ui/arrival/ArrivalTile";
import NightListCell from "@/app/_ui/arrival/NightListCell";
import {newRoundsLabel, publishedLabel, PublishedTonight, tonightRoundsDefault, waitingLabel} from "@/app/_lib/ui/adminTonight";
import {count, NOUN, plural} from "@/app/_lib/ui/text";
import {tablesFor} from "@/app/_lib/ui/tables";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {buttonBase, Card, EmptyState, ErrorNote, LoadingRows, OutlineButton, PrimaryButton, SearchInput, SectionLabel, Segmented, SolidButton, Stepper, SwitchRow, TeamLabel} from "@/app/_ui/sp";
import useConferences from "@/app/_hooks/useConferences";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import LockClockRoundedIcon from "@mui/icons-material/LockClockRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import PlaylistAddCheckRoundedIcon from "@mui/icons-material/PlaylistAddCheckRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import WarningRoundedIcon from "@mui/icons-material/WarningRounded";
import {Box, Dialog, Tooltip} from "@mui/material";
import React, {useEffect, useId, useMemo, useRef, useState} from "react";
import LeagueNotes from "./LeagueNotes";
import {SmokingPlanOverlay, SmokingTablesCard} from "./SmokingTables";

const SAVE_DELAY_MS = 500;
// how often Novo kolo asks for tonight's arrivals, so a team's Tu smo (or another admin's button) shows by itself
const ARRIVALS_POLL_MS = 15_000;

export type {ArrivalFilter};

// A team's arrival after the admin's switch, before the server answers
function switchedArrival(a: LeagueArrivalView | undefined, here: boolean, now: string): LeagueArrivalView | undefined {
  if (here) return a?.here ? a : {here: true, arrived_at: now, by: null, by_admin: true, left_at: null, left_by_admin: false};
  return a?.here ? {...a, here: false, left_at: now, left_by_admin: true} : a;
}

// the league's teams, loaded once by Upravljanje ligom for its Ekipe and Novo kolo views, so a team added on Ekipe is here
// at once
export type CreateRoundTeams = Pick<ReturnType<typeof useLeagueTeams>, "teams" | "error" | "loading" | "reload">;

// Tonight's rounds still waiting in Skica (not published yet; approved: of them approved): no new rounds until they
// are published or discarded. onOpen opens Skica.
export type WaitingDraft = {waiting: number; approved: number; onOpen: () => void};

// a save of Novo kolo still on its way, per league: Novo kolo opened again waits for it, so it doesn't show what was
// there before it
const savesOnTheWay = new Map<string, Promise<void>>();

// Novo kolo for one place of tonight's two-place night (LOCATIONS_PLAN.md): its name and the teams Podjela put there
export type CreatePlace = {slot: Slot; name: string; teams: ReadonlySet<number>};

// Novo kolo for one league: the options, the smoking tables, the teams present tonight and the create action, laid
// out by Upravljanje ligom's "Novo kolo" view (the desktop takes its ready parts, the phone's Novo kolo the values). defaultSmokingTables: the ones of the league's last round
// creation (the switch starts on with them). The rounds are created as drafts; onCreated gets their night, and
// Upravljanje ligom opens Skica, where the admin approves and publishes them.
// What the admin sets up here is saved for them on the server for tonight (a reload, a trip to make a new team or
// another computer keeps it); until they change something it is the league's defaults.
// waiting: tonight's rounds still in Skica, while the create action waits for them; onDraftWaiting: the server said
// so when the page didn't know yet (the page reloads its rounds and shows `waiting`). published: tonight's rounds already
// published (at the place), so the new ones are extra rounds of the same night (Kolo 4 after Kolo 1–3). place: one place of tonight's
// two-place night (Claude Design 06 A): its teams only, its arrivals, its own saved choice and smoking tables, and the
// rounds go to its Skica.
export function useCreateRound(
  leagueId: number,
  teamsData: CreateRoundTeams,
  onCreated: (date: string) => void,
  defaultRounds?: number,
  defaultSmokingTables?: number[],
  {
    waiting = null,
    onDraftWaiting,
    published = null,
    place = null,
    onOpenDates,
  }: {
    waiting?: WaitingDraft | null;
    onDraftWaiting?: () => void;
    published?: PublishedTonight | null;
    place?: CreatePlace | null;
    // Otvori Datume in the dialog Kreiraj kolo opens before the Okupljanje (the desktop's Upravljanje ligom switches to its
    // Datumi; without it a link to ?view=dates)
    onOpenDates?: () => void;
  } = {}
) {
  const slot = place?.slot ?? null;
  // the admin's saves for this league (and place) go one after another
  const saveKey = `${leagueId}|${slot ?? 0}`;
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // the pairs that would meet twice today, while the admin decides whether to create the rounds anyway
  const [repeats, setRepeats] = useState<[string, string][] | null>(null);
  // pair every conference on its own, so teams only meet teams of their conference; off until the admin turns it on
  const [withinConferences, setWithinConferences] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  // the dialog Kreiraj kolo opens before the night's Okupljanje (DECISIONS 154)
  const [waitOpen, setWaitOpen] = useState(false);
  // null: nothing changed tonight
  const [draft, setDraft] = useState<CreateRoundDraft | null>(null);
  const [draftStatus, setDraftStatus] = useState<"loading" | "loadError" | "ready">("loading");
  const [draftNonce, setDraftNonce] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const unsaved = useRef<CreateRoundDraft | null>(null);

  const {teams: leagueTeams, error: teamsError, loading, reload} = teamsData;
  // at one place of a two-place night: only the teams Podjela put there
  const placeTeams = place?.teams;
  const teams = useMemo(() => (placeTeams && leagueTeams ? leagueTeams.filter((t) => placeTeams.has(t.id)) : leagueTeams), [leagueTeams, placeTeams]);
  const inactive = useMemo(() => new Set((teams ?? []).filter((t) => !t.active).map((t) => t.id)), [teams]);
  // the teams' conference dots in the list
  const conferences = useConferences(leagueId);
  const hasConferences = conferences.conferences.length > 0;
  // "Samo unutar konferencija" starts off for every league
  useEffect(() => {
    setWithinConferences(false);
  }, [leagueId]);

  // Who is here tonight (DECISIONS #73, 146): a Kolo is made of the teams that are here, in every league. On a night with
  // a start time a team's Tu smo marks it here by itself; the admin's Potvrdi dolazak, Otišli and Vrati ekipu do it for
  // every admin and the team's phones.
  const [filter, setFilter] = useState<ArrivalFilter>("all");
  const [arrivals, setArrivals] = useState<LeagueArrivals | null>(null);
  const [arrivalsStatus, setArrivalsStatus] = useState<"loading" | "loadError" | "ready">("loading");
  const [arrivalsNonce, setArrivalsNonce] = useState(0);
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  // every switch counts it up, so an answer that left before the switch doesn't put the old state back
  const arrivalsVersion = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const load = (first: boolean) => {
      if (!first && document.visibilityState !== "visible") return;
      const version = arrivalsVersion.current;
      getLeagueArrivalsAPI(leagueId, slot)
        .then((a) => {
          if (cancelled || version !== arrivalsVersion.current) return;
          setArrivals(a);
          setArrivalsStatus("ready");
        })
        .catch(() => {
          if (!cancelled && first) setArrivalsStatus("loadError");
        });
    };
    setArrivalsStatus("loading");
    load(true);
    const id = window.setInterval(() => load(false), ARRIVALS_POLL_MS);
    const onVisible = () => load(false);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [leagueId, slot, arrivalsNonce]);

  const switchArrivals = (ids: number[], here: boolean) => {
    if (!arrivals || ids.length === 0) return;
    const version = ++arrivalsVersion.current;
    const previous = arrivals;
    const now = new Date().toISOString();
    const next = {...arrivals.teams};
    for (const id of ids) {
      const a = switchedArrival(next[id], here, now);
      if (a) next[id] = a;
    }
    setArrivals({...arrivals, teams: next});
    setArrivalError(null);
    setLeagueArrivalsAPI(leagueId, ids, here, slot)
      .then((a) => version === arrivalsVersion.current && setArrivals(a))
      .catch((e) => {
        if (version !== arrivalsVersion.current) return;
        setArrivals(previous);
        setArrivalError(e instanceof Error ? e.message : "Nije spremljeno.");
      });
  };

  // Dodaj and Makni on tonight's list (a night for selected teams, DECISIONS 147): at once, back if the server refuses
  const switchList = (id: number, on: boolean) => {
    if (!arrivals?.list) return;
    const version = ++arrivalsVersion.current;
    const previous = arrivals;
    const ids = arrivals.list.team_ids.filter((t) => t !== id);
    setArrivals({...arrivals, list: {...arrivals.list, team_ids: on ? [...ids, id] : ids}});
    setArrivalError(null);
    setNightListAPI(leagueId, [id], on)
      .then((a) => version === arrivalsVersion.current && setArrivals(a))
      .catch((e) => {
        if (version !== arrivalsVersion.current) return;
        setArrivals(previous);
        setArrivalError(e instanceof Error ? e.message : "Popis večeri nije spremljen.");
      });
  };

  useEffect(() => {
    let cancelled = false;
    setDraftStatus("loading");
    (savesOnTheWay.get(saveKey) ?? Promise.resolve())
      .catch(() => {})
      .then(() => getCreateRoundDraftAPI(leagueId, slot))
      .then((saved) => {
        if (cancelled) return;
        setDraft(saved);
        setDraftStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setDraftStatus("loadError");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveKey, draftNonce]);

  const save = (value: CreateRoundDraft, keepalive = false) => {
    unsaved.current = null;
    // one after another, so an older choice never lands over a newer one; a save while the page closes can't wait
    const previous = savesOnTheWay.get(saveKey) ?? Promise.resolve();
    const sending = keepalive ? saveCreateRoundDraftAPI(leagueId, value, true, slot) : previous.catch(() => {}).then(() => saveCreateRoundDraftAPI(leagueId, value, false, slot));
    savesOnTheWay.set(saveKey, sending);
    sending
      // a newer change may be waiting; its own save says how it went
      .then(
        () => unsaved.current == null && setSaveError(false),
        () => unsaved.current == null && setSaveError(true)
      )
      .finally(() => {
        if (savesOnTheWay.get(saveKey) === sending) savesOnTheWay.delete(saveKey);
      });
  };

  // leaving Novo kolo (another view, another page, or closing it) sends a change that is still waiting; logging out
  // waits for it, since it can't be saved once the session is gone
  useEffect(() => {
    const flush = () => {
      window.clearTimeout(timer.current);
      if (unsaved.current) save(unsaved.current, true);
    };
    const offLogout = onBeforeLogout(async () => {
      window.clearTimeout(timer.current);
      if (unsaved.current) save(unsaved.current);
      await savesOnTheWay.get(saveKey);
    });
    window.addEventListener("pagehide", flush);
    return () => {
      offLogout();
      window.removeEventListener("pagehide", flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveKey]);

  // Rounds starts at the league's rounds per night, and the smoking tables as the league's last round creation left them
  const remembered = defaultSmokingTables ?? [];
  const rounds = draft?.rounds ?? (defaultRounds ? Math.min(MAX_ROUNDS, defaultRounds) : 4);
  const windowSize = draft?.window_size ?? 8;
  const smokingOn = draft?.smoking_on ?? remembered.length > 0;
  const smokingPicked = draft?.smoking_tables ?? (remembered.length ? remembered : FIRST_SMOKING_TABLES);

  const change = (patch: Partial<CreateRoundDraft>) => {
    const next: CreateRoundDraft = {
      rounds,
      window_size: windowSize,
      smoking_on: smokingOn,
      smoking_tables: smokingPicked,
      ...patch,
    };
    setDraft(next);
    unsaved.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(next), SAVE_DELAY_MS);
  };
  const retrySave = () => {
    window.clearTimeout(timer.current);
    if (draft) save(draft);
  };

  // tonight's list on a night for selected teams (null: every team plays tonight)
  const list = useMemo(() => tonightList(arrivals), [arrivals]);
  // Dolazak and Kreiraj kolo open with the night's Okupljanje (DECISIONS 153, 154): until then Novo kolo shows the night
  // it waits for (on a day the league doesn't play, its next night in Datumi, with that night's list), whose list and
  // settings change as usual
  const lock: NovoKoloLockView | null = arrivals?.opens
    ? {night: arrivals.night, opens: new Date(arrivals.opens), tonight: arrivals.night === leagueNightString(), timed: arrivals.window != null}
    : null;
  const closed = lock ? novoKoloClosed(lock.night, lock.opens, lock.tonight, lock.timed) : null;
  // A team plays when it is here, also an inactive one; a team off
  // tonight's list neither (nightTeams)
  const isOn = (t: LeagueTeam) => playsTonight(t, arrivals?.teams[t.id], list);
  const inList = (t: LeagueTeam) => onList(list, t.id);
  const statusOf = (t: LeagueTeam): ArrivalStatusView => nightArrival(t, arrivals?.teams[t.id]);
  // the phone's sheet: a team off the list shows its Dolazak only when it came or left
  const offListStatusOf = (t: LeagueTeam) => offListArrival(t, arrivals?.teams[t.id]);
  // the team's name or one of its players
  const found = useMemo(() => (teams ?? []).filter((t) => matchesTeam(t, query)), [teams, query]);
  // the list's teams first, those off it after them
  const visible = listedFirst(
    found.filter((t) => inArrivalFilter(t, arrivals?.teams, filter, list)),
    list
  );
  const all = teams ?? [];
  const counts = arrivalCounts(all, arrivals?.teams, list);
  const selected = all.filter(isOn);
  const playing = selected.length;
  // a table per two teams: Pušački stolovi are picked among them, and picks above tonight's number wait for a bigger night
  const tableCount = Math.floor(playing / 2);
  // the tables Kreiraj promises: those and the bye's, a table like any other (DECISIONS 106)
  const tables = tablesFor(playing);
  const smokingTables = smokingPicked.filter((t) => t <= tableCount).sort((a, b) => a - b);
  const smokers = selected.reduce((sum, t) => sum + t.smokers, 0);
  const smokingTeams = selected.filter((t) => t.smokers > 0).length;

  // Potvrdi dolazak and Vrati ekipu (here), Otišli (not here); not one off tonight's list
  const setHere = (t: LeagueTeam, toHere: boolean) => {
    if (lock || (toHere && (!inList(t)))) return;
    switchArrivals([t.id], toHere);
  };
  // Dodaj (on) and Makni on the night's list, also before the Okupljanje
  const setOnList = (t: LeagueTeam, on: boolean) => switchList(t.id, on);
  // when the phones can say Tu smo themselves, and the place's teams on a two-place night
  const placeNote = place ? ` Popis su samo ekipe raspoređene na lokaciju ${place.name}.` : "";
  const opens = arrivals?.window ? leagueClock(new Date(arrivals.window.opens)) : null;
  // the phone's line over its list of teams, and what the desktop's note adds to its own
  const arrivalNote = opens
    ? `Tu smo od ${opens}: ekipa sama potvrdi dolazak. Ekipi bez mobitela stisni Potvrdi dolazak.${placeNote}${list ? " Ekipa izvan popisa večeri ne igra dok je ne dodaš." : ""}`
    : `Kolo igraju ekipe koje su tu${list ? " i na popisu večeri" : ""}: stisni Potvrdi dolazak kad ekipa dođe.${placeNote}`;
  const windowNote = `${opens ? `Ekipe same potvrđuju Tu smo od ${opens}.` : "Liga nema vrijeme početka pa dolazak potvrđuješ ti."}${placeNote}`;
  const startTile = arrivals?.window ? {value: leagueClock(new Date(arrivals.window.start)), label: `Početak · Tu smo od ${opens}`} : {value: "—", label: "Početak nije zadan"};
  // the league's teams, or on a night for selected teams how many of them are on its list
  const teamsTile = list
    ? {value: `${counts.listed} od ${counts.all}`, label: "Na popisu večeri"}
    : {value: String(counts.all), label: place ? `Ekipa · ${place.name}` : plural(counts.all, "Ekipa u ligi", "Ekipe u ligi", "Ekipa u ligi")};

  const create = async ({window = windowSize, allowRepeats = false}: {window?: number; allowRepeats?: boolean} = {}) => {
    // before the Okupljanje a dialog says when (DECISIONS 154)
    if (lock) return setWaitOpen(true);
    if (leagueId == null || playing < 2 || creating || waiting) return;
    setCreating(true);
    setCreateError(null);
    setRepeats(null);
    try {
      const tables = smokingOn ? smokingTables : [];
      const {date} = await createMultipleRoundsAPI(leagueId, selected.map((t) => t.id), rounds, window, allowRepeats, tables, hasConferences && withinConferences, slot);
      // the next Create Round in this session starts with them too (a place keeps its own in its saved choice)
      if (!place) updateCachedLeague(leagueId, {smokingTables: tables});
      setCreating(false);
      onCreated(date);
    } catch (e) {
      if (e instanceof RepeatMatchupsError) setRepeats(e.repeats);
      else if (e instanceof DraftWaitingError && onDraftWaiting) onDraftWaiting();
      else setCreateError(e instanceof Error ? e.message : "Kolo nije moguće napraviti.");
      setCreating(false);
    }
  };
  // a bigger window gives every team more possible opponents; once one window holds every team it can't grow further
  const expandedWindow = Math.min(MAX_WINDOW, windowSize + 2);
  const canExpand = windowSize < playing && windowSize < MAX_WINDOW;
  const expandWindow = () => {
    change({window_size: expandedWindow});
    create({window: expandedWindow});
  };
  const waitDialog = closed && waitOpen && <NovoKoloWaitDialog closed={closed} leagueId={leagueId} onOpenDates={onOpenDates} onClose={() => setWaitOpen(false)} />;
  const repeatsDialog = repeats && (
    <RepeatsDialog
      repeats={repeats}
      windowSize={windowSize}
      expandedWindow={canExpand ? expandedWindow : null}
      onContinue={() => create({allowRepeats: true})}
      onExpand={expandWindow}
      onClose={() => setRepeats(null)}
    />
  );

  const steppers = (
    <Box sx={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "10px"}}>
      <Stepper
        label={published ? "Još kola" : "Kola"}
        value={rounds}
        onInc={() => change({rounds: Math.min(MAX_ROUNDS, rounds + 1)})}
        onDec={() => change({rounds: Math.max(1, rounds - 1)})}
        canInc={rounds < MAX_ROUNDS}
        canDec={rounds > 1}
      />
      {/* the pairing needs an even window */}
      <Stepper
        label="Prozor"
        value={windowSize}
        onInc={() => change({window_size: Math.min(MAX_WINDOW, windowSize + 2)})}
        onDec={() => change({window_size: Math.max(2, windowSize - 2)})}
        canInc={windowSize < MAX_WINDOW}
        canDec={windowSize > 2}
      />
      {hasConferences && (
        <SwitchRow
          checked={withinConferences}
          onChange={setWithinConferences}
          sx={{gridColumn: "1 / -1", minHeight: 60, p: "10px 10px 10px 14px", borderRadius: "20px", background: color.white, boxShadow: shadow.card}}
        >
          <Box component="span" sx={{display: "flex", flexDirection: "column", gap: "2px", minWidth: 0}}>
            <Box component="span" sx={{fontSize: 15, fontWeight: 700}}>
              Samo unutar konferencija
            </Box>
            <Box component="span" sx={{fontSize: 12, fontWeight: 500, color: color.muted}}>
              Ekipe igraju samo s ekipama svoje konferencije
            </Box>
          </Box>
        </SwitchRow>
      )}
    </Box>
  );

  const toggleSmokingTable = (n: number) => change({smoking_tables: smokingPicked.includes(n) ? smokingPicked.filter((t) => t !== n) : [...smokingPicked, n]});
  const toggleSmoking = () => {
    change({smoking_on: !smokingOn});
    setPlanOpen(false);
  };
  const smokingText = smokingSummary(smokingOn, smokingTables, smokers, smokingTeams);
  const smokingCard = (
    <SmokingTablesCard
      on={smokingOn}
      onToggle={toggleSmoking}
      tables={smokingTables}
      tableCount={tableCount}
      onToggleTable={toggleSmokingTable}
      summary={smokingText}
      onOpenPlan={() => setPlanOpen(true)}
    />
  );

  const showPlan = smokingOn && planOpen;
  const createButton = waiting ? (
    <DraftWaitingNote waiting={waiting} flat={showPlan} />
  ) : (
    // its shadow would show below the plan, which covers only the view
    // before the Okupljanje it opens the dialog that says when (DECISIONS 154)
    <PrimaryButton onClick={() => create()} disabled={!lock && playing < 2} loading={creating} sx={showPlan ? {boxShadow: "none"} : undefined}>
      {creating ? "Kreiram kolo…" : `Kreiraj ${published ? newRoundsLabel(published.next, rounds) : "kolo"}${place ? ` · ${place.name}` : ""} · ${count(playing, NOUN.ekipa)}`}
    </PrimaryButton>
  );

  // nothing can be changed before the teams and the admin's saved choice are here: the first change takes who sits out
  const blocked = teamsError ? (
    <ErrorNote onRetry={reload} sx={{m: "12px"}}>
      {teamsError}
    </ErrorNote>
  ) : draftStatus === "loadError" ? (
    <ErrorNote onRetry={() => setDraftNonce((n) => n + 1)} sx={{m: "12px"}}>
      Odabir za novo kolo se nije učitao.
    </ErrorNote>
  ) : arrivalsStatus === "loadError" ? (
    <ErrorNote onRetry={() => setArrivalsNonce((n) => n + 1)} sx={{m: "12px"}}>
      Dolasci ekipa se nisu učitali.
    </ErrorNote>
  ) : loading || draftStatus === "loading" || arrivalsStatus === "loading" ? (
    <LoadingRows rows={8} height={56} />
  ) : null;

  const teamState = visible.length === 0 ? (
    <EmptyState>
      {teams?.length
        ? found.length
          ? "Nijedna ekipa nije u ovom prikazu."
          : "Nijedna ekipa ne odgovara pretrazi."
        : place
          ? `Na lokaciji ${place.name} još nema ekipa. Rasporedi ih na kartici Podjela.`
          : "Ova liga još nema ekipa."}
    </EmptyState>
  ) : null;

  return {
    // the values, for a layout of its own (the phone)
    rounds,
    setRounds: (n: number) => change({rounds: Math.min(MAX_ROUNDS, Math.max(1, n))}),
    windowSize,
    setWindow: (n: number) => change({window_size: Math.min(MAX_WINDOW, Math.max(2, n))}),
    // "Samo unutar konferencija", for the phone's own switch (Treseta)
    hasConferences,
    withinConferences,
    setWithinConferences,
    smokingOn,
    toggleSmoking,
    smokingTables,
    tableCount,
    tables,
    toggleSmokingTable,
    smokingText,
    playing,
    creating,
    // tonight's rounds still in Skica: no creating until they are published or discarded
    waiting,
    published,
    create: () => create(),
    ready: !blocked,
    teams,
    visible,
    inactive,
    isOn,
    // tonight's list on a night for selected teams (null: none), whether a team is on it, and Dodaj / Makni
    list,
    inList,
    setOnList,
    // Dolazak and Akcija (the desktop's table), its filters and counts, and the start time's and the teams' tiles
    statusOf,
    offListStatusOf,
    setHere,
    teamsTile,
    filter,
    setFilter,
    counts,
    startTile,
    // why one sits out and the line over the list (the phone), the line in the desktop's note
    windowNote,
    arrivalNote,
    query,
    setQuery,
    createError,
    saveError: saveError ? <ErrorNote onRetry={retrySave}>Odabir nije spremljen.</ErrorNote> : arrivalError ? <ErrorNote>{arrivalError}</ErrorNote> : null,
    blocked,
    steppers,
    smokingCard,
    planOpen: showPlan,
    closePlan: () => setPlanOpen(false),
    createButton,
    repeatsDialog,
    teamState,
    conferenceOf: conferences.of,
    // the place of tonight's two-place night (null: one place)
    place,
    // Novo kolo before the night's Okupljanje (null: open): its note, the title of a disabled Potvrdi dolazak and the
    // dialog Kreiraj kolo opens; and the night it is for (null: not loaded yet)
    lock,
    waitNote: closed && <NovoKoloWaitNote closed={closed} />,
    arrivalWait: closed?.wait,
    waitDialog,
    night: arrivals?.night ?? null,
  };
}

// Novo kolo's table (Claude Design "Ekipe večeri" K1): the team with its tag, Dolazak and the one button that changes it;
// on a night for selected teams (K2) Popis večeri between them
const ROW_GRID = "minmax(0,1fr) 170px 170px";
const LIST_ROW_GRID = "minmax(0,1fr) 210px 150px 170px";

// Upravljanje ligom (desktop) · Novo kolo (Claude Design "Ekipe večeri" K1, DECISIONS 146): tonight's counts on top;
// options, the smoking tables, the league's notes and the create action on the left; every team with its arrival and
// the button that walks it on (Potvrdi dolazak → Otišli → Vrati ekipu) on the right. The Kolo is made of the teams that
// are here. The smoking plan opens over both.
export function CreateRoundView({
  leagueId,
  teams,
  onCreated,
  defaultRounds,
  defaultSmokingTables,
  waiting,
  onDraftWaiting,
  published = null,
  place = null,
  onOpenDates,
}: {
  leagueId: number;
  teams: CreateRoundTeams;
  // Upravljanje ligom's Datumi (Otvori Datume in the dialog Kreiraj kolo opens before the night's Okupljanje)
  onOpenDates?: () => void;
  // one place of tonight's two-place night
  place?: CreatePlace | null;
  // the rounds are drafts on this night (YYYY-MM-DD)
  onCreated: (date: string) => void;
  defaultRounds?: number;
  defaultSmokingTables?: number[];
  // tonight's rounds still in Skica: the create action waits for them
  waiting: WaitingDraft | null;
  onDraftWaiting: () => void;
  // tonight's rounds already published: the new ones go on after them
  published?: PublishedTonight | null;
}) {
  const cr = useCreateRound(leagueId, teams, onCreated, tonightRoundsDefault(defaultRounds, published), defaultSmokingTables, {waiting, onDraftWaiting, published, place, onOpenDates});
  if (cr.blocked) {
    return (
      <Card component="section" aria-label="Novo kolo" sx={{flex: 1, minHeight: 0, overflow: "hidden", borderRadius: "24px"}}>
        {cr.blocked}
      </Card>
    );
  }
  // under the plan the view can't be reached by Tab, a click or a screen reader (React 18 has no inert prop, hence the
  // spread)
  const hidden = cr.planOpen ? ({inert: ""} as object) : {};
  const filters = [
    {key: "all" as ArrivalFilter, label: "Sve", count: cr.counts.all},
    {key: "here" as ArrivalFilter, label: "Tu", count: cr.counts.here},
    {key: "away" as ArrivalFilter, label: "Nisu tu", count: cr.counts.away},
    {key: "inactive" as ArrivalFilter, label: "Neaktivne", count: cr.counts.inactive},
    ...(cr.list ? [{key: "offList" as ArrivalFilter, label: "Izvan popisa", count: cr.counts.offList}] : []),
  ];
  const grid = cr.list ? LIST_ROW_GRID : ROW_GRID;
  return (
    <Box sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "16px", position: "relative"}}>
      {cr.planOpen && <SmokingPlanOverlay leagueId={leagueId} onClose={cr.closePlan} slot={place?.slot ?? null} />}
      <Box {...hidden} component="section" aria-label="Večeras" sx={{flex: "none", display: "flex", gap: "12px"}}>
        <ArrivalTile icon={<CheckCircleRoundedIcon />} value={cr.counts.here} label="Tu" tone={tint.green[12]} ink={color.green} />
        <ArrivalTile icon={<RadioButtonUncheckedRoundedIcon />} value={cr.counts.notConfirmed} label="Nije potvrdilo" ink={color.muted} />
        <ArrivalTile icon={cr.list ? <PlaylistAddCheckRoundedIcon /> : <GroupsRoundedIcon />} value={cr.teamsTile.value} label={cr.teamsTile.label} tone={color.cream} />
        <ArrivalTile icon={<PersonOffRoundedIcon />} value={cr.counts.inactive} label={plural(cr.counts.inactive, "Neaktivna ekipa", "Neaktivne ekipe", "Neaktivnih ekipa")} tone={color.lineFill} ink={color.muted} />
        <ArrivalTile icon={<ScheduleRoundedIcon />} value={cr.startTile.value} label={cr.startTile.label} />
      </Box>
      <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "360px minmax(0,1fr)", gap: "20px"}}>
        <Box {...hidden} sx={{minHeight: 0, display: "flex", flexDirection: "column", gap: "16px"}}>
          {/* the options scroll and the create action stays in view (a big league has a row of table chips per 8 tables) */}
          <Box sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "16px", overflowY: "auto"}}>
            {cr.waitNote}
            {cr.published && <PublishedNote published={cr.published} />}
            <Box component="section" aria-labelledby="cr-options" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "8px"}}>
              <SectionLabel id="cr-options">Postavke</SectionLabel>
              {cr.steppers}
            </Box>
            {cr.smokingCard}
            <LeagueNotes key={leagueId} leagueId={leagueId} />
          </Box>
          <Box sx={{flex: "none", display: "flex", flexDirection: "column", gap: "10px"}}>
            {cr.saveError}
            {cr.createError && <ErrorNote>{cr.createError}</ErrorNote>}
            {cr.createButton}
          </Box>
        </Box>
        {cr.repeatsDialog}
        {cr.waitDialog}
        <Card {...hidden} component="section" aria-label="Ekipe večeras" sx={{minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: "24px"}}>
          <Box sx={{flex: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", p: "14px", borderBottom: `1px solid ${tint.navy[10]}`}}>
            <Segmented<ArrivalFilter> items={filters} value={cr.filter} onChange={cr.setFilter} label="Prikaz ekipa" variant="soft" asTabs={false} />
            <SearchInput
              soft
              height={46}
              placeholder="Traži ekipe ili igrače"
              aria-label="Traži ekipe ili igrače"
              value={cr.query}
              onChange={(e) => cr.setQuery(e.target.value)}
              onClear={() => cr.setQuery("")}
              sx={{flex: 1, minWidth: 220}}
            />
          </Box>
          {/* what Dolazak, Akcija and Popis večeri mean is in their headers' (i), shown on hover (the user, 14.12.) */}
          <Box
            sx={{flex: "none", height: 40, display: "grid", gridTemplateColumns: grid, gap: "12px", alignItems: "center", px: "20px", background: color.paper2, borderBottom: `1px solid ${tint.navy[10]}`, fontSize: 12, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}
          >
            <span>Ekipa</span>
            {cr.list && (
              <ColumnHead label="Popis večeri">
                Popis večeri dorađuješ ovdje gumbima <b>Dodaj</b> i <b>Makni</b>; ekipa izvan popisa ne igra kolo.
              </ColumnHead>
            )}
            <ColumnHead label="Dolazak">
              <b>Dolazak</b> pokazuje stanje. Kolo igraju ekipe koje su tu{cr.list && " i na popisu su"}. {cr.windowNote}
            </ColumnHead>
            <ColumnHead label="Akcija">
              Gumb jedini mijenja dolazak: <b>Potvrdi dolazak</b> → <b>Otišli</b> (→ <b>Vrati ekipu</b> ako je greška). Kad kolo krene nema preskakanja.
            </ColumnHead>
          </Box>
          {cr.teamState ?? (
            <Box component="ul" aria-label="Ekipe lige" sx={{listStyle: "none", m: 0, p: 0, flex: 1, minHeight: 0, overflowY: "auto"}}>
              {cr.visible.map((t) => {
                const tag = teamTag({inactive: cr.inactive.has(t.id)});
                const short = withShortTeam(null, t.activePlayers, false);
                const status = cr.statusOf(t);
                // off tonight's list: greyed, its arrival faded, no Akcija until it is on the list again (K2)
                const off = !cr.inList(t);
                return (
                  <Box
                    component="li"
                    key={t.id}
                    aria-label={t.name}
                    sx={{
                      display: "grid",
                      gridTemplateColumns: grid,
                      gap: "12px",
                      alignItems: "center",
                      minHeight: 58,
                      px: "20px",
                      py: "6px",
                      borderBottom: `1px solid ${color.divider}`,
                      background: off ? color.paper2 : undefined,
                    }}
                  >
                    <Box component="span" sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", minWidth: 0}}>
                      <TeamLabel name={t.name} conference={cr.conferenceOf(t.id)} sx={{fontSize: 15, fontWeight: 700, color: off ? color.muted : undefined}} />
                      {tag && <TeamChipBadge chip={tag} />}
                      {short && <TeamChipBadge chip={short} />}
                    </Box>
                    {cr.list && <NightListCell listed={!off} team={t.name} onSet={(on) => cr.setOnList(t, on)} />}
                    <Box component="span" title={off ? "Ekipa nije na popisu večeri" : undefined} sx={{minWidth: 0, opacity: off ? 0.45 : undefined}}>
                      <ArrivalStatus status={status} />
                    </Box>
                    <Box component="span">
                      {!off && (
                        <ArrivalAction
                          state={status.state}
                          team={t.name}
                          onSet={(toHere) => cr.setHere(t, toHere)}
                          disabledTitle={cr.arrivalWait}
                        />
                      )}
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </Card>
      </Box>
    </Box>
  );
}

// A column's name in Novo kolo's table header with an (i) whose note shows on hover or focus (the user, 14.12.: the note
// under Bilješke goes "kao note ikonu na kolone ... prikazuje se na hover")
function ColumnHead({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <Box component="span" sx={{display: "inline-flex", alignItems: "center", gap: "4px", minWidth: 0}}>
      {label}
      <Tooltip
        title={children}
        describeChild
        arrow
        placement="bottom-start"
        enterDelay={80}
        slotProps={{
          tooltip: {sx: {maxWidth: 320, p: "10px 12px", borderRadius: "12px", background: color.navy, fontSize: 14, fontWeight: 400, lineHeight: 1.45, boxShadow: shadow.dialog}},
          arrow: {sx: {color: color.navy}},
        }}
      >
        <Box
          component="button"
          type="button"
          aria-label={`O stupcu ${label}`}
          sx={{...buttonBase, width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", cursor: "help", "& svg": {fontSize: 16}, "&:hover, &:focus-visible": {color: color.navy}}}
        >
          <InfoOutlinedIcon aria-hidden />
        </Box>
      </Tooltip>
    </Box>
  );
}

// Novo kolo before the night's Okupljanje (DECISIONS 153): the night it waits for, when it opens and whether it is
// tonight's (else the league doesn't play tonight); timed: the night has an Okupljanje (else it opens on its day)
export type NovoKoloLockView = {night: string; opens: Date; tonight: boolean; timed: boolean};

type NovoKoloText = ReturnType<typeof novoKoloClosed>;

// Over Novo kolo's options (the desktop's and the phone's) until the night's Okupljanje (DECISIONS 154): when Dolazak and
// Kreiraj kolo open; the night's list and the settings change as usual
export function NovoKoloWaitNote({closed}: {closed: NovoKoloText}) {
  return (
    <Box role="status" aria-label="Okupljanje" sx={{flex: "none", display: "flex", alignItems: "flex-start", gap: "10px", p: "16px", borderRadius: "20px", background: color.cream, "& > svg": {fontSize: 24, color: color.navy, flex: "none"}}}>
      <LockClockRoundedIcon aria-hidden />
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px", minWidth: 0}}>
        <Box component="span" sx={{fontSize: 16, fontWeight: 700}}>
          {closed.title}
        </Box>
        <Box component="span" sx={{fontSize: 14, lineHeight: 1.45, color: color.ink2}}>
          {closed.note}
        </Box>
      </Box>
    </Box>
  );
}

// Kreiraj kolo before the night's Okupljanje (the user, 14.12.: "kad kliknem kreiraj kolo ... To se ne smije moći. I onda
// mi ponudi gumbe otvori datume i ... odustani", DECISIONS 154): when it can be made, and Datumi, where the Okupljanje
// moves or tonight's night is added. onOpenDates: the desktop's Upravljanje ligom switches to its Datumi view (the phone
// goes to ?view=dates).
function NovoKoloWaitDialog({closed, leagueId, onOpenDates, onClose}: {closed: NovoKoloText; leagueId: number; onOpenDates?: () => void; onClose: () => void}) {
  const titleId = useId();
  const router = useTransitionRouter();
  const openDates = () => {
    onClose();
    if (onOpenDates) onOpenDates();
    else router.push(`/league/${leagueId}/manage?view=dates`);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      aria-labelledby={titleId}
      slotProps={{backdrop: {sx: {background: tint.scrim[32]}}}}
      PaperProps={{sx: {width: 440, maxWidth: "calc(100% - 32px)", m: "16px", borderRadius: "24px", p: "24px", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", textAlign: "center", boxShadow: shadow.dialog}}}
    >
      <Box aria-hidden sx={{width: 52, height: 52, borderRadius: "50%", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 28}}}>
        <LockClockRoundedIcon />
      </Box>
      <Box component="span" sx={{fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
        {closed.eyebrow}
      </Box>
      <Box component="h2" id={titleId} sx={{m: 0, fontFamily: font.display, fontSize: 26, fontWeight: 800, lineHeight: 1.1}}>
        {closed.title}
      </Box>
      <Box component="p" sx={{m: 0, fontSize: 15, lineHeight: 1.5, color: color.ink2}}>
        {closed.text}
      </Box>
      <Box sx={{alignSelf: "stretch", display: "flex", gap: "10px", flexWrap: "wrap", mt: "8px"}}>
        <OutlineButton height={52} onClick={onClose} sx={{flex: "1 1 120px", fontSize: 16, border: `1.5px solid ${tint.navy[25]}`}}>
          Odustani
        </OutlineButton>
        <SolidButton height={52} onClick={openDates} sx={{flex: "1 1 160px", fontSize: 16, "& svg": {fontSize: 20}}}>
          <CalendarMonthRoundedIcon aria-hidden />
          Otvori Datume
        </SolidButton>
      </Box>
    </Dialog>
  );
}

// Above Novo kolo's options when tonight already has published rounds (the desktop's and the phone's): Kreiraj adds
// rounds to the same night, numbered after them, rather than starting it
export function PublishedNote({published}: {published: PublishedTonight}) {
  return (
    <Box role="status" sx={{flex: "none", display: "flex", alignItems: "flex-start", gap: "10px", p: "16px", borderRadius: "20px", background: color.cream, "& > svg": {fontSize: 24, color: color.navy, flex: "none"}}}>
      <EditCalendarRoundedIcon aria-hidden />
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px", minWidth: 0}}>
        <Box component="span" sx={{fontSize: 16, fontWeight: 700}}>
          {publishedLabel(published)}
        </Box>
        <Box component="span" sx={{fontSize: 14, lineHeight: 1.45, color: color.ink2}}>
          Nova kola nastavljaju istu večer od Kola {published.next}.
        </Box>
      </Box>
    </Box>
  );
}

// In place of Kreiraj kolo while tonight's rounds wait in Skica (the desktop's Novo kolo and the phone's): they are
// published or discarded before new ones are made (so a draft never waits beside new ones, and a second click can't
// make them twice). flat: under the smoking plan, without the shadow.
export function DraftWaitingNote({waiting, flat = false}: {waiting: WaitingDraft; flat?: boolean}) {
  return (
    <Box role="status" sx={{display: "flex", flexDirection: "column", gap: "12px", p: "16px", borderRadius: "20px", background: color.cream}}>
      <Box sx={{display: "flex", alignItems: "flex-start", gap: "10px", "& > svg": {fontSize: 24, color: color.navy, flex: "none"}}}>
        <EditCalendarRoundedIcon aria-hidden />
        <Box sx={{display: "flex", flexDirection: "column", gap: "4px", minWidth: 0}}>
          <Box component="span" sx={{fontSize: 16, fontWeight: 700}}>
            Večeras čeka skica · {waitingLabel(waiting.waiting, waiting.approved)}
          </Box>
          <Box component="span" sx={{fontSize: 14, lineHeight: 1.45, color: color.ink2}}>
            Objavi kola koja želiš, a ostala odbaci. Nova kola možeš kreirati kad skica više ne čeka.
          </Box>
        </Box>
      </Box>
      <PrimaryButton icon={<EditCalendarRoundedIcon />} onClick={waiting.onOpen} sx={flat ? {boxShadow: "none"} : undefined}>
        Otvori skicu
      </PrimaryButton>
    </Box>
  );
}

// The rounds can't be made without some teams meeting twice tonight (with each other earlier today, or in two of the
// new rounds). The admin creates them anyway or tries again with a bigger window, which gives everyone more opponents.
function RepeatsDialog({
  repeats,
  windowSize,
  expandedWindow,
  onContinue,
  onExpand,
  onClose,
}: {
  repeats: [string, string][];
  windowSize: number;
  // null when the window already holds every team
  expandedWindow: number | null;
  onContinue: () => void;
  onExpand: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <Dialog
      open
      onClose={onClose}
      aria-labelledby={titleId}
      slotProps={{backdrop: {sx: {background: tint.scrim[32]}}}}
      PaperProps={{sx: {width: 480, maxWidth: "calc(100% - 32px)", m: "16px", borderRadius: "24px", p: "24px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: shadow.dialog}}}
    >
      <Box sx={{display: "flex", alignItems: "center", gap: "12px"}}>
        <Box aria-hidden sx={{width: 44, height: 44, flex: "none", borderRadius: "14px", background: tint.red[10], color: color.red, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 26}}}>
          <WarningRoundedIcon />
        </Box>
        <Box component="h2" id={titleId} sx={{m: 0, fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1.1}}>
          Neke ekipe bi se večeras srele dvaput
        </Box>
      </Box>
      <Box component="ul" aria-label="Ekipe koje bi se večeras srele dvaput" sx={{listStyle: "none", m: 0, p: "4px 14px", borderRadius: "16px", background: color.paper, maxHeight: 220, overflowY: "auto"}}>
        {repeats.map(([a, b], i) => (
          <Box
            component="li"
            key={`${a}-${b}-${i}`}
            sx={{minHeight: 40, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: "8px", fontSize: 15, fontWeight: 600, borderBottom: i < repeats.length - 1 ? `1px solid ${tint.navy[10]}` : "none", "& > span:not([aria-hidden])": {overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}}
          >
            <span>{a}</span>
            <Box component="span" aria-hidden sx={{fontSize: 13, color: color.faint}}>
              vs
            </Box>
            <Box component="span" sx={{textAlign: "right"}}>
              {b}
            </Box>
          </Box>
        ))}
      </Box>
      <Box sx={{fontSize: 14, lineHeight: 1.4, color: color.ink2}}>
        {expandedWindow
          ? `Veći prozor daje svakoj ekipi više mogućih protivnika (prozor ${windowSize} → ${expandedWindow}).`
          : "Prozor već obuhvaća sve ekipe pa se ne može proširiti."}
      </Box>
      <Box sx={{display: "flex", gap: "10px", flexWrap: "wrap"}}>
        <OutlineButton height={52} onClick={onExpand} disabled={!expandedWindow} sx={{flex: "1 1 160px", fontSize: 16, border: `1.5px solid ${tint.navy[25]}`, "&:disabled": {opacity: 0.4}}}>
          Proširi prozor
        </OutlineButton>
        <SolidButton height={52} onClick={onContinue} sx={{flex: "1 1 160px", fontSize: 16}}>
          Kreiraj svejedno
        </SolidButton>
      </Box>
    </Dialog>
  );
}
