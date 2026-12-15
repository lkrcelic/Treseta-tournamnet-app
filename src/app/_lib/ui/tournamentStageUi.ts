import type {TournamentStage, TournamentStageKolo, TournamentStageTeam} from "@/app/_interfaces/tournament";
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
  if (stage.drop_line == null || after == null || stage.drop_line >= stage.glavna.length) return null;
  const drops = stage.kolos[after - 1]?.drops ?? stage.glavna.length - stage.drop_line;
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
