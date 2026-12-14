"use client";

import useHomeUnless from "@/app/_hooks/useHomeUnless";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import ManagePhone from "@/app/_ui/admin/ManagePhone";
import useLeagues from "@/app/_hooks/useLeagues";
import useLeagueNights from "@/app/_hooks/useLeagueNights";
import useLeagueTeams from "@/app/_hooks/useLeagueTeams";
import {useLeagueStandings} from "@/app/_hooks/useStandings";
import {count, matchesQuery, NOUN, plural} from "@/app/_lib/ui/text";
import {addTeamToLeagueAPI, removeTeamFromLeagueAPI, setLeagueTeamActiveAPI, setLeagueTeamConferenceAPI} from "@/app/_fetchers/league/leagues";
import {setTeamConferencesAPI} from "@/app/_fetchers/league/conferences";
import useConferences, {setCachedConferences, setCachedTeamConference} from "@/app/_hooks/useConferences";
import {LeagueConferences} from "@/app/_interfaces/league";
import ConferencesCard from "./ConferencesCard";
import {ConferencePicker, DistributeCard} from "./ConferenceParts";
import {shortTeamText} from "@/app/_lib/ui/shortTeam";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {
  buttonBase,
  Card,
  DesktopOnlyNote,
  DesktopShell,
  ellipsis,
  EmptyState,
  ErrorNote,
  IconCircleButton,
  InfoNote,
  LeagueMenuButton,
  LoadMoreButton,
  LoadingRows,
  NARROW_DESKTOP,
  OutlineButton,
  PlayerChip,
  SearchInput,
  Segmented,
  Spinner,
  SwitchTrack,
} from "@/app/_ui/sp";
import {searchTeams, TeamOption} from "@/app/_ui/teams/teamSearch";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import GroupAddRoundedIcon from "@mui/icons-material/GroupAddRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import WarningRoundedIcon from "@mui/icons-material/WarningRounded";
import {Box} from "@mui/material";
import {useParams, useSearchParams} from "next/navigation";
import LeagueDetailsView from "./LeagueDetailsView";
import DatesView, {gatheringDefaults} from "./DatesView";
import RoundsView from "./RoundsView";
import useLeagueRounds from "@/app/_hooks/useLeagueRounds";
import DraftView from "./DraftView";
import {draftNight, nightRounds, publishedTonight, DraftNightTab} from "@/app/_lib/ui/adminTonight";
import {isIsoDate, nextNightIndex} from "@/app/_lib/nights";
import useNightSplit from "@/app/_hooks/useNightSplit";
import SplitDesktop from "@/app/_ui/league/split/SplitDesktop";
import CallSplitRoundedIcon from "@mui/icons-material/CallSplitRounded";
import {Slot, SLOTS} from "@/app/_lib/locations";
import {kolaRows, placeStatus} from "@/app/_lib/ui/adminTonight";
import {PlaceMenuButton, PlaceOption} from "@/app/_ui/league/PlacePicker";
import {CreatePlace} from "@/app/_ui/round/CreateRound";
import {DraftPlace} from "./DraftView";
import {placesOfNights} from "./RoundsView";
import {leagueNightString} from "@/app/_lib/dates";
import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import ViewListRoundedIcon from "@mui/icons-material/ViewListRounded";
import {CreateRoundView} from "@/app/_ui/round/CreateRound";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import HandshakeRoundedIcon from "@mui/icons-material/HandshakeRounded";
import {useLeagueSponsors} from "@/app/_hooks/useSponsors";
import {LeagueSponsorsDesktop} from "@/app/_ui/sponsors/LeagueSponsors";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {ReactNode, useCallback, useEffect, useMemo, useRef, useState} from "react";
import useManagePhone from "@/app/_hooks/useManagePhone";

type Filter = "all" | "active" | "inactive";
type View = "draft" | "create" | "split" | "teams" | "rounds" | "dates" | "details" | "sponsors";
const VIEWS: View[] = ["draft", "create", "split", "teams", "rounds", "dates", "details", "sponsors"];
type Row = {id: number; name: string; players: string[]; played: number | null; active: boolean; conferenceId: number | null; activePlayers?: number};
// the conference filter of the team list: every team, one conference's (its id), or the teams without one
const ALL_CONFERENCES = 0;
const NO_CONFERENCE = -1;
type Team = NonNullable<ReturnType<typeof useLeagueTeams>["teams"]>[number];
// a team taken out of the league waits this long for Undo before the delete is sent
type PendingRemoval = {team: Team; index: number; timer: number};

const UNDO_MS = 8000;
// Under 1280 px wide (1024×640) the "Dodaj ekipu" column and the number columns are narrower, a team's name wraps and
// its players go onto more lines; a username too long for the column still ends in "…" (the chip shows it whole on
// hover)
const TEAM_GRID = {gridTemplateColumns: "minmax(0,1.1fr) minmax(0,1.4fr) 80px 170px 44px", [NARROW_DESKTOP]: {gridTemplateColumns: "minmax(0,1.1fr) minmax(0,1.4fr) 72px 150px 44px"}} as const;

