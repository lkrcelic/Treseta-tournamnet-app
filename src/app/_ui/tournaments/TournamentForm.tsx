"use client";

import {AdminTournament, TournamentRequest} from "@/app/_interfaces/tournament";
import {isIsoDate, isSafeUrl} from "@/app/_lib/nights";
import {tournamentTimesErrors} from "@/app/_lib/tournamentDay";
import {GAME_MINUTES_ERROR, GAME_MINUTES_MAX, GAME_MINUTES_MIN} from "@/app/_lib/gameTime";
import {isValidPhone, phoneInput, PHONE_ERROR} from "@/app/_lib/phone";
import {formatSmokingTables, parseSmokingTables, SMOKING_TABLES_ERROR} from "@/app/_lib/ui/smoking";
import useAuthStore from "@/app/_store/authStore";
import {color, font, tint} from "@/app/_styles/tokens";
import {LocationPicker} from "@/app/_ui/locations/LocationPicker";
import {NightLocation} from "@/app/_lib/nights";
import {buttonBase, Field, mergeSx, Segmented, TextField, TextInput, TimeField} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import {Box, SxProps, Theme} from "@mui/material";
import React, {useEffect, useMemo, useState} from "react";
import {GAME_MINUTES_DEFAULT} from "@/app/_lib/gameTime";
import {gameLengthNote, matchEndNote} from "@/app/_lib/tournaments";
import type {MatchEnd} from "@/app/_lib/game/scoring";

// Novi turnir and Upravljanje turnirom · Podaci (desktop and phone): one form for the whole tournament. Every field
// as it is typed, the checks before anything is sent, and the request the server takes.

export type PrizeDraft = {prize: string; description: string};

export type TournamentDraft = {
  name: string;
  date: string;
  gathering: string;
  start: string;
  // from Lokacije (null: not picked)
  place: NightLocation | null;
  rounds: string;
  matches: 1 | 2;
  declarations: boolean;
  // Igra se do
  target: 41 | 51;
  // Kraj partije: "s ovim dosta" or "na prolaz"
  matchEnd: MatchEnd;
  // "" = no limit
  maxTeams: string;
  fee: string;
  rulesUrl: string;
  prizes: PrizeDraft[];
  // Telefon organizatora (required)
  phone: string;
  // Pušački stolovi as typed ("1, 2", "1-4"; "" = none)
  smokingTables: string;
  // Vrijeme partije · min
  gameMinutes: string;
  // Iduća kola: published by themselves (Automatski) or after the admin's Objavi (Ručno)
  autoPublish: boolean;
  openSignups: boolean;
  // Broj prijava: Skriven = players don't see how many teams signed up (DECISIONS #93)
  hideEntries: boolean;
};

// Bela pravila igre v1.5 (Macaklin Social Club), the rules every new tournament starts with
export const DEFAULT_RULES_URL = "https://drive.google.com/file/d/1yDwq44QO8lvoZQ7f2Zjqamwt2N7nWU8v/view";

export const EMPTY_TOURNAMENT: TournamentDraft = {
  name: "",
  date: "",
  gathering: "09:30",
  start: "10:00",
  place: null,
  rounds: "9",
  matches: 2,
  declarations: true,
  target: 41,
  matchEnd: "S_OVIM_DOSTA",
  maxTeams: "",
  fee: "0",
  rulesUrl: DEFAULT_RULES_URL,
  prizes: [{prize: "", description: ""}],
  phone: "",
  smokingTables: "",
  gameMinutes: String(GAME_MINUTES_DEFAULT),
  autoPublish: false,
  openSignups: false,
  hideEntries: false,
};

type Source = Pick<
  AdminTournament,
  | "name"
  | "date"
  | "gathering_time"
  | "start_time"
  | "location"
  | "rounds"
  | "matches_per_round"
  | "declarations"
  | "score_threshold"
  | "match_end"
  | "max_teams"
  | "entry_fee"
  | "rules_url"
  | "prizes"
  | "organizer_phone"
  | "smoking_tables"
  | "game_minutes"
  | "auto_publish"
  | "open_signups"
  | "hide_entries"
