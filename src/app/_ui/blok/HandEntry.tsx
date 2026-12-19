"use client";

import {isHandsChanged} from "@/app/_fetchers/blok";
import type {BlokGameView} from "@/app/_interfaces/blok";
import {zvanjaPoints, type Side} from "@/app/_lib/game/scoring";
import {
  addZvanje,
  askDosta,
  canAdd,
  clearPoints,
  clearZvanja,
  entryOf,
  entryPreview,
  entryToSave,
  type HandEntry,
  newEntry,
  pickSide,
  toggleCustom,
  typeDigit,
  zvanjaCounts,
} from "@/app/_lib/blok/entry";
import type {BlokHandInput} from "@/app/_lib/blok/rules";
import {forSide} from "@/app/_lib/blok/rules";
import {HANDS_CHANGED} from "@/app/_lib/validation/validateResult";
import {color, font, teamColor, tint} from "@/app/_styles/tokens";
import {ActionPair, buttonBase, ConfirmSheet, ErrorNote, FitText, Screen, tabular, visuallyHidden} from "@/app/_ui/sp";
import {DostaPrompt, type DostaTeam} from "@/app/ongoing-match/ui/MatchEnd";
import {PointsKeypad, SHORT, SHORTER, ZvanjaButtons} from "@/app/ongoing-match/ui/WizardParts";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Upis igre (Bela's canvas BlokUpisIgre, note d5, and its sides' boxes A6.1, on Treseta's hand): everything on one
// screen, no steps. The sides' boxes on top pick whose points and zvanja are typed (a digit gives the other side the
// rest of 11); each shows the side's game points large with its zvanja in the cream pill, and its total as Spremi will
// save it in a strip under them (Ukupno). Then Zvanja (3 and 4 as the cards allow, Obriši zvanja) and Igra (the keypad
// with Ručno: a custom hand, each side typed on its own and no zvanja), Nazad and Spremi at the bottom. A custom hand
// that takes a side to the target asks "s ovim dosta" as at a league table (DostaPrompt). The parts are the league's
// hand entry's (WizardParts, MatchEnd); the rules are entry.ts. Treseta's own version of Bela's HandEntry (Bela: Tko je
// zvao, zvanja 20 to 200, Štiglja, Pad). Like the league's hand steps it has no top row (DECISIONS 108), and no visible
// "Upis igre · n. igra" line either (Bela's DECISIONS 130: the heading is for screen readers). A hand never needs a
// scroll: the sides' boxes are low, a long team name gets a smaller font, then two lines in a tiny one (FitText), and on
// a short screen the parts get lower still; the sides' boxes stay above the part that could scroll. The room a screen
// has beyond that is used, not left above Nazad · Spremi (Bela's DECISIONS 140): the sides' boxes, the gaps between
// the parts and the keypad grow into it, and under the status bar the boxes move out of iOS's haze (DECISIONS 133).

const label = {m: 0, fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted} as const;
// a titled part (Zvanja, Igra)
const part = {display: "flex", flexDirection: "column", gap: "10px", [SHORT]: {gap: "6px"}, [SHORTER]: {gap: "3px"}} as const;
// The gap between two parts, and between the keypad and Nazad · Spremi: 16 px (10, 8 on short screens) and a share of
// the room left. The room goes by these weights (flex-grow): a gap 1, the sides' boxes 2, the keypad 2; the boxes first
// take their 16 px under the status bar (underBar, 8, capped).
const grow = {gap: 1, boxes: 2, keypad: 2, underBar: 8} as const;
const gap = {flex: `${grow.gap} 0 16px`, [SHORT]: {flexBasis: "10px"}, [SHORTER]: {flexBasis: "8px"}} as const;
function Gap() {
  return <Box aria-hidden sx={gap} />;
}
const big = {fontFamily: font.display, fontWeight: 800, lineHeight: 1, ...tabular} as const;
// a narrow phone (360 px wide)
const NARROW = "@media (max-width: 374.98px)";
// under the status bar: up to 16 px out of iOS's haze, from the room left; 0 with no inset
const underBar = {flex: `${grow.underBar} 0 0px`, maxHeight: "min(16px, env(safe-area-inset-top))"} as const;
// The game points as the sides' box grows: half of what the box grew, as far as its width lets, never smaller than the
// base (40 px; 34 on a narrow phone, 28 and 22 on short screens)
const pointsFont = (base: number, inside: number) => `max(${base}px, min(${base}px + (100cqh - ${inside}px) / 2, 23cqw))`;
// Under Nazad · Spremi: 24 px (16 on the shortest screens), or the phone's bottom safe area where it is larger (Bela's
// issue 129, DECISIONS 134)
const BOTTOM = "max(24px, env(safe-area-inset-bottom))";
const BOTTOM_SHORTER = "max(16px, env(safe-area-inset-bottom))";

// The sides' boxes (Bela's canvas A6.1): the name (smaller, then on two tiny lines when long), the game points typed for
// the side, large, with its zvanja in the cream pill (zvanja null: a serija without zvanja, or a custom hand), and a
// strip with the side's total under Ukupno. The picked side is filled in its team's colour.
function SideBoxes({
  names,
  points,
  zvanja,
  sums,
  active,
  onPick,
}: {
  names: string[];
  points: [number, number];
  zvanja: [number, number] | null;
  sums: [number, number];
  active: 0 | 1;
  onPick: (i: 0 | 1) => void;
}) {
  return (
    <Box role="radiogroup" aria-label="Igra: upis za ekipu" sx={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gridTemplateRows: "minmax(0,1fr)", gap: "12px", flex: `${grow.boxes} 0 auto`}}>
      {([0, 1] as const).map((i) => {
        const on = active === i;
        return (
          <Box
            key={i}
            component="button"
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${names[i]}: igra ${points[i]}`}
            onClick={() => onPick(i)}
            sx={{
              ...buttonBase,
              minHeight: 106,
              [SHORT]: {minHeight: 88},
              [SHORTER]: {minHeight: 76},
              containerType: "size",
              minWidth: 0,
              borderRadius: "20px",
              border: `2.5px solid ${teamColor[i]}`,
              background: on ? teamColor[i] : color.white,
              color: on ? color.white : teamColor[i],
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              textAlign: "left",
              transition: "background 200ms ease, color 200ms ease",
            }}
          >
            <Box component="span" sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", p: "7px 14px 4px", [SHORT]: {p: "6px 12px 4px"}, [SHORTER]: {p: "4px 12px 3px"}}}>
              <FitText sx={{flex: "none", fontSize: 15, fontWeight: 700, lineHeight: 1.15, [SHORT]: {fontSize: 13}, [SHORTER]: {fontSize: 12}}}>{names[i]}</FitText>
              <Box component="span" sx={{flex: "none", minWidth: 0, display: "flex", alignItems: "center", gap: "8px", [NARROW]: {gap: "6px"}}}>
                <Box component="span" sx={{...big, flex: "none", fontSize: pointsFont(40, 101), letterSpacing: "-.01em", [NARROW]: {fontSize: pointsFont(34, 101)}, [SHORT]: {fontSize: pointsFont(28, 83)}, [SHORTER]: {fontSize: pointsFont(22, 71)}}}>
                  {points[i]}
                </Box>
                {zvanja && (
                  <Box
                    component="span"
                    sx={{
                      ...big,
                      flex: "none",
                      p: "3px 9px",
                      borderRadius: "9px",
                      fontSize: 15,
                      [SHORT]: {fontSize: 13, p: "2px 7px", borderRadius: "8px"},
                      [SHORTER]: {fontSize: 12},
                      background: on ? color.cream : tint.creamOnNavy[55],
                      color: on ? color.navy : color.faint,
                      transition: "background 200ms ease, color 200ms ease",
                    }}
                  >
                    +{zvanja[i]}
                  </Box>
                )}
              </Box>
            </Box>
            <Box
              component="span"
              sx={{
                height: 24,
                [SHORT]: {height: 22},
                [SHORTER]: {height: 20, px: "12px"},
                flex: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                px: "14px",
                background: on ? tint.black[14] : tint.navy[7],
                transition: "background 200ms ease",
              }}
            >
              <Box component="span" sx={{fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", whiteSpace: "nowrap", opacity: 0.8, [SHORTER]: {fontSize: 10}}}>
                Ukupno
              </Box>
              <Box component="span" sx={{...big, fontSize: 18, [SHORT]: {fontSize: 16}, [SHORTER]: {fontSize: 15}}}>
                {sums[i]}
              </Box>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

export function BlokHandEntry({
  view,
  handId,
  side,
  onSave,
  onBack,
}: {
  view: BlokGameView;
  // a saved hand to correct, or a new one
  handId: number | null;
  // the side whose board was tapped (a new hand): the keypad types for it first
  side: Side | null;
  // expectedHands: the hands the scorepad showed, or null when the player said another phone's hand is a different one
  onSave: (hand: BlokHandInput, expectedHands: number | null) => Promise<void>;
  onBack: () => void;
}) {
  const s = view.series;
  const mine = s.viewerSide;
  const sideAt = (i: 0 | 1): Side => (mine === 1 ? ((i + 1) as Side) : ((2 - i) as Side));
  const indexOf = (x: Side): 0 | 1 => (mine === 1 ? x - 1 : 2 - x) as 0 | 1;
  const names = forSide([s.sides[0].name, s.sides[1].name], mine);
  const editing = handId == null ? null : view.hands.find((h) => h.id === handId) ?? null;
  const [entry, setEntry] = useState<HandEntry>(() => (editing ? entryOf(editing, mine) : newEntry(side ?? mine)));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [ask, setAsk] = useState<BlokHandInput | null>(null);
  // the custom hand waiting for the "s ovim dosta" answer, and the sides that could have called it
  const [dosta, setDosta] = useState<{hand: BlokHandInput; expectedHands: number | null; teams: DostaTeam[]} | null>(null);
  // the hands the scorepad showed when this entry opened
  const [expected] = useState(view.hands.length);

  const preview = entryPreview(entry);
  const active = indexOf(entry.active);
  const number = editing ? view.hands.indexOf(editing) + 1 : view.hands.length + 1;
  const showZvanja = s.declarations && !entry.custom;

  const save = async (hand: BlokHandInput, expectedHands: number | null) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(hand, expectedHands);
    } catch (e) {
      if (isHandsChanged(e)) setAsk(hand);
      else setError(e instanceof Error ? e.message : "Igra nije spremljena.");
      setSaving(false);
    }
  };
  const spremi = () => {
    const r = entryToSave(entry, s.declarations);
    if ("error" in r) return setError(r.error);
    const expectedHands = editing ? null : expected;
    const callers = askDosta(view.hands, editing ? view.hands.indexOf(editing) : null, r.hand, s.target);
    if (callers.length > 0) {
      const teams = callers.map((x) => ({side: x, name: names[indexOf(x)], color: teamColor[indexOf(x)]})).sort((a, b) => indexOf(a.side) - indexOf(b.side));
      return setDosta({hand: r.hand, expectedHands, teams});
    }
    save(r.hand, expectedHands);
  };
  const answerDosta = (called: Side | null) => {
    const d = dosta;
    setDosta(null);
    if (d) save({...d.hand, dosta: called}, d.expectedHands);
  };

  // the gaps in the part that could scroll (above the keypad, and above Nazad · Spremi), whose shares it grows by
  const gaps = showZvanja ? 2 : 1;
  return (
    <Screen fill gap={0} sx={{pt: "calc(18px + env(safe-area-inset-top))", pb: BOTTOM, [SHORTER]: {pt: "calc(12px + env(safe-area-inset-top))", pb: BOTTOM_SHORTER}}}>
      <Box component="h1" sx={visuallyHidden}>
        Upis igre, {editing ? `ispravak ${number}. igre` : `${number}. igra`}
      </Box>
      <Box aria-hidden sx={underBar} />
      <SideBoxes
        names={names}
        points={forSide(entry.gamePoints, mine)}
        zvanja={showZvanja ? forSide([zvanjaPoints(entry.zvanja[0]), zvanjaPoints(entry.zvanja[1])], mine) : null}
        sums={forSide(preview.sums, mine)}
        active={active}
        onPick={(i) => setEntry((e) => pickSide(e, sideAt(i)))}
      />
      <Gap />
      <Box sx={{flex: `${gaps * grow.gap + grow.keypad} 1 auto`, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", m: "0 -4px", p: "0 4px"}}>
        {showZvanja && (
          <>
            <Box sx={{...part, flex: "none"}}>
              <Box component="h2" sx={label}>
                Zvanja
              </Box>
              <ZvanjaButtons
                label={names[active]}
                counts={zvanjaCounts(entry, entry.active)}
                team={active}
                onAdd={(v) => setEntry((e) => addZvanje(e, v, s.declarations))}
                onClear={() => setEntry((e) => clearZvanja(e))}
                canAdd={(v) => canAdd(entry, v, s.declarations)}
                compact
                blok
              />
            </Box>
            <Gap />
          </>
        )}
        <Box sx={{...part, flex: `${grow.keypad} 0 auto`}}>
          <Box component="h2" sx={label}>
            {entry.custom ? "Igra · ručni unos" : "Igra"}
          </Box>
          <PointsKeypad
            onDigit={(d) => setEntry((e) => typeDigit(e, d))}
            onCustom={() => setEntry((e) => toggleCustom(e))}
            custom={entry.custom}
            onClear={() => setEntry((e) => clearPoints(e))}
            compact
          />
        </Box>
        {/* the gap above Nazad · Spremi is one of the gaps between the parts */}
        <Gap />
      </Box>
      {error && (
        <Box sx={{flex: "none", mb: "16px", [SHORT]: {mb: "10px"}, [SHORTER]: {mb: "8px"}}}>
          <ErrorNote>{error}</ErrorNote>
        </Box>
      )}
      <ActionPair onBack={onBack} nextLabel="Spremi" onNext={spremi} nextLoading={saving} />
      <DostaPrompt teams={dosta?.teams ?? []} onPick={(x) => answerDosta(x)} onSkip={() => answerDosta(null)} busy={saving} error={null} />
      <ConfirmSheet
        open={ask != null}
        onClose={() => {
          setAsk(null);
          onBack();
        }}
        onConfirm={() => {
          const hand = ask;
          setAsk(null);
          if (hand) save(hand, null);
        }}
        title="Je li ovo nova igra?"
        text={HANDS_CHANGED}
        action="Upiši i ovu"
        icon={<ContentCopyRoundedIcon />}
        danger={false}
      />
    </Screen>
  );
}

// the side a query names (?strana=1), or null
export function sideParam(value: string | null): Side | null {
  return value === "1" ? 1 : value === "2" ? 2 : null;
}
