import assert from "node:assert/strict";
import {test} from "node:test";
import {TournamentStage, TournamentStageKolo, TournamentStageTeam, TournamentStandingsItem} from "@/app/_interfaces/tournament";
import {
  gamesLabel,
  droppedCard,
  glavnaLine,
  homeOpenPill,
  homePills,
  cardKolo,
  inKolo,
  koloLine,
  koloOf,
  koloPillOf,
  koloTitle,
  nextKoloText,
  repasazLine,
  repechageNote,
  repechageSummary,
  repechageToggle,
  stageKolaText,
  stagePills,
  stageRuleText,
  stagedEndTitle,
  stagedNext,
  stagedTeamDone,
  stagedWaiting,
  excludedStays,
  waitingWords,
  stageTableLabel,
  teamStageLine,
  unpaidTeam,
} from "@/app/_lib/ui/tournamentStageUi";

// Švicarac + playoff's words on the screens (FD1, FD3, FD5; DECISIONS 169): a Kolo's line in Kola, a team's line in
// Prijave, a playoff match's games and score

const kolo = (over: Partial<TournamentStageKolo>): TournamentStageKolo => ({
  number: 2,
  name: "Kolo 2",
  pill: "2",
  playoff: false,
  drops: null,
  dropped: false,
  keep: null,
  tables: null,
  best_of: null,
  third_best_of: null,
  ...over,
});
// a team out (dropped, gone) is out for good unless the test says its Kolo is still played (final: false)
const team = (over: Partial<TournamentStageTeam>): TournamentStageTeam => ({
  team_id: 1,
  stage: "glavna",
  after: null,
  from: null,
  repechage: "off",
  seed: null,
  ...over,
  final: over.final ?? (over.stage === "dropped" || over.stage === "gone"),
});

test("a match's games: one game, or the wins it takes", () => {
  assert.equal(gamesLabel(1), "1 partija");
  assert.equal(gamesLabel(3), "do 2 pobjede");
  assert.equal(gamesLabel(5), "do 3 pobjede");
});

test("a Swiss Kolo says how many dropped once it is played and how many drop before; the last one how many stay", () => {
  assert.equal(koloLine(kolo({drops: 6, dropped: true}), true), "ispalo 6");
  assert.equal(koloLine(kolo({drops: 6}), true), "ispada 6");
  assert.equal(koloLine(kolo({number: 9, drops: 4, keep: 4}), false), "ispada 4 · u Glavnoj ostaju 4");
  assert.equal(koloLine(kolo({number: 4, drops: 3, keep: 1}), false), "ispada 3 · u Glavnoj ostaje 1");
  // Kolo 1, and every Kolo without a repasaž: nothing
  assert.equal(koloLine(kolo({number: 1}), true), null);
});

test("a playoff round says its tables and games; the last one the final and the match for 3rd place", () => {
  assert.equal(koloLine(kolo({playoff: true, name: "1/8 finala", tables: 8, best_of: 1}), true), "8 stolova · 1 partija");
  assert.equal(koloLine(kolo({playoff: true, name: "1/4 finala", tables: 4, best_of: 3}), true), "4 stola · do 2 pobjede");
  assert.equal(koloLine(kolo({playoff: true, name: "1/4 finala", tables: 4, best_of: 3}), false), "do 2 pobjede");
  assert.equal(koloLine(kolo({playoff: true, name: "Finale", tables: 2, best_of: 5, third_best_of: 3}), true), "Finale i za 3. mjesto · do 3 i do 2 pobjede");
  assert.equal(koloLine(kolo({playoff: true, name: "Finale", tables: 2, best_of: 3, third_best_of: 3}), true), "Finale i za 3. mjesto · do 2 pobjede");
  assert.equal(koloLine(kolo({playoff: true, name: "Finale", tables: 2, best_of: 3, third_best_of: 1}), true), "Finale i za 3. mjesto · do 2 pobjede i 1 partija");
});