>;

export function draftOf(t: Source): TournamentDraft {
  return {
    name: t.name,
    date: t.date,
    gathering: t.gathering_time ?? "",
    start: t.start_time ?? "",
    place: t.location.id != null && t.location.name ? {id: t.location.id, name: t.location.name, address: t.location.address, url: t.location.url} : null,
    rounds: String(t.rounds),
    matches: t.matches_per_round === 1 ? 1 : 2,
    declarations: t.declarations,
    target: t.score_threshold === 51 ? 51 : 41,
    matchEnd: t.match_end === "NA_PROLAZ" ? "NA_PROLAZ" : "S_OVIM_DOSTA",
    maxTeams: t.max_teams == null ? "" : String(t.max_teams),
    fee: String(t.entry_fee),
    rulesUrl: t.rules_url ?? "",
    prizes: t.prizes.length ? t.prizes.map((p) => ({prize: p.prize, description: p.description})) : [{prize: "", description: ""}],
    phone: t.organizer_phone ?? "",
    smokingTables: formatSmokingTables(t.smoking_tables),
    gameMinutes: String(t.game_minutes),
    autoPublish: t.auto_publish,
    openSignups: t.open_signups,
    hideEntries: t.hide_entries,
  };
}

// Kopiraj turnir: everything but the date, the sign-ups and the prizes
export function copyOf(t: Source): TournamentDraft {
  return {...draftOf(t), date: "", prizes: [{prize: "", description: ""}]};
}

const wholeNumber = (v: string) => /^\d+$/.test(v.trim());

export type FormErrors = Partial<
  Record<"name" | "date" | "gathering" | "start" | "rounds" | "maxTeams" | "fee" | "rulesUrl" | "prizes" | "phone" | "smokingTables" | "gameMinutes", string>
>;

export const PHONE_REQUIRED = "Upiši telefon organizatora. Igrači ga zovu ako kasne.";

// What is wrong, field by field (the server checks the same and says it in the same words)
export function draftErrors(d: TournamentDraft): FormErrors {
  const e: FormErrors = {};
  if (!d.name.trim()) e.name = "Upiši naziv turnira.";
  if (!d.date) e.date = "Odaberi datum turnira.";
  else if (!isIsoDate(d.date)) e.date = "Datum nije ispravan.";
  const times = tournamentTimesErrors(d.gathering, d.start);
  if (times.gathering) e.gathering = times.gathering;
  if (times.start) e.start = times.start;
  if (!wholeNumber(d.rounds) || Number(d.rounds) < 1 || Number(d.rounds) > 20) e.rounds = "Turnir ima od 1 do 20 kola.";
  if (d.maxTeams.trim() && (!wholeNumber(d.maxTeams) || Number(d.maxTeams) < 2)) e.maxTeams = "Najmanje dvije ekipe, ili ostavi prazno.";
  if (!wholeNumber(d.fee || "0") || Number(d.fee || "0") > 999) e.fee = "Kotizacija je od 0 do 999 €.";
  if (d.rulesUrl.trim() && !isSafeUrl(d.rulesUrl)) e.rulesUrl = "Link mora počinjati s https://.";
  if (d.prizes.some((p) => !p.prize.trim() && p.description.trim())) e.prizes = "Upiši nagradu za svako mjesto ili makni redak.";
  if (!d.phone.trim()) e.phone = PHONE_REQUIRED;
  else if (!isValidPhone(d.phone)) e.phone = PHONE_ERROR;
  if (parseSmokingTables(d.smokingTables) == null) e.smokingTables = SMOKING_TABLES_ERROR;
  if (!wholeNumber(d.gameMinutes) || Number(d.gameMinutes) < GAME_MINUTES_MIN || Number(d.gameMinutes) > GAME_MINUTES_MAX) e.gameMinutes = GAME_MINUTES_ERROR;
  return e;
}

