"use client";

import {makeKoloAPI} from "@/app/_fetchers/tournament";
import {AdminTournament, KoloView} from "@/app/_interfaces/tournament";
import {latestQueue} from "@/app/_lib/ui/latestQueue";
import {smokingRequest, smokingStart, smokingSummary, smokingTableCount} from "@/app/_lib/ui/smoking";
import {SmokingTablesCard} from "@/app/_ui/round/SmokingTables";
import {ErrorNote} from "@/app/_ui/sp";
import {useEffect, useRef, useState} from "react";

// Skica kola · Pušački stolovi (DECISIONS 127): the league's Novo kolo card on a tournament's draft, where the Kolo is
// made. A change seats the draft's matches again at once (the pairs stay: the smoking tables decide only where a match
// sits), and the tournament keeps the tables for the Kolos after it, made by Složi or by themselves. Changes go to the
// server one at a time, the newest only (latestQueue); Objavi kolo and Složi ponovo wait for them (settle).
export function useKoloSmoking(t: AdminTournament, view: KoloView | null, onChanged: (t: AdminTournament) => void) {
  const [state, setState] = useState(() => smokingStart(t.smoking_tables));
  const [error, setError] = useState<string | null>(null);
  // the newest callback, for answers that come after a render
  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  }, [onChanged]);
  const [queue] = useState(() =>
    latestQueue<number[]>(async (tables) => {
      try {
        changed.current((await makeKoloAPI(t.id, false, tables)).tournament);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Pušački stolovi nisu spremljeni.");
      }
    })
  );

  // the chips: this Kolo's tables without the bye's; picks above them wait for a bigger Kolo
  const tableCount = view ? smokingTableCount(view.tables) : 0;
  const tables = state.picked.filter((n) => n <= tableCount).sort((a, b) => a - b);

  const change = (next: {on: boolean; picked: number[]}) => {
    setState(next);
    setError(null);
    queue.push(smokingRequest(next.on, next.picked));
  };

  const card = (phone: boolean) => (
    <>
      <SmokingTablesCard
        phone={phone}
        on={state.on}
        onToggle={() => change({...state, on: !state.on})}
        tables={tables}
        tableCount={tableCount}
        onToggleTable={(n) => change({...state, picked: state.picked.includes(n) ? state.picked.filter((x) => x !== n) : [...state.picked, n]})}
        summary={smokingSummary(state.on, tables, t.draft_smokers.smokers, t.draft_smokers.teams)}
      />
      {error && <ErrorNote>{error}</ErrorNote>}
    </>
  );

  return {card, settle: queue.settle};
}
