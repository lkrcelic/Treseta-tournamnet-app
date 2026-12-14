"use client";

import {
  bestOfLabel,
  BEST_OF_MAX,
  durationSummary,
  eliminationSchedule,
  FORMATS,
  playoffRounds,
  playoffSplit,
  PLAYOFF_SIZES,
  THIRD_PLACE,
  TournamentFormat,
} from "@/app/_lib/tournamentFormat";
import {count, NOUN} from "@/app/_lib/ui/text";
import {PREVIEW_TEAMS_MAX, previewTeams} from "@/app/_lib/ui/formatDraft";
import {chanceLabel, repechagePlayoffChances} from "@/app/_lib/repechageChances";
import {color, font, shadow} from "@/app/_styles/tokens";
import {buttonBase, Field, Segmented, Stepper, TextInput} from "@/app/_ui/sp";
import {tabular} from "@/app/_ui/sp/base";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import FormatListNumberedRoundedIcon from "@mui/icons-material/FormatListNumberedRounded";
import GridViewRoundedIcon from "@mui/icons-material/GridViewRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import {Box} from "@mui/material";
import React, {useMemo, useState} from "react";
import type {FormErrors, TournamentDraft} from "./TournamentForm";

// Format turnira in Novi turnir and Podaci (DECISIONS 157 and 158, the canvas page Format turnira, FA1 and FA2): the format
// cards, Švicarac + playoff's playoff and repasaž, Trajanje turnira, and the computer's Kako će teći.

export const FORMAT_ICON: Record<TournamentFormat, React.ReactNode> = {
  SWISS: <FormatListNumberedRoundedIcon />,
  SWISS_PLAYOFF: <AccountTreeRoundedIcon />,
  GROUPS_PLAYOFF: <GridViewRoundedIcon />,
  PLAYOFF: <EmojiEventsRoundedIcon />,
};

const hintSx = {mt: "-6px", pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted} as const;

export function Hint({children}: {children: React.ReactNode}) {
  return <Box sx={hintSx}>{children}</Box>;
}

// A field of a few choices on a beige track (Partija po kolu 1 · 2, Zvanja Da · Ne, Ekipa u playoffu). An item may be
// greyed out (Cijeli turnir with a playoff); disabled greys the whole field (a started tournament's format)
export function Choice<K extends string | number>({
  label,
  value,
  items,
  onChange,
  disabled,
}: {
  label: string;
  value: K;
  items: {key: K; label: string; disabled?: boolean}[];
  onChange: (k: K) => void;
  disabled?: boolean;
}) {
  return (
    <Box sx={{display: "flex", flexDirection: "column", gap: "6px", minWidth: 0, opacity: disabled ? 0.55 : 1}}>
      <Box component="span" sx={{fontSize: 14, fontWeight: 600, color: color.ink2, pl: "4px"}}>
        {label}
      </Box>
      <Segmented<K>
        items={disabled ? items.map((i) => ({...i, disabled: true})) : items}
        value={value}
        onChange={onChange}
        label={label}
        variant="track"
        size={46}
        asTabs={false}
      />
    </Box>
  );
}

function SubTitle({icon, children}: {icon: React.ReactNode; children: React.ReactNode}) {
  return (
    <Box component="h3" sx={{m: "4px 0 0", display: "flex", alignItems: "center", gap: "8px", fontSize: 15.5, fontWeight: 700, color: color.ink, "& svg": {fontSize: 20, color: color.navy}}}>
      {icon}
      {children}
    </Box>
  );
}

