"use client";

import useLeagueNights from "@/app/_hooks/useLeagueNights";
import useLeagueRounds from "@/app/_hooks/useLeagueRounds";
import useLeagueTeams from "@/app/_hooks/useLeagueTeams";
import useLeagues from "@/app/_hooks/useLeagues";
import useNavStack from "@/app/_hooks/useNavStack";
import {MAX_ROUNDS, MAX_WINDOW} from "@/app/_lib/createRoundDraft";
import {leagueNightString} from "@/app/_lib/dates";
import {draftNight, newRoundsLabel, nightRounds, publishedTonight, tonightRoundsDefault} from "@/app/_lib/ui/adminTonight";
import useNightPlaces from "@/app/_hooks/useNightPlaces";
import {Slot} from "@/app/_lib/locations";
import {PlaceSegment} from "@/app/_ui/league/PlacePicker";
import {nightLabel} from "@/app/_lib/nights";
import {count, NOUN, plural} from "@/app/_lib/ui/text";
import {byeNote} from "@/app/_lib/ui/nightTeams";
import {teamTag} from "@/app/_lib/ui/teamTag";
import {withShortTeam} from "@/app/_lib/ui/shortTeam";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font} from "@/app/_styles/tokens";
import {CreatePlace, DraftWaitingNote, PublishedNote, useCreateRound} from "@/app/_ui/round/CreateRound";
import ArrivalAction from "@/app/_ui/arrival/ArrivalAction";
import ArrivalStatus from "@/app/_ui/arrival/ArrivalStatus";
import TeamChipBadge from "@/app/_ui/teams/TeamChipBadge";
import LeagueNotes from "@/app/_ui/round/LeagueNotes";
import {SmokingTablesCard} from "@/app/_ui/round/SmokingTables";
import {adminCardSx, adminLabelSx, PhoneStepper} from "./AdminParts";
import {BottomSheet, buttonBase, ellipsis, EmptyState, ErrorNote, InfoNote, LoadingRows, PrimaryButton, Screen, ScrollArea, SearchInput, Segmented, SolidButton, SwitchRow, tabular, TopBar} from "@/app/_ui/sp";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import RemoveCircleOutlineRoundedIcon from "@mui/icons-material/RemoveCircleOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import {Box} from "@mui/material";
import React, {useMemo, useState} from "react";

const cardSx = adminCardSx;
const labelSx = adminLabelSx;

// Novo kolo on the phone (admin-mobile 06, 07, 07b): how many rounds, the window, who plays tonight (changed in a
// sheet), the smoking tables and the league's notes, then Kreiraj. The choices are the desktop's (useCreateRound),
// saved for the admin on the server for tonight. The rounds are created as drafts and Skica kola opens. While tonight's
// rounds still wait in Skica, Kreiraj waits too: a note with Otvori skicu is in its place.
// On a night played at two places a switch under the title picks the place (Claude Design 06 A): its teams, its own
// choices and its Skica; each place has its own screen state (keyed by the place).
// Who plays is who is here (Claude Design "Ekipe večeri" M3, M4, DECISIONS 146, 149): Ne igra names the teams that
// don't, each with its Dolazak (no league bans), and Tko igra večeras? has the desktop table's Dolazak and its one button
// (Potvrdi dolazak → Otišli → Vrati ekipu) under each name. On a night for selected teams (DECISIONS 147) a note says
// how many are on its list, the teams off it are one line under Ne igra, and the sheet lists them last with Dodaj,
// while a team on it has Makni.
export default function CreateRoundPhone({leagueId, initialSlot = null}: {leagueId: number; initialSlot?: Slot | null}) {
  const tonight = useMemo(() => leagueNightString(), []);
  const leagueRounds = useLeagueRounds(leagueId);
  const np = useNightPlaces(leagueId, tonight, leagueRounds.rounds, initialSlot);
  // until the nights are here it isn't known whether tonight has two places (nor whose choice to load)
  if (!np.loaded) {
    return (
      <Screen fill gap={14}>
        <Box sx={{...cardSx, p: 0, overflow: "hidden"}}>
          <LoadingRows rows={8} height={56} />
        </Box>
      </Screen>
    );
  }
  return <CreateRoundAt key={np.places ? np.slot : 0} leagueId={leagueId} tonight={tonight} leagueRounds={leagueRounds} np={np} />;
}