// The request: empty fields as null, the prize rows left empty dropped
export function draftPayload(d: TournamentDraft): TournamentRequest {
  const text = (v: string) => (v.trim() ? v.trim() : null);
  return {
    name: d.name.trim(),
    date: d.date,
    gathering_time: text(d.gathering),
    start_time: text(d.start),
    location_id: d.place?.id ?? null,
    rounds: Number(d.rounds),
    matches_per_round: d.matches,
    declarations: d.declarations,
    score_threshold: d.target,
    match_end: d.matchEnd,
    max_teams: d.maxTeams.trim() ? Number(d.maxTeams) : null,
    entry_fee: Number(d.fee || "0"),
    rules_url: text(d.rulesUrl),
    prizes: d.prizes.filter((p) => p.prize.trim()).map((p) => ({prize: p.prize.trim(), description: p.description.trim()})),
    game_minutes: Number(d.gameMinutes),
    auto_publish: d.autoPublish,
    open_signups: d.openSignups,
    hide_entries: d.hideEntries,
    organizer_phone: text(d.phone),
    smoking_tables: parseSmokingTables(d.smokingTables) ?? [],
  };
}

// Novi turnir: the admin's own phone is filled in (Telefon organizatora), once, if they have one on their profile
export function useOwnPhone(form: TournamentFormState) {
  const meId = useAuthStore((s) => s.user?.id ?? null);
  useEffect(() => {
    if (meId == null) return;
    let cancelled = false;
    fetch(`/api/players/${meId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p: {phone?: string | null} | null) => {
        if (!cancelled && p?.phone) form.setDraft((d) => (d.phone ? d : {...d, phone: p.phone!}));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);
}

// "2 zadnje prijavljene ekipe idu na listu čekanja." (a lower limit before the start)
export function loweredLimitNote(n: number): string {
  if (n % 10 === 1 && n % 100 !== 11) return `${n} zadnja prijavljena ekipa ide na listu čekanja.`;
  if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return `${n} zadnje prijavljene ekipe idu na listu čekanja.`;
  return `${n} zadnjih prijavljenih ekipa ide na listu čekanja.`;
}

// The form's state: the draft, what changed since `base`, and the errors. rebase: the tournament as saved becomes what
// the form compares with
export function useTournamentForm(initial: TournamentDraft) {
  const [base, setBase] = useState<TournamentDraft>(initial);
  const [draft, setDraft] = useState<TournamentDraft>(initial);
  const [touched, setTouched] = useState(false);
  const rebase = (next: TournamentDraft) => {
    setBase(next);
    setDraft(next);
  };
  const set = <K extends keyof TournamentDraft>(k: K, v: TournamentDraft[K]) => {
    setDraft((p) => ({...p, [k]: v}));
    setTouched(true);
  };
  const errors = useMemo(() => draftErrors(draft), [draft]);
  const dirty = JSON.stringify(draftPayload(draft)) !== JSON.stringify(draftPayload(base));
  return {draft, setDraft, set, errors, valid: Object.keys(errors).length === 0, dirty, touched, reset: () => setDraft(base), rebase};
}

export type TournamentFormState = ReturnType<typeof useTournamentForm>;

// What can't change once the tournament started (the server refuses it too): the date. finished: it is over (the note
// says so)
export type FormLocks = {started: boolean; registered: number; finished?: boolean};

function SectionTitle({children}: {children: React.ReactNode}) {
  return (
    <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 20, fontWeight: 800, color: color.ink}}>
      {children}
    </Box>
  );
}

const rule = {height: "1px", background: color.line, border: 0, m: "4px 0"} as const;

// The two-choice fields (Partija po kolu 1 · 2)
function Choice<K extends string | number>({label, value, items, onChange, disabled}: {label: string; value: K; items: {key: K; label: string}[]; onChange: (k: K) => void; disabled?: boolean}) {
  return (
    <Box sx={{display: "flex", flexDirection: "column", gap: "6px", minWidth: 0, opacity: disabled ? 0.55 : 1, pointerEvents: disabled ? "none" : "auto"}}>
      <Box component="span" sx={{fontSize: 14, fontWeight: 600, color: color.ink2, pl: "4px"}}>
        {label}
      </Box>
      <Segmented<K> items={items} value={value} onChange={onChange} label={label} variant="track" size={46} asTabs={false} />
    </Box>
  );
}

// The prizes: one row per place (1., 2., …), with Dodaj nagradu
function PrizeRows({prizes, onChange, compact}: {prizes: PrizeDraft[]; onChange: (p: PrizeDraft[]) => void; compact: boolean}) {
  const setRow = (i: number, k: keyof PrizeDraft, v: string) => onChange(prizes.map((p, j) => (j === i ? {...p, [k]: v} : p)));
  return (
    <Box sx={{display: "flex", flexDirection: "column", gap: "8px"}}>
      {prizes.map((p, i) => (
        <Box
          key={i}
          sx={{display: "grid", gridTemplateColumns: compact ? "36px minmax(0,1fr) 40px" : "36px minmax(0,0.8fr) minmax(0,1.2fr) 40px", gap: "8px", alignItems: "center"}}
        >
          <Box
            component="span"
            aria-hidden
            sx={{width: 36, height: 36, borderRadius: "10px", background: i < 3 ? color.medalBg[i] : color.lineFill, color: i < 3 ? color.medal[i] : color.muted, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", ...(compact && {gridRow: "span 2"})}}
          >
            {i + 1}
          </Box>
          <TextInput soft aria-label={`${i + 1}. mjesto · nagrada`} placeholder="npr. 300 €" maxLength={100} value={p.prize} onChange={(e) => setRow(i, "prize", e.target.value)} sx={{height: 48}} />
          {!compact && (
            <TextInput soft aria-label={`${i + 1}. mjesto · opis`} placeholder="npr. Pehar i medalje" maxLength={200} value={p.description} onChange={(e) => setRow(i, "description", e.target.value)} sx={{height: 48}} />
          )}
          <Box
            component="button"
            type="button"
            onClick={() => onChange(prizes.filter((_, j) => j !== i))}
            aria-label={`Makni nagradu za ${i + 1}. mjesto`}
            sx={{...buttonBase, width: 40, height: 40, borderRadius: "12px", color: color.faint, display: "flex", alignItems: "center", justifyContent: "center", "&:hover": {background: tint.red[10], color: color.red}, ...(compact && {gridRow: "span 2"})}}
          >
            <DeleteRoundedIcon sx={{fontSize: 20}} />
          </Box>
          {compact && (
            <TextInput soft aria-label={`${i + 1}. mjesto · opis`} placeholder="npr. Pehar i medalje" maxLength={200} value={p.description} onChange={(e) => setRow(i, "description", e.target.value)} sx={{height: 48}} />
          )}
        </Box>
      ))}
      <Box
        component="button"
        type="button"
        onClick={() => onChange([...prizes, {prize: "", description: ""}])}
        sx={{...buttonBase, alignSelf: "flex-start", height: 42, display: "flex", alignItems: "center", gap: "6px", px: "12px", borderRadius: "12px", color: color.navy, fontSize: 14, fontWeight: 700, "&:hover": {background: color.paper}, "& svg": {fontSize: 20}}}
      >
        <AddRoundedIcon aria-hidden />
        Dodaj nagradu
      </Box>
    </Box>
  );
}

// The whole form. compact: the phone's one column. locks: a started tournament keeps its date and format.
export function TournamentFields({form, locks, compact = false, sx}: {form: TournamentFormState; locks?: FormLocks; compact?: boolean; sx?: SxProps<Theme>}) {
  const {draft: d, set, errors} = form;
  const started = locks?.started ?? false;
  const input = {height: 52} as const;
  const lowered = !started && locks && d.maxTeams.trim() && Number(d.maxTeams) < locks.registered ? locks.registered - Number(d.maxTeams) : 0;
  const dateLocked = locks?.finished ? "Datum se ne mijenja nakon završetka turnira." : "Turnir je počeo: datum se ne mijenja.";
  const columns = (n: number) => ({display: "grid", gridTemplateColumns: compact ? "minmax(0,1fr)" : `repeat(${n}, minmax(0,1fr))`, gap: "14px"});
  return (
    <Box sx={mergeSx({display: "flex", flexDirection: "column", gap: "16px"}, sx)}>
      <SectionTitle>Osnovno</SectionTitle>
      <TextField label="Naziv turnira" placeholder="npr. Jesenski turnir" maxLength={100} value={d.name} onChange={(e) => set("name", e.target.value)} soft inputSx={input} error={form.touched ? errors.name : undefined} />
      <Box sx={columns(3)}>
        <Field label="Datum" error={form.touched ? errors.date : started ? dateLocked : undefined} errorSx={started ? {color: color.muted} : undefined}>
          {(a11y) => <TextInput {...a11y} type="date" soft value={d.date} disabled={started} onChange={(e) => set("date", e.target.value)} sx={input} />}
        </Field>
        <TimeField label="Okupljanje" value={d.gathering} onChange={(v) => set("gathering", v)} clearLabel="Ukloni vrijeme okupljanja" soft inputSx={input} error={form.touched ? errors.gathering : undefined} />
        <TimeField label="Početak" value={d.start} onChange={(v) => set("start", v)} clearLabel="Ukloni početak" soft inputSx={input} error={form.touched ? errors.start : undefined} />
      </Box>

      <Box component="hr" sx={rule} />
      <SectionTitle>Mjesto</SectionTitle>
      <LocationPicker value={d.place} onChange={(p) => set("place", p)} />
      <Field label="Telefon organizatora *" error={form.touched ? errors.phone : undefined}>
        {(a11y) => (
          <TextInput
            {...a11y}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+385 91 234 5678"
            maxLength={30}
            soft
            value={d.phone}
            onChange={(e) => set("phone", phoneInput(e.target.value))}
            sx={input}
          />
        )}
      </Field>
      <Box sx={{mt: "-8px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        Obavezno. Igrači ga vide na stranici turnira (Nazovi · WhatsApp) i javljaju se ako kasne.
      </Box>
      <TextField
        label="Pušački stolovi"
        placeholder="npr. 1, 2 ili 1-4"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={200}
        value={d.smokingTables}
        onChange={(e) => set("smokingTables", e.target.value)}
        soft
        inputSx={input}
        error={errors.smokingTables}
      />
      <Box sx={{mt: "-8px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        Stolovi u prostoru gdje se smije pušiti. U svakom kolu za njih sjedaju mečevi s najviše pušača; broji se samo ovaj
        turnir. Prazno = nema pušačkih stolova.
      </Box>

      <Box component="hr" sx={rule} />
      <SectionTitle>Format i prijave</SectionTitle>
      <Box sx={columns(4)}>
        <TextField label="Broj kola" type="number" inputMode="numeric" min={1} max={20} value={d.rounds} onChange={(e) => set("rounds", e.target.value)} soft inputSx={input} error={errors.rounds} />
        <Choice<1 | 2> label="Partija po kolu" value={d.matches} items={[{key: 1, label: "1"}, {key: 2, label: "2"}]} onChange={(v) => set("matches", v)} />
        <Choice<"da" | "ne"> label="Zvanja" value={d.declarations ? "da" : "ne"} items={[{key: "da", label: "Da"}, {key: "ne", label: "Ne"}]} onChange={(v) => set("declarations", v === "da")} />
        <Choice<41 | 51> label="Igra se do" value={d.target} items={[{key: 41, label: "41"}, {key: 51, label: "51"}]} onChange={(v) => set("target", v)} />
      </Box>
      <Box sx={columns(2)}>
        <Choice<MatchEnd>
          label="Kraj partije"
          value={d.matchEnd}
          items={[{key: "S_OVIM_DOSTA", label: "S ovim dosta"}, {key: "NA_PROLAZ", label: "Na prolaz"}]}
          onChange={(v) => set("matchEnd", v)}
        />
      </Box>
      <Box aria-live="polite" sx={{mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        {matchEndNote(d.matchEnd)}
      </Box>
      <Box aria-live="polite" sx={{mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        {gameLengthNote(d.target, d.declarations)}
      </Box>
      <Box sx={columns(3)}>
        <Field label="Vrijeme partije · min" error={errors.gameMinutes}>
          {(a11y) => (
            <TextInput {...a11y} type="number" inputMode="numeric" min={GAME_MINUTES_MIN} max={GAME_MINUTES_MAX} soft value={d.gameMinutes} onChange={(e) => set("gameMinutes", e.target.value)} sx={input} />
          )}
        </Field>
        <Field label="Najveći broj ekipa" error={errors.maxTeams ?? (lowered ? loweredLimitNote(lowered) : undefined)}>
          {(a11y) => (
            <TextInput {...a11y} type="number" inputMode="numeric" min={2} placeholder="Bez ograničenja" soft value={d.maxTeams} onChange={(e) => set("maxTeams", e.target.value)} sx={input} />
          )}
        </Field>
        <Field label="Kotizacija po igraču · €" error={errors.fee}>
          {(a11y) => <TextInput {...a11y} type="number" inputMode="numeric" min={0} max={999} soft value={d.fee} onChange={(e) => set("fee", e.target.value)} sx={input} />}
        </Field>
      </Box>
      <Box sx={{mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        Vrijeme partije teče od početka partije; kad istekne, vrijedi upisani rezultat. Prazan broj ekipa = bez ograničenja; kad je turnir pun, ekipe idu na listu čekanja.
        Kotizacija 0 € = igrači vide „Bez stresa, bez obveza”.
      </Box>
      <Choice<"auto" | "rucno">
        label="Iduća kola"
        value={d.autoPublish ? "auto" : "rucno"}
        items={[{key: "rucno", label: "Objavljujem ja"}, {key: "auto", label: "Automatski"}]}
        onChange={(v) => set("autoPublish", v === "auto")}
      />
      <Box sx={{mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        {d.autoPublish
          ? "Kad svi stolovi kola završe, iduće kolo se složi po poretku i odmah objavi, bez skice. Kolo 1 objavljuješ ti."
          : "Kad svi stolovi kola završe, iduće kolo se složi kao skica koju pregledaš i objaviš."}
      </Box>
      <Choice<"pocetak" | "cijeli">
        label="Prijave"
        value={d.openSignups ? "cijeli" : "pocetak"}
        items={[{key: "pocetak", label: "Do početka"}, {key: "cijeli", label: "Cijeli turnir"}]}
        onChange={(v) => set("openSignups", v === "cijeli")}
      />
      <Box sx={{mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        {d.openSignups
          ? "Ekipe se mogu prijaviti i dok turnir traje, sve do zadnjeg kola. Tko se prijavi usred turnira broji se kao prisutan i igra od idućeg kola, a kad je turnir pun čeka na listi čekanja."
          : "U vrijeme početka prijave se zatvaraju i nitko se više ne može prijaviti."}
      </Box>
      <Choice<"vidljiv" | "skriven">
        label="Broj prijava"
        value={d.hideEntries ? "skriven" : "vidljiv"}
        items={[{key: "vidljiv", label: "Vidljiv"}, {key: "skriven", label: "Skriven"}]}
        onChange={(v) => set("hideEntries", v === "skriven")}
      />
      <Box sx={{mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
        {d.hideEntries
          ? "Do 1. kola igrači ne vide koliko je ekipa prijavljeno ni popis ekipa. Ekipa preko granice saznaje da je na listi čekanja tek kad se prijavi. Ti i organizator vidite sve u Prijavama."
          : "Igrači vide koliko je ekipa prijavljeno i popis prijavljenih ekipa."}
      </Box>
      <Box>
        <TextField
          label="Link na pravila"
          type="url"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="https://…"
          maxLength={500}
          value={d.rulesUrl}
          onChange={(e) => set("rulesUrl", e.target.value)}
          soft
          inputSx={input}
          error={errors.rulesUrl}
        />
      </Box>

      <Box component="hr" sx={rule} />
      <SectionTitle>Nagrade</SectionTitle>
      <PrizeRows prizes={d.prizes} onChange={(p) => set("prizes", p)} compact={compact} />
      {errors.prizes && (
        <Box role="alert" sx={{pl: "4px", fontSize: 14, fontWeight: 600, color: color.red}}>
          {errors.prizes}
        </Box>
      )}
    </Box>
  );
}
