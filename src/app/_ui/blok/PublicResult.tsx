"use client";

import {BRAND} from "@/app/_lib/brand";
import type {BlokPublicView} from "@/app/_interfaces/blok";
import {settingsLabel, tallyLeader, thousands} from "@/app/_lib/blok/view";
import {count, NOUN, plural} from "@/app/_lib/ui/text";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font} from "@/app/_styles/tokens";
import {CenteredSpinner, ErrorNote, Screen, visuallyHidden} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import {useEffect, useState} from "react";
import type {ResultData} from "./Result";
import {ShareCard} from "./Share";

// The public result page of a partija or a serija (answer 9): the picture's card at the size of the screen, with the
// way into Blok. The sides are in the serija's own order (nobody is "the viewer" here).
export function BlokPublicResult({load, id}: {load: () => Promise<BlokPublicView>; id: string}) {
  const [view, setView] = useState<BlokPublicView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    load()
      .then(setView)
      .catch((e) => setError(e instanceof Error ? e.message : "Rezultat se nije učitao."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error)
    return (
      <Screen>
        <ErrorNote>{error}</ErrorNote>
      </Screen>
    );
  if (!view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );

  const game = view.kind === "game";
  const names: [string, string] = [view.sides[0].name, view.sides[1].name];
  const data: ResultData = {
    settings: settingsLabel(view.target, view.declarations),
    names,
    big: game ? view.score : view.tally,
    sub: game ? [`Serija ${view.tally[0]} : ${view.tally[1]}`, ""] : [`${thousands(view.score[0])} ${plural(view.score[0], ...NOUN.bod)}`, `${thousands(view.score[1])} ${plural(view.score[1], ...NOUN.bod)}`],
    subText: game ? [`Serija ${view.tally[0]} : ${view.tally[1]}`, ""] : [count(view.score[0], NOUN.bod), count(view.score[1], NOUN.bod)],
    stats: view.stats,
    statsTitle: game ? "Ova partija" : "Ukupno",
    leader: game ? (view.winner == null ? null : ((view.winner - 1) as 0 | 1)) : tallyLeader(view.tally),
  };
  return (
    <Screen gap={18} sx={{maxWidth: 440}}>
      <Box component="h1" sx={visuallyHidden}>
        {`${names[0]} · ${names[1]}: ${data.big[0]} : ${data.big[1]}`}
      </Box>
      <ShareCard data={data} lastPlayedAt={view.lastPlayedAt} sx={{p: "22px 18px", gap: "14px"}} />
      <Box sx={{textAlign: "center", fontSize: 14, color: color.muted, lineHeight: 1.45}}>
        Rezultat iz Trešeta bloka u {BRAND.name.replace("Liga", "Ligi")}. Partije iz Bloka ne ulaze u rejting.
      </Box>
      <Box component={TransitionLink} href="/blok" sx={{alignSelf: "center", height: 52, px: "22px", borderRadius: "26px", background: color.navy, color: color.white, display: "flex", alignItems: "center", fontFamily: font.body, fontSize: 16, fontWeight: 700, textDecoration: "none"}}>
        Otvori Trešeta blok
      </Box>
    </Screen>
  );
}
