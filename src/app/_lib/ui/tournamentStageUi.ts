import type {TournamentResults, TournamentStage, TournamentStageKolo, TournamentStageTeam} from "@/app/_interfaces/tournament";
import type {TournamentFormat} from "@/app/_lib/tournamentFormat";
import {majority} from "@/app/_lib/tournamentStages";
import {count, NOUN} from "@/app/_lib/ui/text";

// Švicarac + playoff's words on the organizer's and the players' screens (Claude Design "Format turnira" FD1–FD6,
// DECISIONS 169): a Kolo's line in Kola, a team's line in Prijave, the games of a playoff match. Framework free so it
// can be unit tested.

// Kola's line on top (FD1): how the Kolos are made, when teams drop out, when the playoff is made
export function stageKolaText(stage: Pick<TournamentStage, "repechage" | "swiss_kolos">): string {
  const n = stage.swiss_kolos;
  if (!stage.repechage) return `Prvo kolo se slaže nasumično, ostala po poretku. Playoff se slaže kad završi Kolo ${n}, iz vrha poretka.`;
  return `Prvo kolo se slaže nasumično, ostala po poretku Glavne i Repasaža. Nakon svakog kola od 2. ispadaju zadnji iz Glavne. Playoff se slaže kad završi Kolo ${n}.`;
}

// The side card of a Kolo being played or played (FD3): what comes next. The playoff's rounds after its first come by
// themselves; the last round has nothing after it.
export function nextKoloText(stage: TournamentStage | null | undefined, kolo: number, live: boolean): string {
  const next = kolo + 1;
  const k = stage?.kolos[next - 1];
  if (!stage || !k) return live ? `Kad svi stolovi završe, aplikacija složi skicu Kola ${next} po poretku.` : `Skica Kola ${next} slaže se po poretku.`;
  if (!k.playoff) return live ? `Kad svi stolovi završe, aplikacija složi skicu Kola ${next} po poretku Glavne i Repasaža.` : `Skica Kola ${next} slaže se po poretku Glavne i Repasaža.`;
  if (kolo === stage.swiss_kolos) return live ? `Kad svi stolovi završe, aplikacija složi skicu ${koloOf(stage, next)}: objaviš je kad naplatiš repasaže.` : `Skica ${koloOf(stage, next)} slaže se iz Glavne i Repasaža.`;
  return live ? `Kad svi mečevi završe, aplikacija sama složi i objavi ${koloOf(stage, next) === "Finala" ? "finale i utakmicu za 3. mjesto" : k.name}.` : `${k.name} se slaže samo od pobjednika.`;
}

// A playoff match's games: "1 partija", "do 2 pobjede"
export const gamesLabel = (bestOf: number) => (bestOf <= 1 ? count(1, NOUN.partija) : `do ${majority(bestOf)} pobjede`);

// A Kolo's name: "Kolo 3", "1/4 finala", "Finale" (a tournament without stages: "Kolo n")
export const koloTitle = (stage: TournamentStage | null | undefined, n: number) => stage?.kolos[n - 1]?.name ?? `Kolo ${n}`;

// The same in the genitive, after "Skica", "Stolovi", "nakon": "Kola 3", "1/4 finala", "Finala"
export const koloOf = (stage: TournamentStage | null | undefined, n: number) => {
  const k = stage?.kolos[n - 1];
  if (!k || !k.playoff) return `Kola ${n}`;
  return k.name === "Finale" ? "Finala" : k.name;
};

// A Kolo on the phone's card (Isključeni's chip, slobodna runda, čekanje): "Kolo 3/5" of the Swiss Kolos, a playoff round
// by its name ("1/2 finala"), not "Kolo 7/5" (DECISIONS 174); a tournament without stages "Kolo k/Broj kola"
export const cardKolo = (stage: Pick<TournamentStage, "kolos" | "swiss_kolos"> | null | undefined, k: number, rounds: number) => {
  const x = stage?.kolos[k - 1];
  return x?.playoff ? x.name : `Kolo ${k}/${stage?.swiss_kolos ?? rounds}`;
};

// A table's Kolo after "u" (Isključeni ste: "… niste došli za Stol 2 u 1/2 finala"): "u Kolu 3", "u 1/2 finala", "u
// finalu", "u meču za 3. mjesto" (DECISIONS 174)
export function inKolo(name: string): string {
  if (name.startsWith("Kolo ")) return `u Kolu ${name.slice(5)}`;
  if (name === "Finale") return "u finalu";
  if (name.startsWith("Za ")) return `u meču za ${name.slice(3)}`;
  return `u ${name}`;
}

