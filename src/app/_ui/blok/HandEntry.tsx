"use client";

import {isHandsChanged} from "@/app/_fetchers/blok";
import type {BlokGameView} from "@/app/_interfaces/blok";
import {zvanjaPoints, type Side} from "@/app/_lib/game/scoring";
import {
  addZvanje,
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
import {dostaSides, forSide} from "@/app/_lib/blok/rules";
import {HANDS_CHANGED} from "@/app/_lib/validation/validateResult";
import {color, teamColor} from "@/app/_styles/tokens";
import {ActionPair, ConfirmSheet, ErrorNote, Screen} from "@/app/_ui/sp";
import {DostaPrompt, type DostaTeam} from "@/app/ongoing-match/ui/MatchEnd";
import {PointsKeypad, TeamValueBoxes, ZvanjaButtons} from "@/app/ongoing-match/ui/WizardParts";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Upis igre (Bela's canvas BlokUpisIgre, note d5, on Treseta's hand): everything on one screen, no steps. The sides'
// boxes on top pick whose points and zvanja are typed (a digit gives the other side the rest of 11), then Zvanja (3 and
// 4 as the cards allow, Obriši zvanja) and Igra (the keypad with Ručno: a custom hand, each side typed on its own and no
// zvanja), Nazad and Spremi at the bottom. A custom hand that takes a side to the target asks "s ovim dosta" as at a
// league table (DostaPrompt). The parts are the league's hand entry's (WizardParts, MatchEnd); the rules are entry.ts.
// Treseta's own version of Bela's HandEntry (Bela: Tko je zvao, zvanja 20 to 200 and Štiglja). Like the league's hand
// steps it has no top row (DECISIONS 108).

const label = {m: 0, fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted} as const;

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
  // the hands before this one, as the partija will play them
  const before = editing ? view.hands.slice(0, view.hands.indexOf(editing)) : view.hands;
  const spremi = () => {
    const r = entryToSave(entry, s.declarations);
    if ("error" in r) return setError(r.error);
    const expectedHands = editing ? null : expected;
    const callers = dostaSides(before, r.hand, s.target);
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

  return (
    <Screen fill gap={14} sx={{pt: "calc(18px + env(safe-area-inset-top))"}}>
      <Box component="h1" sx={{...label, fontSize: 13, display: "flex", justifyContent: "space-between"}}>
        <span>Upis igre</span>
        <Box component="span" sx={{color: color.faint}}>
          {editing ? `Ispravak ${number}. igre` : `${number}. igra`}
        </Box>
      </Box>
      <Box sx={{flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "14px", m: "0 -4px", p: "0 4px"}}>
        <TeamValueBoxes
          names={names}
          label="Igra"
          values={forSide(entry.gamePoints, mine)}
          sums={showZvanja ? null : forSide(preview.sums, mine)}
          zvanja={showZvanja ? forSide([zvanjaPoints(entry.zvanja[0]), zvanjaPoints(entry.zvanja[1])], mine) : null}
          active={active}
          onPick={(i) => setEntry((e) => pickSide(e, sideAt(i)))}
        />
        {showZvanja && (
          <Box sx={{display: "flex", flexDirection: "column", gap: "8px"}}>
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
            />
          </Box>
        )}
        <Box sx={{display: "flex", flexDirection: "column", gap: "8px"}}>
          <Box component="h2" sx={label}>
            Igra
          </Box>
          <Box sx={{fontSize: 13, fontWeight: 600, color: color.muted}}>
            {entry.custom ? "Ručni unos: bodovi svake ekipe upisuju se posebno, bez zvanja." : "Druga ekipa dobiva ostatak do 11."}
          </Box>
          <PointsKeypad
            onDigit={(d) => setEntry((e) => typeDigit(e, d))}
            onCustom={() => setEntry((e) => toggleCustom(e))}
            custom={entry.custom}
            onClear={() => setEntry((e) => clearPoints(e))}
            compact
          />
        </Box>
      </Box>
      {error && <ErrorNote>{error}</ErrorNote>}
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