test("a team's line in Prijave: Glavna, dropped, Repasaž from a Kolo, gone, the playoff's seed", () => {
  assert.deepEqual(teamStageLine(team({})), {text: "Glavna", tone: "plain"});
  assert.deepEqual(teamStageLine(team({stage: "dropped", after: 4, repechage: "open"})), {text: "Ispali nakon Kola 4", tone: "red"});
  assert.deepEqual(teamStageLine(team({stage: "repasaz", from: 5, repechage: "locked"})), {text: "Repasaž od Kola 5", tone: "navy"});
  assert.deepEqual(teamStageLine(team({stage: "gone", after: 3})), {text: "Otišli nakon Kola 3 · ispali", tone: "plain"});
  assert.deepEqual(teamStageLine(team({stage: "repasaz", from: 3, seed: 2})), {text: "Playoff · 2. nositelj", tone: "navy"});
  assert.equal(teamStageLine(team({stage: null})), null);
  assert.equal(teamStageLine(undefined), null);
});

test("Ispali bez repasaža: dropped with the switch open; not while the Kolo is still played, not once paid", () => {
  assert.equal(unpaidTeam(team({stage: "dropped", after: 2, repechage: "open"})), true);
  assert.equal(unpaidTeam(team({stage: "dropped", after: 2, repechage: "off"})), false);
  assert.equal(unpaidTeam(team({stage: "repasaz", from: 3, repechage: "open"})), false);
  assert.equal(unpaidTeam(team({stage: "gone", after: 2})), false);
});

// 20 teams, 5 Kolos, playoff 8 with a repasaž: 4 drop after Kolos 2–4 and 2 after Kolo 5 (so 6 stay), then 1/4 finala,
// 1/2 finala and the final round; Kolo 3 is played to the end (Kolo 4 not published)
const item = (id: number) => ({team_id: id}) as TournamentStandingsItem;
const items = (n: number) => Array.from({length: n}, (_, i) => item(i + 1));
const STAGE: TournamentStage = {
  kolo_count: 8,
  swiss_kolos: 5,
  repechage: true,
  repechage_fee: 10,
  kolos: [
    kolo({number: 1, name: "Kolo 1", pill: "1"}),
    kolo({number: 2, name: "Kolo 2", pill: "2", drops: 4, dropped: true}),
    kolo({number: 3, name: "Kolo 3", pill: "3", drops: 4, dropped: true}),
    kolo({number: 4, name: "Kolo 4", pill: "4", drops: 4}),
    kolo({number: 5, name: "Kolo 5", pill: "5", drops: 2, keep: 2}),
    kolo({number: 6, name: "1/4 finala", pill: "1/4", playoff: true, tables: 4, best_of: 3}),
    kolo({number: 7, name: "1/2 finala", pill: "1/2", playoff: true, tables: 2, best_of: 3}),
    kolo({number: 8, name: "Finale", pill: "F", playoff: true, tables: 2, best_of: 5, third_best_of: 1}),
  ],
  glavna: items(12),
  drop_line: 8,
  dropping_after: 3,
  repasaz: items(7),
  playoff_line: 6,
  from_glavna: 2,
  swiss_over: false,
  playoff_started: false,
  teams: [
    team({team_id: 1}),
    team({team_id: 2, stage: "dropped", after: 3, repechage: "open"}),
    team({team_id: 3, stage: "repasaz", from: 4, repechage: "open"}),
    team({team_id: 4, stage: "repasaz", from: 3, repechage: "locked"}),
    team({team_id: 5, stage: "dropped", after: 2, repechage: "open"}),
  ],
  unpaid: [],
  final_places: null,
};