// The pill of a Kolo on the computer (FD3): 1 … 9, 1/8, 1/4, 1/2, F
export const koloPillOf = (stage: TournamentStage | null | undefined, n: number) => stage?.kolos[n - 1]?.pill ?? String(n);

// What Kola says under a Kolo besides its tables (FD1): "ispalo 6" once it is played, "ispada 6" before, the last
// Swiss Kolo "u Glavnoj ostaju 4"; a playoff round its tables and games, the last one "Finale i za 3. mjesto · do 3 i
// do 2 pobjede". withTables: the round's tables are said here (a Kolo still to come shows no tables of its own).
export function koloLine(k: TournamentStageKolo, withTables: boolean): string | null {
  if (k.playoff) {
    const games = k.best_of ?? 1;
    const third = k.third_best_of;
    if (third != null) {
      const both =
        games === third ? gamesLabel(games) : games > 1 && third > 1 ? `do ${majority(games)} i do ${majority(third)} pobjede` : `${gamesLabel(games)} i ${gamesLabel(third)}`;
      return `Finale i za 3. mjesto · ${both}`;
    }
    return [withTables && k.tables ? count(k.tables, NOUN.stol) : null, gamesLabel(games)].filter(Boolean).join(" · ");
  }
  const parts: string[] = [];
  if (k.drops != null) parts.push(`${k.dropped ? "ispalo" : "ispada"} ${k.drops}`);
  if (k.keep != null) parts.push(`u Glavnoj ${k.keep === 1 ? "ostaje" : "ostaju"} ${k.keep}`);
  return parts.length ? parts.join(" · ") : null;
}

// A team's line under its name in Prijave (FD5): "Glavna", "Ispali nakon Kola 4", "Repasaž od Kola 5", "Otišli nakon
// Kola 3 · ispali", in the playoff "Playoff · 3. nositelj"; null before Kolo 1
export function teamStageLine(x: TournamentStageTeam | undefined): {text: string; tone: "plain" | "red" | "navy"} | null {
  if (!x || x.stage == null) return null;
  if (x.seed != null) return {text: `Playoff · ${x.seed}. nositelj`, tone: "navy"};
  if (x.stage === "glavna") return {text: "Glavna", tone: "plain"};
  if (x.stage === "dropped") return {text: `Ispali nakon Kola ${x.after}`, tone: "red"};
  if (x.stage === "repasaz") return {text: `Repasaž od Kola ${x.from}`, tone: "navy"};
  return {text: x.after ? `Otišli nakon Kola ${x.after} · ispali` : "Otišli", tone: "plain"};
}

// Prijave's filter "Ispali bez repasaža": the teams whose switch is open and off (dropped, not paid)
export const unpaidTeam = (x: TournamentStageTeam | undefined) => x?.stage === "dropped" && x.repechage === "open";

// ---------- Poredak (FD2, FD4) ----------

export type StagePick = "glavna" | "repasaz";

// A line across a standings (StandingsLineMark in _ui/sp/Standings): before row `at`
export type StageLineMark = {at: number; label: string; note?: string; tone: "red" | "navy"};

// Poredak's pills: Glavna and Repasaž with their teams. A tournament without a repasaž has one standings, no pills.
export function stagePills(stage: Pick<TournamentStage, "repechage" | "glavna" | "repasaz">): {key: StagePick; label: string}[] {
  if (!stage.repechage) return [];
  return [
    {key: "glavna", label: `Glavna ${stage.glavna.length}`},
    {key: "repasaz", label: `Repasaž ${stage.repasaz.length}`},
  ];
}

const playoffLabel = (n: number) => (n === 1 ? "U playoff ide prva" : `U playoff idu prvih ${n}`);
const kolaOf = (ns: number[]) => (ns.length === 1 ? `Kola ${ns[0]}` : `Kola ${ns.slice(0, -1).join(", ")} i ${ns[ns.length - 1]}`);