function CreateRoundAt({
  leagueId,
  tonight,
  leagueRounds,
  np,
}: {
  leagueId: number;
  tonight: string;
  leagueRounds: ReturnType<typeof useLeagueRounds>;
  np: ReturnType<typeof useNightPlaces>;
}) {
  const router = useTransitionRouter();
  const nav = useNavStack("Novo kolo", `/league/${leagueId}/manage?view=teams`);
  const leagues = useLeagues(leagueId);
  const league = leagues.find((l) => l.id === leagueId);
  const leagueTeams = useLeagueTeams(leagueId);
  const [sheet, setSheet] = useState(false);
  // the place picked on a two-place night: its teams once its Podjela is here
  const place: CreatePlace | null = np.places
    ? {slot: np.slot, name: np.places[np.slot - 1].name, teams: new Set((np.split?.teams ?? []).filter((t) => t.slot === np.slot).map((t) => t.team_id))}
    : null;
  const teams = !np.loaded || (place && !np.split) ? {teams: null, error: np.error ?? np.splitError, loading: true, reload: np.split ? leagueTeams.reload : np.reloadSplit} : leagueTeams;
  const slotQs = place ? `&slot=${place.slot}` : "";
  const tonightDraft = draftNight((leagueRounds.rounds ?? []).filter((r) => r.date === tonight), tonight, place?.slot ?? null);
  // tonight's kola already published (at the place picked): the new ones are extra kola of the same night, the ones still
  // missing at that place by default
  const published = publishedTonight(leagueRounds.rounds, tonight, place?.slot ?? null);
  // tonight's Broj kola (Datumi), else the league's Kola po večeri
  const {nights} = useLeagueNights(leagueId);
  const cr = useCreateRound(
    leagueId,
    teams,
    // the next page is Skica kola, in Novo kolo's place: Back from it goes to Upravljanje ligom
    (date) => router.replace(`/league/${leagueId}/manage?view=draft&date=${date}${slotQs}`),
    tonightRoundsDefault(nightRounds(nights, tonight, league?.roundsPerNight), published),
    league?.smokingTables,
    {
      waiting:
        tonightDraft && tonightDraft.waiting > 0
          ? {waiting: tonightDraft.waiting, approved: tonightDraft.approved, onOpen: () => router.push(`/league/${leagueId}/manage?view=draft&date=${tonight}${slotQs}`)}
          : null,
      onDraftWaiting: leagueRounds.reload,
      place,
      published,
    }
  );

  const all = cr.teams ?? [];
  // Ne igra: the list's teams that don't play; the teams off tonight's list are one line under them (M3)
  const out = all.filter((t) => cr.inList(t) && !cr.isOn(t));
  const offList = cr.list ? cr.counts.offList : 0;
  const bye = byeNote(cr.playing, cr.list != null);
  const listedVisible = cr.visible.filter((t) => cr.inList(t));
  const offVisible = cr.visible.filter((t) => !cr.inList(t));

  return (
    <Screen fill gap={14}>
      <TopBar onBack={nav.back} eyebrow={league?.name ?? "Liga"} eyebrowKeep={nightLabel(tonight)} title="Novo kolo" />
      {np.options && <PlaceSegment options={np.options} value={np.slot} onChange={np.setSlot} label={(o) => String(np.options!.find((x) => x.slot === o.slot)?.teams ?? "")} />}
      {cr.blocked ? (
        <Box sx={{...cardSx, p: 0, overflow: "hidden"}}>{cr.blocked}</Box>
      ) : (
        <>
          <ScrollArea bleed sx={{gap: "12px"}}>
            {published && <PublishedNote published={published} />}
            {cr.list && <ListNightNote listed={cr.counts.listed} all={cr.counts.all} />}
            <Box component="section" aria-label="Kola i prozor" sx={cardSx}>
              <Box component="span" id="cr-rounds" sx={labelSx}>
                {published ? "Još kola večeras" : "Broj kola večeras"}
              </Box>
              <Segmented<number>
                items={Array.from({length: MAX_ROUNDS}, (_, i) => ({key: i + 1, label: String(i + 1)}))}
                value={cr.rounds}
                onChange={cr.setRounds}
                label={published ? "Još kola večeras" : "Broj kola večeras"}
                variant="track"
                asTabs={false}
              />
              <Box component="span" sx={{...labelSx, mt: "4px"}}>
                Veličina prozora
              </Box>
              {/* the pairing needs an even window */}
              <PhoneStepper label="Veličina prozora" value={cr.windowSize} onChange={cr.setWindow} min={2} max={MAX_WINDOW} step={2} less="Smanji prozor" more="Povećaj prozor" />
              <Box component="p" sx={{m: 0, fontSize: 14, lineHeight: 1.5, color: color.ink2}}>
                Ekipa se sparuje s ekipama do {cr.windowSize} mjesta iznad ili ispod sebe na poretku, uz izbjegavanje ponovljenih parova.
              </Box>
              {cr.hasConferences && (
                <SwitchRow checked={cr.withinConferences} onChange={cr.setWithinConferences} sx={{minHeight: 56, mt: "4px"}}>
                  <Box component="span" sx={{display: "flex", flexDirection: "column", gap: "2px", minWidth: 0}}>
                    <Box component="span" sx={labelSx}>
                      Samo unutar konferencija
                    </Box>
                    <Box component="span" sx={{fontSize: 13, fontWeight: 500, color: color.muted}}>
                      Ekipe igraju samo s ekipama svoje konferencije
                    </Box>
                  </Box>
                </SwitchRow>
              )}
            </Box>

            <Box component="section" aria-label="Tko igra večeras" sx={cardSx}>
              <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px"}}>
                <Box role="status" sx={{display: "flex", flexDirection: "column", gap: "4px", minWidth: 0}}>
                  <Box component="span" sx={{fontFamily: font.display, fontSize: 34, fontWeight: 800, lineHeight: 1, whiteSpace: "nowrap", ...tabular}}>
                    {cr.playing} / {cr.list ? cr.counts.listed : all.length}
                  </Box>
                  <Box component="span" sx={{fontSize: 15, color: color.ink2, lineHeight: 1.2, whiteSpace: "nowrap"}}>
                    {plural(cr.playing, "ekipa igra", "ekipe igraju", "ekipa igra")} večeras{place && ` · ${place.name}`}
                  </Box>
                </Box>
                <Box
                  component="button"
                  type="button"
                  onClick={() => setSheet(true)}
                  aria-haspopup="dialog"
                  sx={{
                    ...buttonBase,
                    flex: "none",
                    height: 44,
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    px: "14px",
                    borderRadius: "14px",
                    border: `1.5px solid ${color.borderControl}`,
                    color: color.navy,
                    fontSize: 15,
                    fontWeight: 600,
                    "& svg": {fontSize: 18},
                  }}
                >
                  <EditRoundedIcon aria-hidden />
                  Promijeni
                </Box>
              </Box>
              {out.length > 0 && (
                <>
                  <Box component="span" sx={{fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
                    Ne igra {plural(out.length, "ekipa", "ekipe", "ekipa")} · {out.length}
                  </Box>
                  {/* what they are, not buttons: Dolazak changes in Tko igra večeras? (M3) */}
                  <Box component="ul" aria-label="Ekipe koje ne igraju" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: "8px"}}>
                    {out.map((t) => {
                      const why = cr.sitsOut(t);
                      return (
                        <Box
                          component="li"
                          key={t.id}
                          sx={{
                            minWidth: 0,
                            maxWidth: "100%",
                            minHeight: 36,
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            pl: "12px",
                            pr: "6px",
                            borderRadius: "12px",
                            background: color.lineFill,
                            color: color.ink2,
                            fontSize: 15,
                            fontWeight: 600,
                          }}
                        >
                          <Box component="span" sx={ellipsis}>
                            {t.name}
                          </Box>
                          <Box component="span" sx={{flex: "none", height: 22, px: "7px", borderRadius: "7px", background: color.white, fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", whiteSpace: "nowrap", ...tabular}}>
                            {why.label}
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                </>
              )}
              {offList > 0 && (
                <Box component="span" sx={{fontSize: 13, color: color.muted}}>
                  Nisu na popisu večeri: {count(offList, NOUN.ekipa)}.
                </Box>
              )}
            </Box>
            {bye && (
              <InfoNote icon={<InfoRoundedIcon />} sx={{flex: "none"}}>
                {bye}
              </InfoNote>
            )}

            <SmokingTablesCard
              phone
              on={cr.smokingOn}
              onToggle={cr.toggleSmoking}
              tables={cr.smokingTables}
              tableCount={cr.tableCount}
              onToggleTable={cr.toggleSmokingTable}
              summary={cr.smokingText}
            />

            <LeagueNotes leagueId={leagueId} label="Bilješke lige" sx={{flex: "none", minHeight: 0, "& textarea": {minHeight: 88, flex: "none", borderRadius: "22px"}}} />
          </ScrollArea>

          <Box sx={{flex: "none", display: "flex", flexDirection: "column", gap: "10px"}}>
            {cr.saveError}
            {cr.createError && <ErrorNote>{cr.createError}</ErrorNote>}
            {cr.waiting ? (
              <DraftWaitingNote waiting={cr.waiting} />
            ) : (
              <PrimaryButton icon={<AddCircleRoundedIcon />} onClick={cr.create} disabled={cr.playing < 2} loading={cr.creating}>
                {cr.creating ? "Kreiram kola…" : `Kreiraj ${published ? newRoundsLabel(published.next, cr.rounds) : count(cr.rounds, NOUN.kolo)} · ${count(cr.tables, NOUN.stol)}`}
              </PrimaryButton>
            )}
          </Box>
          {cr.repeatsDialog}
        </>
      )}

      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Tko igra večeras?" closable tall>
        <Box sx={{flex: "none", display: "flex", alignItems: "center", gap: "12px"}}>
          <Box component="p" sx={{m: 0, flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.45, color: color.ink2}}>
            {cr.arrivalNote}
          </Box>
          <SolidButton height={44} onClick={() => setSheet(false)} sx={{flex: "none", px: "18px", borderRadius: "14px", fontSize: 16}}>
            Gotovo
          </SolidButton>
        </Box>
        <Box component="ul" aria-label="Ekipe lige" sx={{flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", listStyle: "none", m: 0, p: 0, borderRadius: "16px", background: color.paper2}}>
          {cr.visible.length === 0 ? (
            <Box component="li">
              <EmptyState>{all.length ? "Nijedna ekipa ne odgovara pretrazi." : "Ova liga još nema ekipa."}</EmptyState>
            </Box>
          ) : (
            <>
              {listedVisible.map((t) => {
                const tag = teamTag({inactive: cr.inactive.has(t.id)});
                const short = withShortTeam(null, t.activePlayers, false);
                const status = cr.statusOf(t);
                return (
                  <Box component="li" key={t.id} aria-label={t.name} sx={{display: "flex", alignItems: "center", gap: "8px", minHeight: 64, pl: "16px", pr: cr.list ? "4px" : "12px", borderBottom: `1px solid ${color.line}`}}>
                    <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px", py: "8px"}}>
                      <Box component="span" sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", minWidth: 0}}>
                        <Box component="span" sx={{fontSize: 16, fontWeight: 600, ...ellipsis}}>
                          {t.name}
                        </Box>
                        {tag && <TeamChipBadge chip={tag} />}
                        {short && <TeamChipBadge chip={short} />}
                      </Box>
                      {/* Dolazak and the one button that walks it on, as in the desktop's table (DECISIONS 146) */}
                      <Box sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 12px"}}>
                        <ArrivalStatus status={status} />
                        <ArrivalAction
                          state={status.state}
                          team={t.name}
                          onSet={(here) => cr.setHere(t, here)}
                        />
                      </Box>
                    </Box>
                    {cr.list && (
                      <Box
                        component="button"
                        type="button"
                        onClick={() => cr.setOnList(t, false)}
                        aria-label={`Makni s popisa večeri: ${t.name}`}
                        title="Makni s popisa večeri"
                        sx={{...buttonBase, flex: "none", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: color.muted, "& svg": {fontSize: 22}}}
                      >
                        <RemoveCircleOutlineRoundedIcon aria-hidden />
                      </Box>
                    )}
                  </Box>
                );
              })}
              {offVisible.length > 0 && (
                <Box component="li" aria-hidden sx={{px: "16px", pt: "14px", pb: "6px", fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
                  Nisu na popisu večeri · {offVisible.length}
                </Box>
              )}
              {offVisible.map((t) => {
                const tag = teamTag({inactive: cr.inactive.has(t.id)});
                const status = cr.offListStatusOf(t);
                return (
                  <Box component="li" key={t.id} aria-label={t.name} sx={{display: "flex", alignItems: "center", gap: "10px", minHeight: 56, pl: "16px", pr: "12px", borderBottom: `1px solid ${color.line}`}}>
                    <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px", py: "8px"}}>
                      <Box component="span" sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", minWidth: 0}}>
                        <Box component="span" sx={{fontSize: 16, fontWeight: 600, color: color.muted, ...ellipsis}}>
                          {t.name}
                        </Box>
                        {tag && <TeamChipBadge chip={tag} />}
                      </Box>
                      {/* a team taken off during the night keeps its arrival, which counts again once it is back (147) */}
                      {status && (
                        <Box component="span" sx={{opacity: 0.45}}>
                          <ArrivalStatus status={status} />
                        </Box>
                      )}
                    </Box>
                    <Box
                      component="button"
                      type="button"
                      onClick={() => cr.setOnList(t, true)}
                      aria-label={`Dodaj na popis večeri: ${t.name}`}
                      sx={{
                        ...buttonBase,
                        flex: "none",
                        height: 36,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        pl: "8px",
                        pr: "12px",
                        borderRadius: "10px",
                        background: color.navy,
                        color: color.white,
                        fontSize: 14,
                        fontWeight: 700,
                        "& svg": {fontSize: 18},
                      }}
                    >
                      <AddRoundedIcon aria-hidden />
                      Dodaj
                    </Box>
                  </Box>
                );
              })}
            </>
          )}
        </Box>
        {/* last, so it stays right above the keyboard (07b) */}
        <SearchInput
          variant="paper"
          height={52}
          placeholder="Traži ekipu"
          aria-label="Traži ekipu"
          value={cr.query}
          onChange={(e) => cr.setQuery(e.target.value)}
          onClear={() => cr.setQuery("")}
          enterKeyHint="search"
        />
      </BottomSheet>
    </Screen>
  );
}

// On a night for selected teams (Claude Design "Ekipe večeri" M3, DECISIONS 149): how many of the league's teams are on
// tonight's list, and that it changes here, in Tko igra večeras?
function ListNightNote({listed, all}: {listed: number; all: number}) {
  return (
    <Box component="section" aria-label="Večer samo za odabrane" sx={{flex: "none", display: "flex", alignItems: "flex-start", gap: "12px", p: "14px", borderRadius: "20px", background: color.cream2}}>
      <Box aria-hidden sx={{width: 38, height: 38, flex: "none", borderRadius: "12px", background: color.cream, color: color.ink, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 20}}}>
        <EmojiEventsRoundedIcon />
      </Box>
      <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
        <Box component="span" sx={{fontSize: 15, fontWeight: 700, ...tabular}}>
          Večer samo za odabrane · {listed} od {all}
        </Box>
        <Box component="span" sx={{fontSize: 13, lineHeight: 1.4, color: color.ink2}}>
          Ekipe izvan popisa ne igraju. Popis dorađuješ pod Promijeni, gumbima Dodaj i Makni.
        </Box>
      </Box>
    </Box>
  );
}