test("the Kolos by their names: Kola's titles, the genitive, the computer's pills, the line on top", () => {
  assert.equal(koloTitle(STAGE, 3), "Kolo 3");
  assert.equal(koloTitle(STAGE, 6), "1/4 finala");
  assert.equal(koloTitle(null, 6), "Kolo 6");
  assert.equal(koloOf(STAGE, 3), "Kola 3");
  assert.equal(koloOf(STAGE, 7), "1/2 finala");
  assert.equal(koloOf(STAGE, 8), "Finala");
  assert.deepEqual([1, 5, 6, 7, 8].map((n) => koloPillOf(STAGE, n)), ["1", "5", "1/4", "1/2", "F"]);
  assert.equal(koloPillOf(undefined, 4), "4");
  assert.match(stageKolaText(STAGE), /Nakon svakog kola od 2\. ispadaju zadnji iz Glavne\. Playoff se slaže kad završi Kolo 5\./);
  assert.match(stageKolaText({...STAGE, repechage: false}), /Playoff se slaže kad završi Kolo 5, iz vrha poretka\./);
});

test("what comes after a Kolo: the next Swiss Kolo by both standings, the playoff's first round to publish, later rounds by themselves", () => {
  assert.equal(nextKoloText(STAGE, 3, true), "Kad svi stolovi završe, aplikacija složi skicu Kola 4 po poretku Glavne i Repasaža.");
  assert.equal(nextKoloText(STAGE, 5, true), "Kad svi stolovi završe, aplikacija složi skicu 1/4 finala: objaviš je kad naplatiš repasaže.");
  assert.equal(nextKoloText(STAGE, 6, true), "Kad svi mečevi završe, aplikacija sama složi i objavi 1/2 finala.");
  assert.equal(nextKoloText(STAGE, 7, true), "Kad svi mečevi završe, aplikacija sama složi i objavi finale i utakmicu za 3. mjesto.");
  assert.equal(nextKoloText(null, 2, true), "Kad svi stolovi završe, aplikacija složi skicu Kola 3 po poretku.");
});

test("Poredak: pills Glavna and Repasaž with their teams, none without a repasaž", () => {
  assert.deepEqual(stagePills(STAGE), [
    {key: "glavna", label: "Glavna 12"},
    {key: "repasaz", label: "Repasaž 7"},
  ]);
  assert.deepEqual(stagePills({...STAGE, repechage: false}), []);
});

test("Glavna's red line sits above the teams that drop, counts the Kolo's drops and says what comes after", () => {
  // Kolo 3 still played: they are dropping by the standings now
  const live = {...STAGE, kolos: STAGE.kolos.map((k) => (k.number === 3 ? {...k, dropped: false} : k))};
  assert.deepEqual(glavnaLine(live), {at: 8, label: "Ispadaju nakon Kola 3 · 4 ekipe", note: "Po trenutnom poretku. Nakon Kola 4 ispada 4. Nakon Kola 5 ispada 2.", tone: "red"});
  // the same drops later: "po"
  const even = live.kolos.map((k) => (k.number === 5 ? {...k, drops: 4} : k));
  assert.equal(glavnaLine({...live, kolos: even})!.note, "Po trenutnom poretku. Nakon Kola 4 i 5 ispada po 4.");
  // the last Swiss Kolo still played: nothing comes after
  assert.equal(glavnaLine({...STAGE, dropping_after: 5, drop_line: 10})!.note, "Po trenutnom poretku.");
  assert.equal(glavnaLine({...STAGE, drop_line: null}), null);
  // Kolo 3 played to the end: they are out, not "by the standings now"; after the last Swiss Kolo no note is left
  assert.deepEqual(glavnaLine(STAGE), {at: 8, label: "Ispali nakon Kola 3 · 4 ekipe", note: "Nakon Kola 4 ispada 4. Nakon Kola 5 ispada 2.", tone: "red"});
  const lastDone = {...STAGE, dropping_after: 5, drop_line: 10, kolos: STAGE.kolos.map((k) => (k.number === 5 ? {...k, dropped: true} : k))};
  assert.deepEqual(glavnaLine(lastDone), {at: 10, label: "Ispali nakon Kola 5 · 2 ekipe", tone: "red"});
  // a player's Glavna, the teams under the line hidden (none of them paid, §11 B3): the line still closes the list and
  // counts all 4 (DECISIONS 170)
  assert.deepEqual(glavnaLine({...STAGE, glavna: STAGE.glavna.slice(0, 8)}), {at: 8, label: "Ispali nakon Kola 3 · 4 ekipe", note: "Nakon Kola 4 ispada 4. Nakon Kola 5 ispada 2.", tone: "red"});
  // nobody dropping after the Kolo: no line, also with the line at the end of the list
  assert.equal(glavnaLine({...STAGE, glavna: STAGE.glavna.slice(0, 8), kolos: STAGE.kolos.map((k) => (k.number === 3 ? {...k, drops: null} : k))}), null);
  // without a repasaž nobody drops: the navy line under the teams that go to the playoff
  assert.deepEqual(glavnaLine({...STAGE, repechage: false, drop_line: null, from_glavna: 8}), {at: 8, label: "U playoff idu prvih 8", tone: "navy"});
  assert.equal(glavnaLine({...STAGE, repechage: false, drop_line: null, from_glavna: 12}), null);
});