// The four formats, Grupe + playoff and Playoff as "Uskoro". locked: the tournament started, the format stays
export function FormatCards({value, onChange, locked, compact}: {value: TournamentFormat; onChange: (f: TournamentFormat) => void; locked: boolean; compact: boolean}) {
  return (
    <Box role="radiogroup" aria-label="Format turnira" sx={{display: "grid", gridTemplateColumns: compact ? "repeat(2, minmax(0,1fr))" : "repeat(4, minmax(0,1fr))", gap: "10px"}}>
      {FORMATS.map((f) => {
        const on = f.key === value;
        const off = !f.available || (locked && !on);
        return (
          <Box
            key={f.key}
            component="button"
            type="button"
            role="radio"
            aria-checked={on}
            disabled={off}
            onClick={() => !locked && onChange(f.key)}
            sx={{
              ...buttonBase,
              position: "relative",
              textAlign: "left",
              minWidth: 0,
              p: "14px",
              borderRadius: "18px",
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: "6px",
              background: f.available ? color.white : color.paper2,
              boxShadow: on ? `inset 0 0 0 2px ${color.navy}` : `inset 0 0 0 1.5px ${color.line}`,
              border: f.available ? "none" : `1.5px dashed ${color.border}`,
              color: f.available ? color.ink : color.faint,
              cursor: off || locked ? "default" : "pointer",
              "&:disabled": {opacity: f.available ? 0.55 : 1},
            }}
          >
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 38,
                height: 38,
                borderRadius: "12px",
                background: on ? color.navy : color.lineFill,
                color: on ? color.white : f.available ? color.navy : color.faint,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                "& svg": {fontSize: 22},
              }}
            >
              {FORMAT_ICON[f.key]}
            </Box>
            <Box component="span" sx={{fontSize: 16, fontWeight: 700}}>
              {f.name}
            </Box>
            <Box component="span" sx={{fontSize: 13, lineHeight: 1.4, color: f.available ? color.ink2 : color.faint}}>
              {f.description}
            </Box>
            {/* after the name, so a screen reader says the name first (it sits in the corner all the same) */}
            <Box component="span" sx={{position: "absolute", top: 14, right: 14, display: "flex"}}>
              {!f.available ? (
                <Box component="span" sx={{px: "8px", py: "3px", borderRadius: "8px", background: color.lineFill, fontSize: 12, fontWeight: 700, color: color.muted}}>
                  Uskoro
                </Box>
              ) : on ? (
                <CheckCircleRoundedIcon aria-hidden sx={{fontSize: 24, color: color.navy}} />
              ) : (
                <Box component="span" aria-hidden sx={{width: 22, height: 22, borderRadius: "50%", boxShadow: `inset 0 0 0 1.5px ${color.borderStrong}`}} />
              )}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

// Švicarac + playoff: Ekipa u playoffu, Repasaž with its price, and the games of each playoff round. Once Kolo 1 is out
// the size and the repasaž stay; the games still change
export function PlayoffFields({
  d,
  set,
  errors,
  locked,
  compact,
}: {
  d: TournamentDraft;
  set: <K extends keyof TournamentDraft>(k: K, v: TournamentDraft[K]) => void;
  errors: FormErrors;
  locked: boolean;
  compact: boolean;
}) {
  const columns = (n: number) => ({display: "grid", gridTemplateColumns: compact ? "minmax(0,1fr)" : `repeat(${n}, minmax(0,1fr))`, gap: "14px"});
  const rounds = playoffRounds(d.playoffSize);
  const split = playoffSplit(d.playoffSize);
  const setGames = (i: number, step: number) => set("playoffBestOf", d.playoffBestOf.map((g, j) => (j === i ? g + step : g)));
  // the rounds in the design's order: the first ones, Za 3. mjesto, then the final
  const steppers = [
    ...rounds.slice(0, -1).map((name, i) => ({name, games: d.playoffBestOf[i], change: (s: number) => setGames(i, s)})),
    {name: THIRD_PLACE, games: d.thirdPlaceBestOf, change: (s: number) => set("thirdPlaceBestOf", d.thirdPlaceBestOf + s)},
    {name: rounds[rounds.length - 1], games: d.playoffBestOf[rounds.length - 1], change: (s: number) => setGames(rounds.length - 1, s)},
  ];
  return (
    <>
      <SubTitle icon={<EmojiEventsRoundedIcon />}>Playoff i repasaž</SubTitle>
      <Box sx={columns(3)}>
        <Box sx={{display: "flex", flexDirection: "column", gap: "6px", minWidth: 0}}>
          <Choice<number>
            label="Ekipa u playoffu"
            value={d.playoffSize}
            items={PLAYOFF_SIZES.map((n) => ({key: n, label: String(n)}))}
            onChange={(n) => set("playoffSize", n)}
            disabled={locked}
          />
          <Box sx={{pl: "4px", fontSize: 13, lineHeight: 1.45, color: errors.maxTeams ? color.red : color.muted}}>
            {d.repechage ? `${split.fromA} iz Glavne besplatno, ${split.fromB} iz Repasaža.` : `Prvih ${d.playoffSize} po poretku nakon zadnjeg kola.`}
          </Box>
        </Box>
        <Box sx={{display: "flex", flexDirection: "column", gap: "6px", minWidth: 0}}>
          <Choice<"da" | "ne">
            label="Repasaž"
            value={d.repechage ? "da" : "ne"}
            items={[
              {key: "da", label: "Da"},
              {key: "ne", label: "Ne"},
            ]}
            onChange={(v) => set("repechage", v === "da")}
            disabled={locked}
          />
          <Box sx={{pl: "4px", fontSize: 13, lineHeight: 1.45, color: color.muted}}>
            {d.repechage ? "Od 2. kola zadnji ispadaju iz Glavne; ekipa koja ispadne kupi povratak i igra u Repasažu." : "Nitko ne ispada: svi igraju sva kola."}
          </Box>
        </Box>
        <Field label="Cijena repasaža · € po ekipi" error={errors.repechageFee}>
          {(a11y) => (
            <TextInput
              {...a11y}
              type="number"
              inputMode="numeric"
              min={0}
              max={999}
              soft
              disabled={locked || !d.repechage}
              placeholder={d.repechage ? undefined : "Bez repasaža"}
              value={d.repechage ? d.repechageFee : ""}
              onChange={(e) => set("repechageFee", e.target.value)}
              sx={{height: 52}}
            />
          )}
        </Field>
      </Box>
      {d.repechage && <Hint>Plaća se organizatoru. Uključuješ ga u Prijavama kad ekipa ispadne, jednom po ekipi; u Repasaž se nose pobjede iz Glavne.</Hint>}
      <SubTitle icon={<ReplayRoundedIcon />}>Playoff · broj partija po rundi</SubTitle>
      <Box sx={{display: "grid", gridTemplateColumns: compact ? "repeat(2, minmax(0,1fr))" : `repeat(${steppers.length}, minmax(0,1fr))`, gap: "10px"}}>
        {steppers.map((s) => (
          <Box key={s.name} sx={{display: "flex", flexDirection: "column", gap: "6px", minWidth: 0}}>
            <Stepper label={s.name} value={s.games} onInc={() => s.change(2)} onDec={() => s.change(-2)} canInc={s.games < BEST_OF_MAX} canDec={s.games > 1} />
            <Box component="span" sx={{pl: "4px", fontSize: 13, color: color.muted}}>
              {bestOfLabel(s.games)}
            </Box>
          </Box>
        ))}
      </Box>
      <Hint>
        {errors.playoffBestOf ?? errors.thirdPlaceBestOf ?? "Neparno, od 1 do 9. Meč staje čim netko ima većinu. Par ostaje za istim stolom do kraja meča."}
      </Hint>
    </>
  );
}

// The draft as the estimate reads it, or null while Broj kola or Vrijeme partije isn't a number yet
function estimateInput(d: TournamentDraft) {
  const rounds = Number(d.rounds);
  const minutes = Number(d.gameMinutes);
  if (!Number.isInteger(rounds) || rounds < 1 || !Number.isInteger(minutes) || minutes < 1) return null;
  const playoff = d.format === "SWISS_PLAYOFF";
  return {
    format: d.format,
    playoff_size: playoff ? d.playoffSize : null,
    repechage: playoff && d.repechage,
    repechage_fee: 0,
    playoff_best_of: playoff ? d.playoffBestOf : [],
    third_place_best_of: playoff ? d.thirdPlaceBestOf : null,
    rounds,
    matches_per_round: d.matches,
    game_minutes: minutes,
  };
}

function DurationRow({label, detail, value, range, first}: {label: string; detail: string; value: string; range?: string | null; first?: boolean}) {
  return (
    <Box sx={{display: "flex", alignItems: "center", gap: "12px", py: "11px", borderTop: first ? "none" : `1px solid ${color.line}`}}>
      <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
        <Box component="span" sx={{fontSize: 15, fontWeight: 700}}>
          {label}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.ink2}}>
          {detail}
        </Box>
      </Box>
      <Box sx={{display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px"}}>
        <Box component="span" sx={{fontSize: 16, fontWeight: 700, whiteSpace: "nowrap", ...tabular}}>
          {value}
        </Box>
        {range && (
          <Box component="span" sx={{fontSize: 12.5, color: color.muted, whiteSpace: "nowrap", ...tabular}}>
            {range}
          </Box>
        )}
      </Box>
    </Box>
  );
}

// Trajanje turnira (the user, 14.12.): the Swiss, the playoff and the breaks, the total with its range and when it ends
export function DurationBlock({d, compact}: {d: TournamentDraft; compact: boolean}) {
  const input = estimateInput(d);
  if (!input) return null;
  const s = durationSummary(input, d.start.trim() || null);
  return (
    <Box component="section" aria-label="Trajanje turnira" sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
      <SubTitle icon={<ScheduleRoundedIcon />}>Trajanje turnira</SubTitle>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: compact ? "minmax(0,1fr)" : "minmax(0,1fr) 300px",
          gap: compact ? "8px" : "20px",
          alignItems: "center",
          p: compact ? "8px" : "8px 8px 8px 20px",
          borderRadius: "20px",
          background: color.paper2,
        }}
      >
        <Box sx={{px: compact ? "12px" : 0}}>
          <DurationRow first label="Švicarac" detail={s.swiss.detail} value={s.swiss.value} />
          {s.playoff && <DurationRow label="Playoff" detail={s.playoff.detail} value={s.playoff.value} range={s.playoff.range} />}
          <DurationRow label="Pauze" detail={s.breaks.detail} value={s.breaks.value} />
        </Box>
        <Box aria-live="polite" sx={{display: "flex", flexDirection: "column", gap: "4px", p: "18px", borderRadius: "16px", background: color.white, boxShadow: shadow.card}}>
          <Box component="span" sx={{fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
            Ukupno, procjena
          </Box>
          <Box component="span" sx={{fontFamily: font.display, fontSize: 32, fontWeight: 800, lineHeight: 1.1, ...tabular}}>
            {s.total.value}
          </Box>
          {s.total.range && (
            <Box component="span" sx={{fontSize: 13.5, color: color.ink2}}>
              {s.total.range}
            </Box>
          )}
          {s.end && (
            <>
              <Box component="span" sx={{height: "1px", background: color.line, my: "8px"}} />
              <Box component="span" sx={{display: "flex", alignItems: "center", gap: "6px", fontSize: 15, fontWeight: 700, "& svg": {fontSize: 18, color: color.navy}}}>
                <ScheduleRoundedIcon aria-hidden />
                {s.end.line}
              </Box>
              {s.end.range && (
                <Box component="span" sx={{fontSize: 13, color: color.muted}}>
                  {s.end.range}
                </Box>
              )}
            </>
          )}
        </Box>
      </Box>
      <Hint>
        Računamo 5 minuta pauze između kola. Kolo traje koliko i najsporiji stol, pa svaka partija vrijedi punih {input.game_minutes} minuta.
        {s.playoff &&
          " Playoff meč traje koliko partija treba do pobjede (do 2 pobjede: 2 ili 3), pa je procjena prosjek, a raspon najkraći i najdulji ishod. Finale i za 3. mjesto igraju se istovremeno."}
      </Hint>
    </Box>
  );
}

// Kako će teći (the computer's right column, FA1): for a number of teams the admin types, how many play in Glavna in
// each Kolo and how many drop out after it, and who goes to the playoff. Only an example: nothing is stored
export function FormatPreview({d}: {d: TournamentDraft}) {
  const [picked, setTeams] = useState<number | null>(null);
  const teams = previewTeams(d.maxTeams, picked);
  const rounds = Number(d.rounds);
  const shown = d.format === "SWISS_PLAYOFF" && Number.isInteger(rounds) && rounds >= 2;
  // the chance for the playoff of a team that drops out after a Kolo and buys the repasaž (DECISIONS 161)
  const chances = useMemo(
    () => (shown && d.repechage ? repechagePlayoffChances(teams, rounds, d.playoffSize, d.matches) : []),
    [shown, d.repechage, teams, rounds, d.playoffSize, d.matches]
  );
  if (!shown) return null;
  const size = d.playoffSize;
  const split = d.repechage ? playoffSplit(size) : {fromA: size, fromB: 0};
  const {rows, left} = eliminationSchedule(teams, rounds, size);
  const dropped = teams - left;
  const short = teams < size;
  const fee = Number(d.repechageFee || "0");
  const stepBtn = {
    ...buttonBase,
    width: 44,
    height: 44,
    borderRadius: "12px",
    background: color.white,
    color: color.navy,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    "&:disabled": {opacity: 0.35},
  } as const;
  return (
    <Box component="section" aria-labelledby="preview-title" sx={{flex: "none", borderRadius: "24px", background: color.white, boxShadow: shadow.card, p: "20px", display: "flex", flexDirection: "column", gap: "14px"}}>
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px"}}>
        <Box component="h2" id="preview-title" sx={{m: 0, fontFamily: font.display, fontSize: 20, fontWeight: 800}}>
          Kako će teći
        </Box>
        <Box component="p" sx={{m: 0, fontSize: 13.5, lineHeight: 1.45, color: color.ink2}}>
          Primjer za broj ekipa koji upišeš. Ne sprema se; pravi raspored aplikacija složi na dan turnira.
        </Box>
      </Box>
      <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", p: "6px 6px 6px 14px", borderRadius: "16px", background: color.paper2}}>
        <Box component="label" htmlFor="preview-teams" sx={{fontSize: 14, fontWeight: 600, color: color.ink2}}>
          Ekipa na turniru
        </Box>
        <Box sx={{display: "flex", alignItems: "center", gap: "6px"}}>
          <Box component="button" type="button" aria-label="Manje ekipa" disabled={teams <= 2} onClick={() => setTeams(Math.max(2, teams - 1))} sx={stepBtn}>
            <RemoveRoundedIcon sx={{fontSize: 20}} />
          </Box>
          <Box
            component="input"
            id="preview-teams"
            inputMode="numeric"
            value={teams}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const n = Number(e.target.value.replace(/\D/g, ""));
              if (n >= 2 && n <= PREVIEW_TEAMS_MAX) setTeams(n);
            }}
            sx={{width: 56, height: 44, border: "none", background: "transparent", textAlign: "center", fontFamily: font.display, fontSize: 24, fontWeight: 800, color: color.ink, ...tabular}}
          />
          <Box component="button" type="button" aria-label="Više ekipa" disabled={teams >= PREVIEW_TEAMS_MAX} onClick={() => setTeams(Math.min(PREVIEW_TEAMS_MAX, teams + 1))} sx={stepBtn}>
            <AddRoundedIcon sx={{fontSize: 20}} />
          </Box>
        </Box>
      </Box>
      {d.repechage ? (
        <>
          <Box role="table" aria-label="Glavna po kolima" sx={{display: "flex", flexDirection: "column", gap: "6px"}}>
            <Box role="row" sx={{display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 700, color: color.muted}}>
              <Box component="span" role="columnheader">
                Glavna · igra u kolu
              </Box>
              <Box component="span" sx={{display: "flex", gap: "8px"}}>
                <Box component="span" role="columnheader" sx={{width: 34, textAlign: "right"}}>
                  ispada
                </Box>
                <Box component="span" role="columnheader" sx={{width: 62, textAlign: "right"}}>
                  u playoff
                </Box>
              </Box>
            </Box>
            {[...rows.map((r) => ({key: `Kolo ${r.kolo}`, n: r.playing, drops: r.drops, chance: chances[r.kolo - 1] ?? null})), {key: "Kraj", n: left, drops: 0, chance: null}].map((r) => (
              <Box key={r.key} role="row" sx={{display: "grid", gridTemplateColumns: "56px minmax(0,1fr) 34px 62px", alignItems: "center", gap: "8px"}}>
                <Box component="span" role="rowheader" sx={{fontSize: 13.5, fontWeight: r.key === "Kraj" ? 700 : 600}}>
                  {r.key}
                </Box>
                <Box role="cell" sx={{height: 22, borderRadius: "6px", background: color.paper2}}>
                  <Box
                    sx={{
                      height: "100%",
                      width: `${Math.max(8, (r.n / teams) * 100)}%`,
                      borderRadius: "6px",
                      background: r.key === "Kraj" ? color.green : color.navy,
                      color: color.white,
                      fontSize: 12,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      pl: "8px",
                      ...tabular,
                    }}
                  >
                    {r.n}
                  </Box>
                </Box>
                <Box component="span" role="cell" sx={{textAlign: "right", fontSize: 13.5, fontWeight: 700, color: color.red, ...tabular}}>
                  {r.drops ? `−${r.drops}` : ""}
                </Box>
                <Box component="span" role="cell" sx={{textAlign: "right", fontSize: 13.5, fontWeight: 700, color: color.green, ...tabular}}>
                  {r.chance === null ? "" : chanceLabel(r.chance)}
                </Box>
              </Box>
            ))}
          </Box>
          <Box component="p" sx={{m: "-6px 0 0", fontSize: 12.5, lineHeight: 1.4, color: color.muted}}>
            U playoff: procjena šanse da ekipa koja ispadne nakon tog kola i plati repasaž uđe u playoff, ako repasaž kupi pola
            ispalih, a sve su ekipe jednako jake.
          </Box>
        </>
      ) : (
        <Box component="p" sx={{m: 0, fontSize: 14, lineHeight: 1.45, color: color.ink2}}>
          Nitko ne ispada. Nakon {count(rounds, NOUN.kolo)} prvih {size} po poretku ide u playoff.
        </Box>
      )}
      <Box component="hr" sx={{height: "1px", background: color.line, border: 0, m: 0}} />
      <Box sx={{display: "flex", alignItems: "baseline", justifyContent: "space-between"}}>
        <Box component="h3" sx={{m: 0, fontFamily: font.display, fontSize: 18, fontWeight: 800}}>
          Playoff {size}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.muted}}>
          {playoffRounds(size)[0]} → finale
        </Box>
      </Box>
      <Box aria-hidden sx={{display: "flex", gap: "3px"}}>
        {Array.from({length: size}, (_, i) => (
          <Box key={i} sx={{flex: 1, height: size > 16 ? 18 : 26, borderRadius: "5px", background: i < split.fromA ? color.navy : color.cream}} />
        ))}
      </Box>
      {d.repechage && (
        <Box sx={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "8px", fontSize: 13.5, lineHeight: 1.4}}>
          <Box sx={{display: "flex", gap: "8px"}}>
            <Box component="span" aria-hidden sx={{width: 12, height: 12, mt: "4px", flex: "none", borderRadius: "4px", background: color.navy}} />
            <span>
              <b>{split.fromA} iz Glavne</b>
              <br />
              <Box component="span" sx={{color: color.muted}}>
                preživjeli, besplatno
              </Box>
            </span>
          </Box>
          <Box sx={{display: "flex", gap: "8px"}}>
            <Box component="span" aria-hidden sx={{width: 12, height: 12, mt: "4px", flex: "none", borderRadius: "4px", background: color.cream}} />
            <span>
              <b>{split.fromB} iz Repasaža</b>
              <br />
              <Box component="span" sx={{color: color.muted}}>
                najbolji s repasažom
              </Box>
            </span>
          </Box>
        </Box>
      )}
      <Box component="p" sx={{m: 0, fontSize: 13, lineHeight: 1.45, color: short ? color.red : color.ink2}}>
        {short
          ? `Za playoff ${size} treba najmanje ${size} ekipa.`
          : d.repechage
            ? `Iz Glavne ispada ${count(dropped, NOUN.ekipa)}, uvijek paran broj; samo zadnje ispadanje smije biti neparno. Svaka može kupiti repasaž (${fee} € po ekipi) i nastaviti u Repasažu.`
            : "Ostale ekipe završavaju turnir nakon švicarca."}
      </Box>
    </Box>
  );
}