// Glavna's line. With a repasaž the red line above the teams that drop out after the Kolo: "Ispadaju nakon Kola 7 · 6
// ekipa" (the Kolo's drops, a team gone from Glavna among them), and on the computer what comes after it: "Po
// trenutnom poretku. Nakon Kola 8 i 9 ispada po 4." Without a repasaž nobody drops: the navy line under the teams that
// go to the playoff.
export function glavnaLine(stage: Pick<TournamentStage, "repechage" | "glavna" | "kolos" | "drop_line" | "dropping_after" | "from_glavna">): StageLineMark | null {
  if (!stage.repechage) {
    const n = stage.from_glavna;
    return n > 0 && n < stage.glavna.length ? {at: n, label: playoffLabel(n), tone: "navy"} : null;
  }
  const after = stage.dropping_after;
  // the line may close the list: a player's Glavna leaves out the teams under it that didn't pay (§11 B3)
  if (stage.drop_line == null || after == null || stage.drop_line > stage.glavna.length) return null;
  const drops = stage.kolos[after - 1]?.drops ?? stage.glavna.length - stage.drop_line;
  if (!drops) return null;
  // the Kolo played to the end: they are out, whatever a correction may still change ("Ispali", no "Po trenutnom")
  const dropped = !!stage.kolos[after - 1]?.dropped;
  const later = stage.kolos.filter((k) => !k.playoff && k.number > after && (k.drops ?? 0) > 0);
  const notes = dropped ? [] : ["Po trenutnom poretku."];
  if (later.length > 0) {
    const same = later.every((k) => k.drops === later[0].drops);
    notes.push(same ? `Nakon ${kolaOf(later.map((k) => k.number))} ispada ${later.length > 1 ? "po " : ""}${later[0].drops}.` : later.map((k) => `Nakon Kola ${k.number} ispada ${k.drops}.`).join(" "));
  }
  const label = `${dropped ? "Ispali" : "Ispadaju"} nakon Kola ${after} · ${count(drops, NOUN.ekipa)}`;
  return {at: stage.drop_line, label, ...(notes.length > 0 && {note: notes.join(" ")}), tone: "red"};
}

// Repasaž's navy line under the teams that go to the playoff
export function repasazLine(stage: Pick<TournamentStage, "repasaz" | "playoff_line">): StageLineMark | null {
  const n = stage.playoff_line;
  return n > 0 && n < stage.repasaz.length ? {at: n, label: playoffLabel(n), tone: "navy"} : null;
}

// Kako se računa's sentence about the stages
export function stageRuleText(stage: Pick<TournamentStage, "repechage" | "swiss_kolos" | "from_glavna">, playoffSize: number): string {
  if (!stage.repechage) return `Nakon Kola ${stage.swiss_kolos} u playoff ${playoffSize} idu prvih ${playoffSize}.`;
  const fromRepasaz = Math.max(0, playoffSize - stage.from_glavna);
  return `Od 2. kola nakon svakog kola zadnji iz Glavne ispadaju. U playoff ${playoffSize} idu ${stage.from_glavna} iz Glavne i ${fromRepasaz} iz Repasaža.`;
}

// ---------- Prijave (FD5, FD6) ----------

// The Repasaž switch of a team: on (in Repasaž), whether it can be changed now, and why not
export function repechageToggle(x: TournamentStageTeam | undefined): {on: boolean; enabled: boolean; locked: boolean; title: string} {
  if (!x || x.repechage === "off") {
    const title =
      x?.stage === "gone"
        ? "Ekipa je otišla s turnira."
        : x?.stage === "dropped"
          ? "Repasaž se više ne uključuje."
          : "Repasaž se uključuje kad ekipa ispadne iz Glavne, kad svi stolovi kola završe.";
    return {on: false, enabled: false, locked: false, title};
  }
  if (x.repechage === "locked") return {on: true, enabled: false, locked: true, title: `Repasaž je zaključan: ekipa igra u Repasažu od Kola ${x.from}. Iz turnira izlazi s Otišli.`};
  const on = x.stage === "repasaz";
  return {on, enabled: true, locked: false, title: on ? `Ekipa igra u Repasažu od Kola ${x.from}. Isključi dok to kolo nije objavljeno.` : "Uključi kad ekipa plati repasaž: igra od sljedećeg kola."};
}

// Prijave's note while a repasaž can be switched on (FD5)
export function repechageNote(stage: Pick<TournamentStage, "repechage_fee" | "swiss_kolos">, next: number): string {
  const fee = stage.repechage_fee > 0 ? ` (${stage.repechage_fee} € po ekipi)` : "";
  const plays = next > stage.swiss_kolos ? "ulazi u poredak Repasaža za playoff" : `igra od Kola ${next}`;
  return `Repasaž${fee} uključi kad ekipa plati. Prekidač radi tek kad ekipa ispadne iz Glavne, a ekipa ${plays}. Kad se objavi kolo u kojem igra u Repasažu, prekidač se zaključa.`;
}