test("Repasaž's navy line under the teams that go to the playoff; none when they all go or none does", () => {
  assert.deepEqual(repasazLine(STAGE), {at: 6, label: "U playoff idu prvih 6", tone: "navy"});
  assert.deepEqual(repasazLine({...STAGE, playoff_line: 1}), {at: 1, label: "U playoff ide prva", tone: "navy"});
  assert.equal(repasazLine({...STAGE, playoff_line: 7}), null);
  assert.equal(repasazLine({...STAGE, playoff_line: 0}), null);
});

test("Kako se računa says who goes to the playoff", () => {
  assert.equal(stageRuleText(STAGE, 8), "Od 2. kola nakon svakog kola zadnji iz Glavne ispadaju. U playoff 8 idu 2 iz Glavne i 6 iz Repasaža.");
  assert.equal(stageRuleText({...STAGE, repechage: false}, 8), "Nakon Kola 5 u playoff 8 idu prvih 8.");
});

test("the Repasaž switch: dimmed in Glavna and while the Kolo is played, free once dropped, locked once its Kolo is out", () => {
  const [glavna, dropped, paid, locked] = STAGE.teams;
  assert.deepEqual(
    [glavna, dropped, paid, locked].map((x) => {
      const s = repechageToggle(x);
      return [s.on, s.enabled, s.locked];
    }),
    [
      [false, false, false],
      [false, true, false],
      [true, true, false],
      [true, false, true],
    ]
  );
  assert.match(repechageToggle(locked).title, /zaključan: ekipa igra u Repasažu od Kola 3/);
  assert.match(repechageToggle(glavna).title, /kad ekipa ispadne iz Glavne/);
  assert.match(repechageToggle(team({stage: "gone", after: 2})).title, /otišla/);
  assert.equal(repechageToggle(undefined).enabled, false);
});

test("Prijave's note says the price and the Kolo a team paying now plays from; after the last Swiss Kolo the playoff's standings", () => {
  assert.equal(
    repechageNote(STAGE, 4),
    "Repasaž (10 € po ekipi) uključi kad ekipa plati. Prekidač radi tek kad ekipa ispadne iz Glavne, a ekipa igra od Kola 4. Kad se objavi kolo u kojem igra u Repasažu, prekidač se zaključa."
  );
  assert.match(repechageNote({...STAGE, repechage_fee: 0}, 6), /^Repasaž uključi kad ekipa plati\..*ulazi u poredak Repasaža za playoff\./);
});

test("Kolo 3 je gotovo: its drops, the repasaži switched on for Kolo 4, and every team out without one", () => {
  assert.deepEqual(repechageSummary(STAGE, 3), {kolo: 3, dropped: 4, paid: 1, unpaid: 2});
  // Kolo 1 drops nobody, a Kolo still played isn't done, a playoff round has no repasaž, nor a tournament without one
  assert.equal(repechageSummary(STAGE, 1), null);
  assert.equal(repechageSummary(STAGE, 4), null);
  assert.equal(repechageSummary(STAGE, 6), null);
  assert.equal(repechageSummary({...STAGE, repechage: false}, 3), null);
});

