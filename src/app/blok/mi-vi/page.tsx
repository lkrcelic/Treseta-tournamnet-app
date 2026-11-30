"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useMiVi} from "@/app/_ui/blok/data";
import {BlokScorepad} from "@/app/_ui/blok/Scorepad";
import {BlokWinScreen} from "@/app/_ui/blok/WinScreen";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";
import {useEffect, useState} from "react";

// Mi · Vi's scorepad (canvas BlokSpMiVi) and, once its partija is finished, the win screen (BlokSpMiViKraj). A guest's
// is on the phone, a logged-in player's on the server (answer 8). Without a Mi · Vi it goes to Mi · Vi's settings.
// Public; the computer goes to its Početna (answer 15).
export default function MiViPage() {
  const router = useTransitionRouter();
  const isDesktop = useIsDesktop();
  const miVi = useMiVi();
  const [busy, setBusy] = useState<"finish" | "restart" | "next" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const view = miVi.view;

  useEffect(() => {
    if (isDesktop) router.router.replace("/");
    else if (view === null) router.router.replace("/blok/mi-vi/nova");
  }, [isDesktop, view, router]);

  const act = (kind: "finish" | "restart" | "next", call: () => Promise<void>) => async () => {
    setBusy(kind);
    setError(null);
    try {
      await call();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nije uspjelo.");
    }
    setBusy(null);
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

  if (view.winner != null) {
    const s = view.series;
    return <BlokWinScreen view={view} onNewGame={act("next", miVi.next)} newGameBusy={busy === "next"} error={error} newSeriesHref={`/blok/mi-vi/nova?do=${s.target}&zvanja=${s.declarations ? 1 : 0}`} />;
  }
  return (
    <BlokScorepad
      view={view}
      base="/blok/mi-vi"
      onFinish={act("finish", miVi.finish)}
      finishing={busy === "finish"}
      finishError={error}
      onRestart={act("restart", miVi.restart)}
      restarting={busy === "restart"}
    />
  );
}
