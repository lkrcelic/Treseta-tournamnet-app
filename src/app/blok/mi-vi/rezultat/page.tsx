"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {newSeriesHref} from "@/app/_lib/blok/view";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useMiVi} from "@/app/_ui/blok/data";
import {BlokWinScreen} from "@/app/_ui/blok/WinScreen";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";
import {useEffect, useState} from "react";

// The win screen of Mi · Vi's last finished partija (canvas BlokSpMiViKraj), which its row on Blok opens (DECISIONS
// 125): the player picks Nova partija (the serija's next, or the empty one already started) or Nova serija. Without a
// finished partija it goes to the scorepad. Public; the computer goes to its Početna (answer 15).
export default function MiViResultPage() {
  const router = useTransitionRouter();
  const isDesktop = useIsDesktop();
  const miVi = useMiVi("result");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = miVi.view;

  useEffect(() => {
    if (isDesktop) router.router.replace("/");
    else if (view === null) router.router.replace("/blok/mi-vi");
  }, [isDesktop, view, router]);

  const next = async () => {
    setBusy(true);
    setError(null);
    try {
      await miVi.next();
      router.push("/blok/mi-vi");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Partija nije započeta.");
      setBusy(false);
    }
  };

  if (isDesktop) return null;
  if (miVi.error)
    return (
      <Screen>
        <ErrorNote onRetry={miVi.reload}>{miVi.error}</ErrorNote>
      </Screen>
    );
  if (!view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );
  return <BlokWinScreen view={view} onNewGame={next} newGameBusy={busy} error={error} newSeriesHref={newSeriesHref(view.series)} />;
}