// ---------- the players (FP1–FP5, DECISIONS 170) ----------

test("Početna's pills: Glavna and Repasaž, then the published Kolos by name; Poredak alone without a repasaž", () => {
  assert.deepEqual(homePills(STAGE, [1, 2, 3], 3), [
    {key: 0, label: "Glavna"},
    {key: -1, label: "Repasaž"},
    {key: 1, label: "Kolo 1", live: false},
    {key: 2, label: "Kolo 2", live: false},
    {key: 3, label: "Kolo 3", live: true},
  ]);
  assert.deepEqual(homePills({...STAGE, repechage: false}, [6], null), [
    {key: 0, label: "Poredak"},
    {key: 6, label: "1/4 finala", live: false},
  ]);
});

test("Početna opens the standings the team is in during the Swiss, and the playoff's round once it is out (§11 B2)", () => {
  // Glavna's team, a team in Repasaž, one out of Glavna (it looks at Repasaž, where paying takes it), a visitor
  assert.equal(homeOpenPill(STAGE, [1, 2, 3], 3, 1), 0);
  assert.equal(homeOpenPill(STAGE, [1, 2, 3], 3, 3), -1);
  assert.equal(homeOpenPill(STAGE, [1, 2, 3], 3, 2), -1);
  assert.equal(homeOpenPill(STAGE, [1, 2, 3], 3, null), 0);
  // under the line of the Kolo still played: it still plays in Glavna, so Glavna
  const dropping = {...STAGE, teams: STAGE.teams.map((x) => (x.team_id === 2 ? {...x, final: false} : x))};
  assert.equal(homeOpenPill(dropping, [1, 2, 3], 3, 2), 0);
  // without a repasaž there is only Poredak
  assert.equal(homeOpenPill({...STAGE, repechage: false}, [1, 2, 3], 3, 2), 0);
  // the playoff: the round being played, else the latest
  assert.equal(homeOpenPill(STAGE, [1, 2, 3, 4, 5, 6, 7], 7, 1), 7);
  assert.equal(homeOpenPill(STAGE, [1, 2, 3, 4, 5, 6, 7], null, 3), 7);
});

test("the blue card's line: the Kolo of the Swiss Kolos with Glavna or Repasaž, a playoff table its name and games", () => {
  assert.equal(stageTableLabel(STAGE, 5, 1, null), "Kolo 5/5 · Glavna");
  // in Repasaž from Kolo 4: Kolo 3 was still Glavna's
  assert.equal(stageTableLabel(STAGE, 4, 3, null), "Kolo 4/5 · Repasaž");
  assert.equal(stageTableLabel(STAGE, 3, 3, null), "Kolo 3/5 · Glavna");
  assert.equal(stageTableLabel({...STAGE, repechage: false}, 2, 1, null), "Kolo 2/5");
  assert.equal(stageTableLabel(STAGE, 6, 1, {name: "1/4 finala", best_of: 3}), "1/4 finala · do 2 pobjede");
  assert.equal(stageTableLabel(STAGE, 8, 1, {name: "Za 3. mjesto", best_of: 1}), "Za 3. mjesto · 1 partija");
});

test("the card's Kolo (Isključeni, slobodna runda, čekanje): a Swiss Kolo of the Swiss Kolos, a playoff round by its name, never Kolo 7/5 (DECISIONS 174)", () => {
  assert.equal(cardKolo(STAGE, 3, 5), "Kolo 3/5");
  assert.equal(cardKolo(STAGE, 7, 5), "1/2 finala");
  assert.equal(cardKolo(STAGE, 8, 5), "Finale");
  // a plain Švicarac has no stage: its Broj kola
  assert.equal(cardKolo(null, 2, 4), "Kolo 2/4");
});

