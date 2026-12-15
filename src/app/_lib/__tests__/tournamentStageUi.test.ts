import assert from "node:assert/strict";
import {test} from "node:test";
import {TournamentStage, TournamentStageKolo, TournamentStageTeam, TournamentStandingsItem} from "@/app/_interfaces/tournament";
import {
  gamesLabel,
  glavnaLine,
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
const team = (over: Partial<TournamentStageTeam>): TournamentStageTeam => ({team_id: 1, stage: "glavna", after: null, from: null, repechage: "off", seed: null, ...over});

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