function removalNote(played: number | null): string {
  const stay = "Ekipa i igrači ostaju u aplikaciji.";
  if (played == null) return `Uklanja ekipu iz poretka ove lige. ${stay}`;
  if (played === 0) return `Ekipa nema odigranih kola. ${stay}`;
  // "njezino 1 odigrano kolo", "njezina 2 odigrana kola", "njezinih 12 odigranih kola"
  return `Uklanja ekipu i ${plural(played, "njezino", "njezina", "njezinih")} ${count(played, NOUN.odigranoKolo)} iz poretka ove lige. ${stay}`;
}

// Upravljanje ligom: the desktop's, or the admin's phone screens (DECISIONS #59); anyone else on the phone is told it
// is edited on the computer; on the computer they are sent to Početna (issue #87)
export default function ManageLeague() {
  const isDesktop = useIsDesktop();
  const adminPhone = useManagePhone("league.manage");
  const allowed = useHomeUnless("league.manage", isDesktop);
  if (isDesktop) return allowed ? <ManageLeagueDesktop /> : null;
  return adminPhone ? <ManagePhone /> : <DesktopOnlyNote />;
}

function ManageLeagueDesktop() {
  const params = useParams<{leagueId: string}>();
  const leagueId = Number(params.leagueId);
  const router = useTransitionRouter();
  const leagues = useLeagues(leagueId);
  const {teams, setTeams, error, loading, reload} = useLeagueTeams(leagueId);
  const {standings} = useLeagueStandings(leagueId);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [justAdded, setJustAdded] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // create a round (the first view), the league's teams, its rounds (delete a round), its nights or its details;
  // ?view= opens another. Skica (?view=draft&date=) is there while a night's rounds wait to be published.
  const searchParams = useSearchParams();
  const viewParam = searchParams.get("view") as View | null;
  const [view, setView] = useState<View>(viewParam && VIEWS.includes(viewParam) ? viewParam : "create");
  const leagueRounds = useLeagueRounds(leagueId);
  // the night Skica shows: the one just created (or ?date=), else the latest night with rounds not published yet. It
  // stays after its last round is published, as "Objavljeno", until the page is left.
  const dateParam = searchParams.get("date");
  const [shownNight, setShownNight] = useState<string | null>(dateParam && isIsoDate(dateParam) ? dateParam : null);
  const firstLeague = useRef(leagueId);
  // the place of a two-place night Novo kolo and Skica are about (the header's place picker)
  const [place, setPlace] = useState<Slot>(1);
  useEffect(() => {
    if (leagueId === firstLeague.current) return;
    firstLeague.current = leagueId;
    setShownNight(null);
    setPlace(1);
  }, [leagueId]);
  const draft = draftNight(leagueRounds.rounds, shownNight);
  const tonight = leagueNightString();
  const leagueNights = useLeagueNights(leagueId);
  // Podjela edits the next night (tonight first) and opens only when that night has two places
  const nightList = leagueNights.nights ?? [];
  const splitNight = nightList[nextNightIndex(nightList.map((n) => n.date), tonight)] ?? null;
  const splitOpen = splitNight != null && splitNight.second_location != null;
  const nightSplit = useNightSplit(leagueId, splitOpen ? splitNight.date : null);
  // a night's two places (null: one place)
  const placesAt = (date: string | null | undefined) => {
    const n = nightList.find((x) => x.date === date);
    return n?.place && n.second_location ? ([n.place, n.second_location] as const) : null;
  };
  const tonightPlaces = placesAt(tonight);
  const draftPlaces = draft ? placesAt(draft.date) : null;
  // tonight's rounds still in Skica (at the place picked): Novo kolo creates new ones once they are published or discarded
  const tonightDraft = draftNight((leagueRounds.rounds ?? []).filter((r) => r.date === tonight), tonight, tonightPlaces ? place : null);
  // tonight's Kola already published (at the place picked): the new ones go on after them, one at a time by default
  const tonightPublished = publishedTonight(leagueRounds.rounds, tonight, tonightPlaces ? place : null);
  // the place picker's places: how many teams each has (Podjela) and how its Kola go
  const placeOptions = (date: string, places: NonNullable<ReturnType<typeof placesAt>>): PlaceOption[] =>
    SLOTS.map((slot) => {
      const teams = date === splitNight?.date && nightSplit.split ? nightSplit.split.teams.filter((t) => t.slot === slot).length : null;
      const st = placeStatus(leagueRounds.rounds ?? [], date, slot);
      return {slot, name: places[slot - 1].name, sub: [teams != null ? count(teams, NOUN.ekipa) : null, st.text].filter(Boolean).join(" · "), live: st.live};
    });
  // Novo kolo at the place picked: the teams Podjela put there (loading until the Podjela is here)
  const tonightSplit = tonightPlaces && splitNight?.date === tonight ? nightSplit.split : null;
  const createPlace: CreatePlace | null = tonightPlaces
    ? {slot: place, name: tonightPlaces[place - 1].name, teams: new Set((tonightSplit?.teams ?? []).filter((t) => t.slot === place).map((t) => t.team_id))}
    : null;
  const draftPlace: DraftPlace | null = draftPlaces ? {slot: place, name: draftPlaces[place - 1].name, other: draftPlaces[2 - place].name} : null;
  // the count on the Sponzori tab
  const leagueSponsors = useLeagueSponsors(leagueId);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingRemoval | null>(null);
  const pendingRef = useRef<PendingRemoval | null>(null);
  pendingRef.current = pending;

  const played = useMemo(() => new Map((standings ?? []).map((s) => [Number(s.team_id), s.rounds_played])), [standings]);
  const rows: Row[] = useMemo(() => {
    const list = (teams ?? []).map((t) => ({...t, played: played.get(t.id) ?? null}));
    // a team added just now is listed first
    return justAdded == null ? list : [...list.filter((t) => t.id === justAdded), ...list.filter((t) => t.id !== justAdded)];
  }, [teams, played, justAdded]);

  // conferences: a picker on every team, a filter, and the teams per conference with "Distribute evenly"
  const conferences = useConferences(leagueId);
  const confList = conferences.conferences;
  const hasConferences = confList.length > 0;
  const inConference = (r: Row) => confList.some((c) => c.id === r.conferenceId);
  const [confFilterPicked, setConfFilter] = useState(ALL_CONFERENCES);
  // a conference deleted since (or another league's) counts as every team
  const confFilter = confFilterPicked === NO_CONFERENCE || confList.some((c) => c.id === confFilterPicked) ? confFilterPicked : ALL_CONFERENCES;
  const unassigned = rows.filter((r) => !inConference(r)).length;
  const teamCounts = useMemo(() => {
    const counts = new Map<number, number>();
    (teams ?? []).forEach((t) => t.conferenceId != null && counts.set(t.conferenceId, (counts.get(t.conferenceId) ?? 0) + 1));
    return counts;
  }, [teams]);
  // the teams in league-table order (the ones without a row yet by name), for "Distribute evenly"
  const tableOrder = useMemo(() => {
    const pos = new Map((standings ?? []).map((s, i) => [Number(s.team_id), i]));
    return [...rows]
      .sort((a, b) => (pos.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (pos.get(b.id) ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, "hr"))
      .map((r) => r.id);
  }, [rows, standings]);

  const visible = rows.filter(
    (r) =>
      (filter === "all" || (filter === "active") === r.active) &&
      (!hasConferences || confFilter === ALL_CONFERENCES || (confFilter === NO_CONFERENCE ? !inConference(r) : r.conferenceId === confFilter)) &&
      matchesQuery(`${r.name} ${r.players.join(" ")}`, query)
  );
  const filters = [
    {key: "all" as Filter, label: "Sve", count: rows.length},
    {key: "active" as Filter, label: "Aktivne", count: rows.filter((r) => r.active).length},
    {key: "inactive" as Filter, label: "Neaktivne", count: rows.filter((r) => !r.active).length},
  ];
  const confFilters = [
    {key: ALL_CONFERENCES, label: "Sve", count: rows.length},
    ...confList.map((c) => ({key: c.id, label: c.name, dot: c.color, count: rows.filter((r) => r.conferenceId === c.id).length})),
    // shown while some team has no conference (or while picked)
    ...(unassigned > 0 || confFilter === NO_CONFERENCE ? [{key: NO_CONFERENCE, label: "Bez konferencije", dot: null, count: unassigned, alert: unassigned > 0}] : []),
  ];
  const leagueName = leagues.find((l) => l.id === leagueId)?.name ?? "";
  // Skica without a night to show (none waiting, or the rounds list didn't load) is Novo kolo; it shows a loading
  // card while the list is on its way
  // Podjela of a night with one place is closed: Novo kolo instead (once the nights are known)
  const shown: View =
    (view === "draft" && !draft && (leagueRounds.rounds != null || leagueRounds.error)) || (view === "split" && leagueNights.nights != null && !splitOpen) ? "create" : view;
  // the place picker beside the league's, on Novo kolo (tonight) and Skica (its night) of a two-place night
  const pickerDate = shown === "create" ? tonight : shown === "draft" ? (draft?.date ?? null) : null;
  const pickerPlaces = pickerDate ? placesAt(pickerDate) : null;

  // optimistic, like the Active switch
  const setConference = async (r: Row, conferenceId: number | null) => {
    setActionError(null);
    const before = r.conferenceId;
    setTeams((prev) => prev?.map((t) => (t.id === r.id ? {...t, conferenceId} : t)) ?? prev);
    try {
      await setLeagueTeamConferenceAPI(leagueId, r.id, conferenceId);
      setCachedTeamConference(leagueId, r.id, conferenceId);
    } catch (e) {
      setTeams((prev) => prev?.map((t) => (t.id === r.id ? {...t, conferenceId: before} : t)) ?? prev);
      setActionError(e instanceof Error ? e.message : "Konferencija ekipe nije spremljena.");
    }
  };

  const distribute = async (assignments: {team_id: number; conference_id: number}[]) => {
    const data = await setTeamConferencesAPI(leagueId, assignments);
    setCachedConferences(leagueId, data);
    const byTeam = new Map(assignments.map((a) => [a.team_id, a.conference_id]));
    setTeams((prev) => prev?.map((t) => (byTeam.has(t.id) ? {...t, conferenceId: byTeam.get(t.id)!} : t)) ?? prev);
  };

  // conferences saved in the editor: the teams of a deleted one have none now
  const conferencesSaved = (data: LeagueConferences) => {
    const kept = new Set(data.conferences.map((c) => c.conference_id));
    setTeams((prev) => prev?.map((t) => (t.conferenceId != null && !kept.has(t.conferenceId) ? {...t, conferenceId: null} : t)) ?? prev);
  };

  // optimistic: the switch moves at once and goes back if the server refuses
  const setActive = async (r: Row, active: boolean) => {
    setActionError(null);
    setTeams((prev) => prev?.map((t) => (t.id === r.id ? {...t, active} : t)) ?? prev);
    try {
      await setLeagueTeamActiveAPI(leagueId, r.id, active);
    } catch (e) {
      setTeams((prev) => prev?.map((t) => (t.id === r.id ? {...t, active: !active} : t)) ?? prev);
      setActionError(e instanceof Error ? e.message : "Status ekipe nije spremljen.");
    }
  };

  const onAdd = async (t: TeamOption) => {
    setActionError(null);
    try {
      const {smokers} = await addTeamToLeagueAPI(leagueId, t.id);
      setTeams((prev) => [...(prev ?? []), {id: t.id, name: t.title, players: t.players, active: true, conferenceId: null, smokers}]);
      setJustAdded(t.id);
      if (filter === "inactive") setFilter("all");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Ekipu nije moguće dodati.");
      throw e;
    }
  };

  // the delete goes out after the undo window; if the server refuses, the team is put back where it was
  const sendRemoval = useCallback(
    async (p: PendingRemoval, keepalive = false) => {
      window.clearTimeout(p.timer);
      try {
        await removeTeamFromLeagueAPI(leagueId, p.team.id, keepalive);
      } catch (e) {
        setTeams((prev) => {
          if (!prev || prev.some((t) => t.id === p.team.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(p.index, next.length), 0, p.team);
          return next;
        });
        setActionError(e instanceof Error ? e.message : "Ekipa nije obrisana iz lige.");
      }
    },
    [leagueId, setTeams]
  );

  // leaving the page (or closing it) sends a delete that is still waiting
  useEffect(() => {
    const flush = () => {
      if (pendingRef.current) sendRemoval(pendingRef.current, true);
      pendingRef.current = null;
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
      setPending(null);
    };
  }, [sendRemoval]);

  const removeTeam = (r: Row) => {
    if (!teams) return;
    setActionError(null);
    setConfirmDelete(null);
    if (pending) sendRemoval(pending);
    const index = teams.findIndex((t) => t.id === r.id);
    const team = teams[index];
    if (!team) return;
    setTeams(teams.filter((t) => t.id !== r.id));
    const p: PendingRemoval = {team, index, timer: 0};
    p.timer = window.setTimeout(() => {
      setPending((cur) => (cur === p ? null : cur));
      sendRemoval(p);
    }, UNDO_MS);
    setPending(p);
  };

  const undoRemoval = () => {
    if (!pending) return;
    window.clearTimeout(pending.timer);
    setTeams((prev) => {
      const next = [...(prev ?? [])];
      next.splice(Math.min(pending.index, next.length), 0, pending.team);
      return next;
    });
    setPending(null);
  };

  const listState = error ? (
    <ErrorNote onRetry={reload} sx={{m: "14px"}}>
      {error}
    </ErrorNote>
  ) : loading ? (
    <LoadingRows rows={8} height={60} />
  ) : visible.length === 0 ? (
    <EmptyState>{rows.length ? "Nijedna ekipa ne odgovara filteru." : "Ova liga još nema ekipa."}</EmptyState>
  ) : null;

  const toolbar = (
    <Box sx={{flex: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", p: "14px", borderBottom: `1px solid ${tint.navy[10]}`}}>
      <Segmented<Filter> items={filters} value={filter} onChange={setFilter} label="Status ekipa" variant="soft" asTabs={false} />
      {hasConferences && (
        <Segmented<number>
          items={confFilters}
          value={confFilter}
          onChange={setConfFilter}
          label="Konferencija ekipa"
          variant="soft"
          asTabs={false}
          sx={{maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none"}}
        />
      )}
      <SearchInput
        soft
        height={46}
        placeholder="Traži ekipe ili igrače"
        aria-label="Traži ekipe ili igrače"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // wide enough for the whole placeholder; a narrow card puts the search under the filters
        sx={{flex: 1, minWidth: 250}}
      />
    </Box>
  );

  const statusToggle = (r: Row) => (
    <Box
      component="button"
      type="button"
      role="switch"
      aria-checked={r.active}
      aria-label={`${r.name}: ${r.active ? "aktivna" : "neaktivna"}`}
      onClick={() => setActive(r, !r.active)}
      sx={{
        ...buttonBase,
        justifySelf: "end",
        height: 44,
        display: "flex",
        alignItems: "center",
        gap: "10px",
        pl: "10px",
        pr: "4px",
        borderRadius: "12px",
        fontSize: 14,
        fontWeight: 600,
        color: r.active ? color.green : color.muted,
        "&:hover": {background: color.paper},
      }}
    >
      {r.active ? "Aktivna" : "Neaktivna"}
      <SwitchTrack on={r.active} onColor={color.green} />
    </Box>
  );

  // keyed by league (so switching league starts from the saved list); the Podaci view shows it next to the details
  const conferencesCard = <ConferencesCard key={`conferences-${leagueId}`} leagueId={leagueId} teamCounts={teamCounts} onSaved={conferencesSaved} />;

  const sidePanel = (
    <Box sx={{minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px"}}>
      {hasConferences && teams && <DistributeCard conferences={confList} teams={rows} order={tableOrder} onDistribute={distribute} />}
      <AddTeamCard exclude={rows.map((r) => r.id)} onAdd={onAdd} onCreate={() => router.push(`/teams?new=1&league=${leagueId}`)} />
      <InfoNote icon={<InfoRoundedIcon />}>
        Neaktivne ekipe ostaju u ligi i poretku, ali se ne uključuju automatski kad kreiraš kolo.
      </InfoNote>
    </Box>
  );

  return (
    <DesktopShell
      active="manageLeague"
      eyebrow="Admin"
      title="Upravljanje ligom"
      right={
        <Box sx={{display: "flex", alignItems: "center", gap: "10px", minWidth: 0}}>
          {pickerDate && pickerPlaces && (
            <PlaceMenuButton date={pickerDate} options={placeOptions(pickerDate, pickerPlaces)} value={place} onChange={setPlace} onSplit={splitOpen ? () => setView("split") : undefined} />
          )}
          <LeagueMenuButton leagues={leagues} value={leagueId} onChange={(id) => router.router.push(`/league/${id}/manage?view=${view}`)} />
        </Box>
      }
    >
      <ViewSwitch
        view={shown}
        onChange={setView}
        draft={draft}
        teams={rows.length}
        rounds={leagueRounds.rounds ? kolaRows(leagueRounds.rounds).length : null}
        nights={leagueNights.nights?.length ?? null}
        sponsors={leagueSponsors?.length ?? null}
        split={splitOpen ? nightSplit.unassigned : null}
      />
      {shown === "draft" && draft ? (
        <DraftView
          key={`${leagueId}|${draft.date}|${draftPlace?.slot ?? 0}`}
          leagueId={leagueId}
          date={draft.date}
          place={draftPlace}
          onChanged={leagueRounds.reload}
          onDiscarded={() => {
            setShownNight(null);
            leagueRounds.reload();
            setView("create");
          }}
        />
      ) : shown === "draft" ? (
        <Card sx={{flex: 1, overflow: "hidden", borderRadius: "24px"}}>
          <LoadingRows rows={8} height={58} />
        </Card>
      ) : shown === "create" ? (
        <CreateRoundView
          key={`${leagueId}|${createPlace?.slot ?? 0}`}
          leagueId={leagueId}
          // the teams of Ekipe, so one added there is here at once (at a place, once its Podjela is here)
          teams={createPlace && !tonightSplit ? {teams: null, error: nightSplit.error, loading: true, reload: nightSplit.reload} : {teams, error, loading, reload}}
          place={createPlace}
          onCreated={(date) => {
            // Skica waits for the list with the new rounds (a loading card), instead of showing the old one
            leagueRounds.setRounds(null);
            leagueRounds.reload();
            setShownNight(date);
            setView("draft");
          }}
          // tonight's Broj kola (Datumi), else the league's Kola po večeri
          defaultRounds={nightRounds(leagueNights.nights, tonight, leagues.find((l) => l.id === leagueId)?.roundsPerNight)}
          defaultSmokingTables={leagues.find((l) => l.id === leagueId)?.smokingTables}
          // Otvori Datume on Novo kolo before it opens (DECISIONS 153)
          onOpenDates={() => setView("dates")}
          published={tonightPublished}
          waiting={
            tonightDraft && tonightDraft.waiting > 0
              ? {
                  waiting: tonightDraft.waiting,
                  approved: tonightDraft.approved,
                  onOpen: () => {
                    setShownNight(tonight);
                    setView("draft");
                  },
                }
              : null
          }
          onDraftWaiting={leagueRounds.reload}
        />
      ) : shown === "split" ? (
        <SplitDesktop key={`${leagueId}|${splitNight?.date}`} data={nightSplit} />
      ) : shown === "details" ? (
        <LeagueDetailsView key={leagueId} leagueId={leagueId} leagues={leagues} aside={conferencesCard} />
      ) : shown === "rounds" ? (
        <RoundsView leagueId={leagueId} data={leagueRounds} placesOf={placesOfNights(leagueNights.nights)} />
      ) : shown === "dates" ? (
        <DatesView leagueId={leagueId} defaults={gatheringDefaults(leagues.find((l) => l.id === leagueId))} data={leagueNights} onRoundsGone={leagueRounds.reload} />
      ) : shown === "sponsors" ? (
        <LeagueSponsorsDesktop key={leagueId} leagueId={leagueId} leagueName={leagueName} />
      ) : (
        <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0,1fr) 380px", [NARROW_DESKTOP]: {gridTemplateColumns: "minmax(0,1fr) 320px"}, gap: "20px"}}>
          <Card component="section" aria-label={`Ekipe lige ${leagueName}`} sx={{minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: "24px"}}>
            {toolbar}
            {actionError && <ErrorNote sx={{m: "12px 14px 0"}}>{actionError}</ErrorNote>}
            <Box
              aria-hidden
              sx={{flex: "none", height: 40, display: "grid", ...TEAM_GRID, gap: "12px", alignItems: "center", px: "20px", background: color.paper2, borderBottom: `1px solid ${tint.navy[10]}`, fontSize: 12, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}
            >
              <span>Ekipa</span>
              <span>Igrači</span>
              <Box component="span" sx={{textAlign: "center"}}>
                Odigrano
              </Box>
              <Box component="span" sx={{textAlign: "right"}}>
                Status
              </Box>
              <span />
            </Box>
            {listState ?? (
              <Box sx={{flex: 1, minHeight: 0, overflowY: "auto", scrollbarGutter: "stable"}}>
              <Box component="ul" sx={{listStyle: "none", m: 0, p: 0}}>
                {visible.map((r) => (
                  <Box
                    component="li"
                    key={r.id}
                    sx={{
                      minHeight: 60,
                      display: "grid",
                      ...TEAM_GRID,
                      gap: "0 12px",
                      alignItems: "center",
                      px: "20px",
                      borderBottom: `1px solid ${color.divider}`,
                      background: confirmDelete === r.id ? tint.red[6] : r.id === justAdded ? color.cream2 : "transparent",
                      animation: r.id === justAdded ? "spRowIn 420ms cubic-bezier(.2,.8,.2,1) both" : "none",
                    }}
                  >
                    <Box sx={{display: "flex", flexDirection: "column", gap: "4px", minWidth: 0, py: hasConferences ? "8px" : 0}}>
                      <Box component="span" sx={{fontSize: 16, fontWeight: 600, color: r.active ? color.ink : color.muted, ...ellipsis, [NARROW_DESKTOP]: {whiteSpace: "normal", overflowWrap: "anywhere"}}}>
                        {r.name}
                      </Box>
                      {/* #41: it can't field two players, so it is said before the night */}
                      {r.active && shortTeamText(r.activePlayers) && (
                        <Box component="span" sx={{fontSize: 13, fontWeight: 600, color: color.red, ...ellipsis}}>
                          {shortTeamText(r.activePlayers)}
                        </Box>
                      )}
                      {hasConferences && <ConferencePicker teamName={r.name} value={r.conferenceId} conferences={confList} onPick={(id) => setConference(r, id)} />}
                    </Box>
                    <Box component="span" sx={{display: "flex", gap: "6px", minWidth: 0, overflow: "hidden", opacity: r.active ? 1 : 0.55, [NARROW_DESKTOP]: {flexWrap: "wrap", py: "8px"}}}>
                      {r.players.map((p) => (
                        <PlayerChip key={p} name={p} size="sm" />
                      ))}
                    </Box>
                    <Box component="span" sx={{textAlign: "center", fontSize: 15, color: color.ink2, fontVariantNumeric: "tabular-nums"}}>
                      {r.played ?? "—"}
                    </Box>
                    {statusToggle(r)}
                    <Box
                      component="button"
                      type="button"
                      onClick={() => setConfirmDelete(confirmDelete === r.id ? null : r.id)}
                      aria-label={`Ukloni ${r.name} iz lige`}
                      aria-expanded={confirmDelete === r.id}
                      title="Ukloni iz lige"
                      sx={{
                        ...buttonBase,
                        width: 44,
                        height: 44,
                        borderRadius: "12px",
                        color: confirmDelete === r.id ? color.red : color.faint,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        "& svg": {fontSize: 22},
                        "&:hover": {background: tint.red[10], color: color.red},
                      }}
                    >
                      <DeleteRoundedIcon />
                    </Box>
                    {confirmDelete === r.id && (
                      <Box
                        role="alert"
                        sx={{
                          gridColumn: "1 / -1",
                          mx: "-20px",
                          p: "14px 20px",
                          background: tint.red[8],
                          borderTop: `1px solid ${tint.red[20]}`,
                          display: "flex",
                          alignItems: "center",
                          gap: "14px",
                          "& > svg": {fontSize: 24, color: color.red, flex: "none"},
                        }}
                      >
                        <WarningRoundedIcon />
                        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
                          <Box component="span" sx={{fontSize: 15, fontWeight: 700, color: color.ink}}>
                            Ukloniti {r.name} iz ove lige?
                          </Box>
                          <Box component="span" sx={{fontSize: 13, color: color.ink2}}>
                            {removalNote(r.played)}
                          </Box>
                        </Box>
                        <Box
                          component="button"
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          sx={{...buttonBase, flex: "none", height: 42, px: "16px", border: `1.5px solid ${color.borderControl}`, borderRadius: "12px", background: color.white, color: color.navy, fontSize: 14, fontWeight: 600}}
                        >
                          Odustani
                        </Box>
                        <Box
                          component="button"
                          type="button"
                          onClick={() => removeTeam(r)}
                          sx={{...buttonBase, flex: "none", height: 42, px: "16px", borderRadius: "12px", background: color.red, color: color.white, display: "flex", alignItems: "center", gap: "6px", fontSize: 14, fontWeight: 600, "& svg": {fontSize: 18}}}
                        >
                          <DeleteRoundedIcon />
                          Obriši ekipu
                        </Box>
                      </Box>
                    )}
                  </Box>
                ))}
              </Box>
              <Box role="status" sx={{display: "contents"}}>
                {pending && (
                  <Box
                    sx={{
                      position: "sticky",
                      bottom: "12px",
                      m: "12px auto",
                      width: "max-content",
                      maxWidth: "90%",
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                      p: "8px 8px 8px 16px",
                      borderRadius: "14px",
                      background: color.ink,
                      color: color.white,
                      fontSize: 14,
                      boxShadow: shadow.tooltip,
                    }}
                  >
                    <span>{pending.team.name} uklonjena iz lige</span>
                    <Box
                      component="button"
                      type="button"
                      onClick={undoRemoval}
                      sx={{...buttonBase, height: 36, px: "12px", borderRadius: "10px", background: tint.white[14], color: color.white, fontSize: 14, fontWeight: 600}}
                    >
                      Poništi
                    </Box>
                  </Box>
                )}
              </Box>
              </Box>
            )}
          </Card>
          {sidePanel}
        </Box>
      )}
    </DesktopShell>
  );
}

// Teams that are not in the league, listed as soon as the card shows; the search narrows them
function AddTeamCard({exclude, onAdd, onCreate}: {exclude: number[]; onAdd: (t: TeamOption) => Promise<void>; onCreate: () => void}) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<number | null>(null);
  const [hits, setHits] = useState<TeamOption[] | null>(null);
  const [loading, setLoading] = useState(false);
  // results are shown 4 at a time; a new search starts from the first 4
  const [pages, setPages] = useState(1);

  useEffect(() => {
    const q = query.trim();
    setPages(1);
    let cancelled = false;
    setLoading(true);
    // the whole list loads at once; typing waits for a pause
    const t = setTimeout(() => {
      searchTeams(q)
        .then((found) => {
          if (!cancelled) setHits(found);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, q ? 220 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  const outside = (hits ?? []).filter((h) => !exclude.includes(h.id));
  const shown = outside.slice(0, 4 * pages);
  const left = outside.length - shown.length;

  return (
    <Card component="section" aria-labelledby="add-team" sx={{p: "20px", display: "flex", flexDirection: "column", gap: "12px", borderRadius: "24px"}}>
      <Box component="h2" id="add-team" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800}}>
        Dodaj ekipu
      </Box>
      <SearchInput
        soft
        height={50}
        placeholder="Traži postojeće ekipe"
        aria-label="Traži postojeće ekipe"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {hits != null && (
        <Box aria-live="polite" sx={{display: "flex", flexDirection: "column", border: `1px solid ${tint.navy[10]}`, borderRadius: "16px", overflow: "hidden"}}>
          {loading ? (
            <Box sx={{p: "16px 14px", display: "flex", gap: "10px", alignItems: "center", fontSize: 14, color: color.muted}}>
              <Spinner size={18} /> Tražim…
            </Box>
          ) : shown.length === 0 ? (
            <Box sx={{p: "18px 14px", fontSize: 14, color: color.muted}}>Nema ekipa izvan ove lige.</Box>
          ) : (
            shown.map((h) => (
              <Box key={h.id} sx={{minHeight: 58, display: "flex", alignItems: "center", gap: "10px", pl: "14px", pr: "8px", borderBottom: `1px solid ${color.divider}`}}>
                <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column"}}>
                  <Box component="span" sx={{fontSize: 15, fontWeight: 600, ...ellipsis}}>
                    {h.title}
                  </Box>
                  <Box component="span" sx={{fontSize: 13, color: color.muted, ...ellipsis}}>
                    {h.subtitle ?? "—"}
                  </Box>
                </Box>
                <IconCircleButton
                  label={`Dodaj ${h.title} u ligu`}
                  size={44}
                  disabled={adding != null}
                  onClick={async () => {
                    setAdding(h.id);
                    await onAdd(h).catch(() => undefined);
                    setAdding(null);
                  }}
                  sx={{borderRadius: "12px", background: color.navy, color: color.white, boxShadow: "none", "& svg": {fontSize: 24}}}
                >
                  {adding === h.id ? <Spinner size={20} tone="white" /> : <AddRoundedIcon />}
                </IconCircleButton>
              </Box>
            ))
          )}
          {!loading && left > 0 && <LoadMoreButton left={left} noun={NOUN.ekipa} onClick={() => setPages((n) => n + 1)} />}
        </Box>
      )}
      <OutlineButton onClick={onCreate} height={50} tone={color.navy} sx={{borderWidth: "1.5px", borderColor: tint.navy[25], fontSize: 15}}>
        <GroupAddRoundedIcon sx={{fontSize: 22}} />
        Nova ekipa
      </OutlineButton>
    </Card>
  );
}

function ViewSwitch({
  view,
  onChange,
  draft,
  teams,
  rounds,
  nights,
  sponsors,
  split,
}: {
  view: View;
  onChange: (v: View) => void;
  draft: DraftNightTab | null;
  teams: number;
  rounds: number | null;
  nights: number | null;
  sponsors: number | null;
  // Podjela's teams without a place; null: the next night has one place, so the tab is grey and doesn't open
  split: number | null;
}) {
  const items: {key: View; label: string; icon: ReactNode; count: number | null; alert?: boolean; off?: string}[] = [
    ...(draft
      ? [
          draft.waiting > 0
            ? {key: "draft" as View, label: "Skica", icon: <EditCalendarRoundedIcon />, count: draft.waiting}
            : {key: "draft" as View, label: "Objavljeno", icon: <TaskAltRoundedIcon />, count: null},
        ]
      : []),
    {key: "create", label: "Novo kolo", icon: <AddCircleRoundedIcon />, count: null},
    split == null
      ? {key: "split", label: "Podjela", icon: <CallSplitRoundedIcon />, count: null, off: "Sljedeća večer ima jednu lokaciju. Drugu dodaješ u Datumima."}
      : {key: "split", label: "Podjela", icon: <CallSplitRoundedIcon />, count: split, alert: split > 0},
    // Kola before Ekipe (LOCATIONS_PLAN.md, decision 16)
    {key: "rounds", label: "Kola", icon: <ViewListRoundedIcon />, count: rounds},
    {key: "teams", label: "Ekipe", icon: <GroupsRoundedIcon />, count: teams},
    {key: "dates", label: "Datumi", icon: <CalendarMonthRoundedIcon />, count: nights},
    {key: "details", label: "Podaci", icon: <TuneRoundedIcon />, count: null},
    {key: "sponsors", label: "Sponzori", icon: <HandshakeRoundedIcon />, count: sponsors},
  ];
  return (
    <Box role="tablist" aria-label="Prikaz" sx={{flex: "none", alignSelf: "flex-start", display: "flex", gap: "4px", p: "4px", borderRadius: "16px", background: color.white, boxShadow: shadow.card}}>
      {items.map((it) => {
        const on = it.key === view;
        return (
          <Box
            key={it.key}
            component="button"
            type="button"
            role="tab"
            aria-selected={on}
            aria-disabled={it.off ? true : undefined}
            title={it.off}
            onClick={() => !it.off && onChange(it.key)}
            sx={{
              ...buttonBase,
              height: 42,
              px: "18px",
              borderRadius: "12px",
              background: on ? color.navy : "transparent",
              color: on ? color.white : it.off ? color.faint : color.ink,
              ...(it.off && {cursor: "default"}),
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: 15,
              fontWeight: 600,
              transition: "background 160ms ease",
              "& svg": {fontSize: 20},
            }}
          >
            {it.icon}
            {it.label}
            {it.count != null &&
              (it.alert ? (
                <Box component="span" sx={{height: 18, px: "6px", borderRadius: "9px", display: "inline-flex", alignItems: "center", background: color.gold, color: color.ink, fontSize: 11, fontWeight: 800}}>
                  {it.count}
                </Box>
              ) : (
                <Box component="span" sx={{fontSize: 12, fontWeight: 700, color: on ? color.cream : color.faint}}>
                  {it.count}
                </Box>
              ))}
          </Box>
        );
      })}
    </Box>
  );
}