test("a table's Kolo after \"u\": u Kolu 3, u 1/2 finala, u finalu, u meču za 3. mjesto (DECISIONS 174)", () => {
  assert.equal(inKolo("Kolo 3"), "u Kolu 3");
  assert.equal(inKolo("1/2 finala"), "u 1/2 finala");
  assert.equal(inKolo("Finale"), "u finalu");
  assert.equal(inKolo("Za 3. mjesto"), "u meču za 3. mjesto");
});

test("Ispali iz Glavne: the place it dropped from, its wins and difference, the price; after the last Kolo only Repasaž's standings; none once the playoff is out", () => {
  // team 2 dropped after Kolo 3 from the 10th place of Glavna (the server counts it); team 5 after Kolo 2, from standings
  // of a later Kolo: no place
  const dropped = {...STAGE, teams: STAGE.teams.map((x) => (x.team_id === 2 ? {...x, place: 10} : x))};
  assert.deepEqual(droppedCard(dropped, 2, {wins: 2, point_difference: -77}), {
    after: 3,
    sub: "10. mjesto nakon Kola 3 · 2 pobjede, −77",
    fee: "10 € po ekipi",
    note: "Platite organizatoru i igrate dalje u Repasažu, s pobjedama i razlikom iz Glavne. Možete i kasnije, prije bilo kojeg kola.",
  });
  // dropped after an earlier Kolo than Glavna's standings are of: no place
  assert.equal(droppedCard(dropped, 5, {wins: 1, point_difference: 12})!.sub, "Nakon Kola 2 · 1 pobjeda, +12");
  // after the last Swiss Kolo
  const lastKolo = {...dropped, teams: [team({team_id: 2, stage: "dropped", after: 5, repechage: "open"})], dropping_after: 5};
  assert.equal(droppedCard(lastKolo, 2, null)!.note, "Platite organizatoru prije playoffa i ulazite u poredak Repasaža za playoff, s pobjedama i razlikom iz Glavne.");
  // in Glavna, in Repasaž, with the playoff out, a free repasaž
  assert.equal(droppedCard(dropped, 1, null), null);
  assert.equal(droppedCard(dropped, 3, null), null);
  assert.equal(droppedCard({...dropped, playoff_started: true}, 2, null), null);
  assert.equal(droppedCard({...dropped, repechage_fee: 0}, 2, null)!.fee, "besplatan");
  // under the line while the Kolo is still played: only dropping by the standings now, no card yet (DECISIONS 170)
  assert.equal(droppedCard({...dropped, teams: dropped.teams.map((x) => (x.team_id === 2 ? {...x, final: false} : x))}, 2, null), null);
});

test("Kraj turnira in the playoff: not in it, lost a match (not the 1/2 finala, whose losers play for 3rd), or the last round over", () => {
  const playoff = {...STAGE, playoff_started: true, teams: [team({team_id: 1, seed: 1}), team({team_id: 2, seed: 8}), team({team_id: 3, stage: "repasaz", from: 4})]};
  const t = (a: number, b: number, w1: number, w2: number, open = false) => ({team1_id: a, team2_id: b, team1_wins: w1, team2_wins: w2, open, playoff: {name: "1/4 finala", best_of: 3}});
  const k = (number: number, tables: ReturnType<typeof t>[]) => ({number, published: true, tables});
  // 1/4 finala: 1 beat 2; team 3 never made the playoff
  const quarter = [k(6, [t(1, 2, 2, 1)])];
  assert.equal(stagedTeamDone(playoff, quarter, 1), false);
  assert.equal(stagedTeamDone(playoff, quarter, 2), true);
  assert.equal(stagedTeamDone(playoff, quarter, 3), true);
  // a match still played is not over
  assert.equal(stagedTeamDone(playoff, [k(6, [t(1, 2, 1, 1, true)])], 2), false);
  // lost the 1/2 finala: plays for 3rd place; the last round over: done
  assert.equal(stagedTeamDone(playoff, [...quarter, k(7, [t(1, 4, 0, 2)])], 1), false);
  assert.equal(stagedTeamDone(playoff, [...quarter, k(7, [t(1, 4, 0, 2)]), k(8, [t(5, 4, 2, 0), t(1, 6, 2, 1)])], 1), true);
  // before the playoff nobody is done here (the Swiss Kolos have their own end)
  assert.equal(stagedTeamDone(STAGE, quarter, 3), false);
});