// Prijave's side card once a Swiss Kolo from the 2nd is played to the end and the next one isn't published (FD6):
// "Kolo 7 je gotovo", how many dropped out after it, how many of them have their repasaž on, and how many teams are
// out without one in all
export function repechageSummary(stage: Pick<TournamentStage, "repechage" | "swiss_kolos" | "kolos" | "teams">, published: number): {kolo: number; dropped: number; paid: number; unpaid: number} | null {
  const k = stage.kolos[published - 1];
  if (!stage.repechage || !k || k.playoff || published < 2 || !k.dropped) return null;
  return {
    kolo: published,
    dropped: k.drops ?? 0,
    paid: stage.teams.filter((x) => x.stage === "repasaz" && x.from === published + 1).length,
    unpaid: stage.teams.filter(unpaidTeam).length,
  };
}

// ---------- the players (FP1–FP5, DECISIONS 170) ----------

// Početna's pills (FP1–FP4): Glavna and Repasaž (Poredak without a repasaž), then the published Kolos by their name
// (Kolo 1 … 1/4 finala, Finale). Keys: 0 Glavna or Poredak, -1 Repasaž, n Kolo n.
export const GLAVNA_PILL = 0;
export const REPASAZ_PILL = -1;

export function homePills(stage: Pick<TournamentStage, "repechage" | "kolos">, published: number[], live: number | null): {key: number; label: string; live?: boolean}[] {
  return [
    {key: GLAVNA_PILL, label: stage.repechage ? "Glavna" : "Poredak"},
    ...(stage.repechage ? [{key: REPASAZ_PILL, label: "Repasaž"}] : []),
    ...published.map((n) => ({key: n, label: stage.kolos[n - 1]?.name ?? `Kolo ${n}`, live: n === live})),
  ];
}

// Which pill opens (§11 B2): in the Swiss Kolos the standings the team is in (Repasaž for a team in it or out of
// Glavna once its Kolo is over, else Glavna); once the playoff is out its round being played, else its latest
export function homeOpenPill(stage: Pick<TournamentStage, "repechage" | "kolos" | "teams">, published: number[], live: number | null, teamId: number | null): number {
  const last = published[published.length - 1];
  if (last != null && stage.kolos[last - 1]?.playoff) return live != null && published.includes(live) ? live : last;
  const x = teamId == null ? undefined : stage.teams.find((t) => t.team_id === teamId);
  return stage.repechage && (x?.stage === "repasaz" || (x?.stage === "dropped" && x.final)) ? REPASAZ_PILL : GLAVNA_PILL;
}

// The blue card's line beside STOL n (FP1, FP2, FP4): "Kolo 5/9 · Glavna", "Kolo 6/9 · Repasaž", a playoff table's name
// and games ("1/4 finala · do 2 pobjede", "Za 3. mjesto · 1 partija"); without a repasaž "Kolo 5/9"
export function stageTableLabel(
  stage: Pick<TournamentStage, "repechage" | "swiss_kolos" | "teams">,
  kolo: number,
  teamId: number,
  playoff: {name: string; best_of: number} | null | undefined,
): string {
  if (playoff) return `${playoff.name} · ${gamesLabel(playoff.best_of)}`;
  const base = `Kolo ${kolo}/${stage.swiss_kolos}`;
  if (!stage.repechage) return base;
  const x = stage.teams.find((t) => t.team_id === teamId);
  return `${base} · ${x?.stage === "repasaz" && x.from != null && x.from <= kolo ? "Repasaž" : "Glavna"}`;
}