test("between the tables: the next Swiss Kolo with its standings, Playoff uskoro until it is out, a 1/2 finala's loser plays Za 3. mjesto", () => {
  assert.deepEqual(stagedNext(STAGE, [], 3, 4), {kolo: "Kolo 4/5 · Repasaž", big: "Kolo 4 uskoro"});
  assert.deepEqual(stagedNext(STAGE, [], 1, 6), {
    kolo: "1/4 finala",
    big: "Playoff uskoro",
    line: "Playoff se slaže iz Glavne i Repasaža. Ako ste u njemu, ovdje vidite svoj stol.",
  });
  const started = {...STAGE, playoff_started: true};
  const t = (a: number, b: number, w1: number, w2: number, name: string) => ({team1_id: a, team2_id: b, team1_wins: w1, team2_wins: w2, open: false, playoff: {name, best_of: 3}});
  const semis = [{number: 6, published: true, tables: [t(1, 2, 2, 0, "1/4 finala")]}, {number: 7, published: true, tables: [t(1, 4, 1, 2, "1/2 finala")]}];
  assert.deepEqual(stagedNext(started, semis, 4, 8), {kolo: "Finale", big: "Finale uskoro"});
  assert.deepEqual(stagedNext(started, semis, 1, 8), {kolo: "Za 3. mjesto", big: "Za 3. mjesto uskoro"});
  assert.equal(stagedNext(null, [], 1, 2), null);
});

test("the tournament page between the tables (Tvoja ekipa): as Početna's card says it, and Odlazimo only in the Swiss and not out of Glavna (DECISIONS 174)", () => {
  // in Glavna after its Kolo 3 table: the next Kolo, Odlazimo
  assert.deepEqual(stagedWaiting(STAGE, [], 1, 3, null), {text: "Vaš stol u Kolu 3 je odigran. Kolo 4 uskoro: kreće kad svi stolovi završe.", leave: true});
  // out of Glavna after Kolo 3, not paid: Ispali iz Glavne with the price, no Odlazimo
  const out = stagedWaiting({...STAGE, teams: STAGE.teams.map((x) => (x.team_id === 2 ? {...x, place: 10} : x))}, [], 2, 3, {wins: 2, point_difference: -77});
  assert.deepEqual(out, {
    text: "Ispali ste iz Glavne · 10. mjesto nakon Kola 3 · 2 pobjede, −77. Repasaž je 10 € po ekipi. Platite organizatoru i igrate dalje u Repasažu, s pobjedama i razlikom iz Glavne. Možete i kasnije, prije bilo kojeg kola.",
    leave: false,
  });
  // the playoff: won its 1/4 finala, waits for the 1/2 finala, no Odlazimo; lost it: done, how far it came
  const playoff = {...STAGE, playoff_started: true, teams: [team({team_id: 1, seed: 1}), team({team_id: 2, seed: 8})]};
  const quarter = [{number: 6, published: true, tables: [{team1_id: 1, team2_id: 2, team1_wins: 2, team2_wins: 1, open: false, playoff: {name: "1/4 finala", best_of: 3}}]}];
  assert.deepEqual(stagedWaiting(playoff, quarter, 1, 6, null), {text: "Vaš stol u 1/4 finala je odigran. 1/2 finala uskoro: kreće kad svi stolovi završe.", leave: false});
  assert.deepEqual(stagedWaiting(playoff, quarter, 2, 6, null), {text: "Ispali u 1/4 finala. Turnir završava kad svi stolovi završe.", leave: false});
});

test("Tvoja ekipa between the tables: a plain Švicarac its Kolo and Odlazimo; Švicarac + playoff quiet without Odlazimo until its stages are read, then as Početna (DECISIONS 174)", () => {
  const me = {team_id: 2};
  assert.deepEqual(waitingWords({format: "SWISS", live_kolo: 3, me}, null), {text: "Vaš stol u Kolu 3 je odigran. Sljedeće kolo kreće kad svi stolovi završe.", leave: true});
  assert.deepEqual(waitingWords({format: "SWISS", live_kolo: null, me}, null), {text: "Sljedeće kolo uskoro: stol će se pojaviti ovdje.", leave: true});
  assert.deepEqual(waitingWords({format: "SWISS_PLAYOFF", live_kolo: 3, me}, null), {text: "Sljedeće kolo uskoro: stol će se pojaviti ovdje.", leave: false});
  // read: team 2 out of Glavna after Kolo 3 (10th, its record from Glavna's row), the results' team before the page's
  const stage = {...STAGE, glavna: [{team_id: 2, wins: 2, point_difference: -77} as TournamentStandingsItem], teams: STAGE.teams.map((x) => (x.team_id === 2 ? {...x, place: 10} : x))};
  const results = {stage, kolos: [], standings: [], my_team_id: 2};
  assert.deepEqual(waitingWords({format: "SWISS_PLAYOFF", live_kolo: 3, me: {team_id: 99}}, results), stagedWaiting(stage, [], 2, 3, {wins: 2, point_difference: -77}));
  assert.match(waitingWords({format: "SWISS_PLAYOFF", live_kolo: 3, me}, results).text, /^Ispali ste iz Glavne · 10\. mjesto nakon Kola 3 · 2 pobjede, −77\./);
});

test("Isključeni ste: the Kolos that stay in the standings are the Swiss ones before it, never a playoff round (DECISIONS 174)", () => {
  assert.equal(excludedStays(1, 5), null);
  assert.equal(excludedStays(2, 5), "Kolo 1 ostaje u poretku.");
  assert.equal(excludedStays(3, 5), "Kola 1 i 2 ostaju u poretku.");
  assert.equal(excludedStays(5, 5), "Kola 1–4 ostaju u poretku.");
  // excluded in the playoff of a tournament of 2 Kolos: its 1/2 finala (Kolo 3) or its final (Kolo 4)
  assert.equal(excludedStays(3, 2), "Kola 1 i 2 ostaju u poretku.");
  assert.equal(excludedStays(4, 2), "Kola 1 i 2 ostaju u poretku.");
  // a Kolo unknown: as Kolo 1
  assert.equal(excludedStays(null, 5), null);
});

test("Kraj turnira says the final place, or how far the team came in the playoff", () => {
  const t = (a: number, b: number, w1: number, w2: number, name: string) => ({team1_id: a, team2_id: b, team1_wins: w1, team2_wins: w2, open: false, playoff: {name, best_of: 3}});
  const kolos = [
    {number: 6, published: true, tables: [t(1, 2, 2, 0, "1/4 finala"), t(4, 5, 2, 1, "1/4 finala")]},
    {number: 7, published: true, tables: [t(1, 4, 1, 2, "1/2 finala")]},
    {number: 8, published: true, tables: [t(4, 6, 2, 1, "Finale"), t(1, 7, 0, 2, "Za 3. mjesto")]},
  ];
  assert.equal(stagedEndTitle(STAGE, kolos, 2), "Ispali u 1/4 finala");
  assert.equal(stagedEndTitle(STAGE, kolos, 4), "1. mjesto");
  assert.equal(stagedEndTitle(STAGE, kolos, 6), "2. mjesto");
  assert.equal(stagedEndTitle(STAGE, kolos, 1), "4. mjesto");
  assert.equal(stagedEndTitle(STAGE, kolos, 3), "Niste u playoffu");
  // once the final standings are in they decide
  assert.equal(stagedEndTitle({...STAGE, final_places: [4, 6, 7, 1, 5, 2, 3]}, kolos, 5), "5. mjesto");
});