// "Ispali iz Glavne" (FP3): the card of a team out of Glavna that hasn't paid for Repasaž, until the playoff is out:
// its place in Glavna when it dropped (the server's `place`, none when the standings are of a later Kolo), its wins and
// point difference (totals). The note says the price and what paying gives; after the last Swiss Kolo it only enters Repasaž's
// standings for the playoff.
export function droppedCard(
  stage: Pick<TournamentStage, "repechage" | "repechage_fee" | "swiss_kolos" | "teams" | "playoff_started">,
  teamId: number,
  totals: {wins: number; point_difference: number} | null,
): {after: number; sub: string; fee: string; note: string} | null {
  const x = stage.teams.find((t) => t.team_id === teamId);
  // a team under the line of the Kolo still played is only dropping by the standings now: no card until it is over
  if (!stage.repechage || stage.playoff_started || x?.stage !== "dropped" || !x.final || x.after == null) return null;
  const place = x.place ?? 0;
  const record = totals ? `${count(totals.wins, NOUN.pobjeda)}, ${signed(totals.point_difference)}` : null;
  const sub = [place > 0 ? `${place}. mjesto nakon Kola ${x.after}` : `Nakon Kola ${x.after}`, record].filter(Boolean).join(" · ");
  const last = x.after >= stage.swiss_kolos;
  const note = last
    ? "Platite organizatoru prije playoffa i ulazite u poredak Repasaža za playoff, s pobjedama i razlikom iz Glavne."
    : "Platite organizatoru i igrate dalje u Repasažu, s pobjedama i razlikom iz Glavne. Možete i kasnije, prije bilo kojeg kola.";
  return {after: x.after, sub, fee: stage.repechage_fee > 0 ? `${stage.repechage_fee} € po ekipi` : "besplatan", note};
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

// The team has nothing left to play (Kraj turnira) once the playoff is out: it isn't in it, lost a match in it (the
// 1/2 finala's losers still play for 3rd place), or its table of the last round is over
export function stagedTeamDone(stage: Pick<TournamentStage, "playoff_started" | "kolo_count" | "kolos" | "teams">, kolos: PlayoffKolo[], teamId: number): boolean {
  if (!stage.playoff_started) return false;
  const x = stage.teams.find((t) => t.team_id === teamId);
  if (!x || x.seed == null) return true;
  const last = lastMatch(stage, kolos, teamId);
  if (!last || !last.over) return false;
  if (last.kolo >= stage.kolo_count) return true;
  // the 1/2 finala's loser plays for 3rd place when the last round has that match
  const semi = last.kolo === stage.kolo_count - 1 && stage.kolos[stage.kolo_count - 1]?.third_best_of != null;
  return !last.won && !semi;
}

type PlayoffKolo = {number: number; published: boolean; tables: {team1_id: number; team2_id: number; team1_wins: number; team2_wins: number; open: boolean; playoff?: {name: string; best_of: number} | null}[]};

// the team's latest playoff match: its Kolo, its name, whether it is over and won
function lastMatch(stage: Pick<TournamentStage, "kolos">, kolos: PlayoffKolo[], teamId: number) {
  const mine = kolos
    .filter((k) => k.published && stage.kolos[k.number - 1]?.playoff)
    .flatMap((k) => k.tables.filter((t) => t.team1_id === teamId || t.team2_id === teamId).map((t) => ({kolo: k.number, t})))
    .sort((a, b) => b.kolo - a.kolo)[0];
  if (!mine) return null;
  const [w, l] = mine.t.team1_id === teamId ? [mine.t.team1_wins, mine.t.team2_wins] : [mine.t.team2_wins, mine.t.team1_wins];
  return {kolo: mine.kolo, name: mine.t.playoff?.name ?? stage.kolos[mine.kolo - 1]?.name ?? "", over: !mine.t.open, won: w > l};
}

// Between the team's tables (Turnir · čekanje stola): what the card says of the Kolo to come. A Swiss Kolo "Kolo 3/4 ·
// Repasaž"; the playoff before it is out "Playoff uskoro" (who is in it is known once the organizer publishes it, after
// the late repasaže); in the playoff its next round, for a 1/2 finala's loser "Za 3. mjesto". null without stages.
export function stagedNext(
  stage: Pick<TournamentStage, "repechage" | "swiss_kolos" | "teams" | "kolos" | "playoff_started"> | null | undefined,
  kolos: PlayoffKolo[],
  teamId: number,
  next: number,
): {kolo: string; big: string; line?: string} | null {
  const k = stage?.kolos[next - 1];
  if (!stage || !k) return null;
  if (!k.playoff) return {kolo: stageTableLabel(stage, next, teamId, null), big: `Kolo ${next} uskoro`};
  if (!stage.playoff_started) return {kolo: k.name, big: "Playoff uskoro", line: "Playoff se slaže iz Glavne i Repasaža. Ako ste u njemu, ovdje vidite svoj stol."};
  const last = lastMatch(stage, kolos, teamId);
  const name = k.third_best_of != null && last && last.over && !last.won ? "Za 3. mjesto" : k.name;
  return {kolo: name, big: `${name} uskoro`};
}

// The tournament page's Tvoja ekipa between the team's tables, for Švicarac + playoff, as Početna's card says it
// (DECISIONS 174): out of Glavna without a repasaž its place and the price; done how far it came; otherwise its table
// of the Kolo being played (live) and what comes next. leave: Odlazimo only in the Swiss and not out of Glavna (§11 B1,
// DECISIONS 170).
export function stagedWaiting(
  stage: Pick<TournamentStage, "repechage" | "repechage_fee" | "swiss_kolos" | "teams" | "kolos" | "playoff_started" | "kolo_count" | "final_places">,
  kolos: PlayoffKolo[],
  teamId: number,
  live: number,
  totals: {wins: number; point_difference: number} | null,
): {text: string; leave: boolean} {
  const dropped = droppedCard(stage, teamId, totals);
  if (dropped) return {text: `Ispali ste iz Glavne · ${dropped.sub}. Repasaž je ${dropped.fee}. ${dropped.note}`, leave: false};
  if (stagedTeamDone(stage, kolos, teamId)) return {text: `${stagedEndTitle(stage, kolos, teamId)}. Turnir završava kad svi stolovi završe.`, leave: false};
  const played = `Vaš stol ${inKolo(stage.kolos[live - 1]?.name ?? `Kolo ${live}`)} je odigran.`;
  const next = stagedNext(stage, kolos, teamId, live + 1);
  return {text: next ? `${played} ${next.big}: kreće kad svi stolovi završe.` : played, leave: !stage.playoff_started};
}

// The tournament page's Tvoja ekipa between the tables, for any tournament: a plain Švicarac its Kolo played and
// Odlazimo; a Švicarac + playoff as Početna (stagedWaiting), quiet and without Odlazimo until its stages are read
// (DECISIONS 174). results.my_team_id is the viewer's team when the results know it.
export function waitingWords(
  t: {format: TournamentFormat; live_kolo: number | null; me: {team_id: number} | null},
  results: Pick<TournamentResults, "stage" | "kolos" | "standings" | "my_team_id"> | null | undefined,
): {text: string; leave: boolean} {
  const kolo = t.live_kolo;
  const quiet = "Sljedeće kolo uskoro: stol će se pojaviti ovdje.";
  if (t.format !== "SWISS_PLAYOFF") return {text: kolo ? `Vaš stol u Kolu ${kolo} je odigran. Sljedeće kolo kreće kad svi stolovi završe.` : quiet, leave: true};
  const stage = results?.stage;
  if (!stage || !results || !kolo || !t.me) return {text: quiet, leave: false};
  const teamId = results.my_team_id ?? t.me.team_id;
  const row = stage.glavna.find((r) => r.team_id === teamId) ?? results.standings.find((r) => r.team_id === teamId) ?? null;
  return stagedWaiting(stage, results.kolos, teamId, kolo, row && {wins: row.wins, point_difference: row.point_difference});
}

// Isključeni ste: the Kolos that stay in the standings, the Swiss ones before the Kolo the team was excluded in (a
// playoff round's are not in them, DECISIONS 174); null when none
export function excludedStays(kolo: number | null, swissKolos: number): string | null {
  const played = Math.min((kolo ?? 1) - 1, swissKolos);
  if (played <= 0) return null;
  return played === 1 ? "Kolo 1 ostaje u poretku." : `Kola 1${played > 2 ? `–${played}` : " i 2"} ostaju u poretku.`;
}

// Kraj turnira's title for a team of Švicarac + playoff (§11 D): its final place once the final is played, else how far
// it came: "Ispali u 1/4 finala", the last round's places, "Niste u playoffu"
export function stagedEndTitle(stage: Pick<TournamentStage, "kolos" | "teams" | "final_places">, kolos: PlayoffKolo[], teamId: number): string {
  const place = stage.final_places?.indexOf(teamId) ?? -1;
  if (place >= 0) return `${place + 1}. mjesto`;
  const last = lastMatch(stage, kolos, teamId);
  if (!last) return "Niste u playoffu";
  if (last.name === "Finale") return last.won ? "1. mjesto" : "2. mjesto";
  if (last.name === "Za 3. mjesto") return last.won ? "3. mjesto" : "4. mjesto";
  return `Ispali u ${last.name}`;
}
