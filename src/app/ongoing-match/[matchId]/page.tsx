"use client";

import {createMatchAPI, MatchAlreadyFinishedError} from "@/app/_fetchers/match/create";
import {getOngoingMatchAPI, NotYourMatchError, OngoingMatchGoneError} from "@/app/_fetchers/ongoingMatch/getOne";
import {getRoundDataAPI} from "@/app/_fetchers/round/getOne";
import useCountUp from "@/app/_hooks/useCountUp";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useShortWindow from "@/app/_hooks/useShortWindow";
import {DEFAULT_MATCH_END, dostaCallers, handTotals, MATCH_THRESHOLD, matchState, PlayedHand, Side, zvanjaOf} from "@/app/_lib/game/scoring";
import useRoundStore from "@/app/_store/RoundStore";
import useOngoingMatchStore from "@/app/_store/ongoingMatchStore";
import {color, shadow, teamColor} from "@/app/_styles/tokens";
import {buttonBase, CenteredSpinner, DesktopShell, ErrorNote, Eyebrow, PrimaryButton, Screen} from "@/app/_ui/sp";
import {currentRoundPath} from "@/app/ongoing-match/ui/currentRoundPath";
import {HandList, HandRow, ScorePanel} from "@/app/ongoing-match/ui/BoardParts";
import {boardReadMatch} from "@/app/ongoing-match/ui/useMatchRefusal";
import HandEntryPanel from "@/app/ongoing-match/ui/HandEntryPanel";
import {callDosta, markEntryOpened, openHandForEdit, previousTotals, rememberTotals, startNewHand, takeHandMark} from "@/app/ongoing-match/ui/handFlow";
import {DostaPrompt, DostaTeam, LevelFlag, TargetFlag} from "@/app/ongoing-match/ui/MatchEnd";
import useMatchSides from "@/app/ongoing-match/ui/useMatchSides";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import DoneRoundedIcon from "@mui/icons-material/DoneRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import TableRestaurantRoundedIcon from "@mui/icons-material/TableRestaurantRounded";
import {Box} from "@mui/material";
import {useParams, usePathname} from "next/navigation";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {TimerChip, TimeUpNote, TimeWarning, useMatchClock} from "@/app/ongoing-match/ui/MatchClock";

// pips that should pop on the next match after "Završi meč"
const pipPops = new Map<number, number>();

// A hand from the server as the rules play it (zvanja it leaves out are none)
const toPlayedHand = (r: Partial<PlayedHand>): PlayedHand => ({
  team1_game_points: r.team1_game_points ?? 0,
  team2_game_points: r.team2_game_points ?? 0,
  ...zvanjaOf(r),
  dosta_side: r.dosta_side,
});

export default function ScoreBoardPage() {
  const params = useParams<{matchId: string}>();
  const matchId = Number(params.matchId);
  const router = useTransitionRouter();
  const pathname = usePathname();
  const isDesktop = useIsDesktop();
  // a short window (1024×640): a smaller header, so the hand entry panel keeps its keypad
  const short = useShortWindow();
  const setOngoingMatch = useOngoingMatchStore((s) => s.setOngoingMatch);
  const match = useOngoingMatchStore((s) => s.ongoingMatch);
  const setRoundData = useRoundStore((s) => s.setRoundData);
  // the matches the table plays (a tournament's can play one)
  const matchesPerRound = useRoundStore((s) => s.roundData?.matches_per_round) ?? 2;
  // a tournament's table "bez zvanja": the hand entry has no Zvanja step
  const declarations = useRoundStore((s) => s.roundData?.declarations) ?? true;
  // a tournament's table "na prolaz": no "s ovim dosta", no raise of the target
  const matchEnd = useRoundStore((s) => s.roundData?.match_end) ?? DEFAULT_MATCH_END;
  const sides = useMatchSides();

  const [loading, setLoading] = useState(true);
  // retry: Pokušaj ponovno helps a failed read, never a refusal ("Ne igraš u ovoj rundi.", #88)
  const [loadError, setLoadError] = useState<{text: string; retry: boolean} | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [mark, setMark] = useState<ReturnType<typeof takeHandMark>>(null);
  // the custom hand just saved here, to ask "s ovim dosta" about
  const [dostaHand, setDostaHand] = useState<number | null>(null);
  const [dostaBusy, setDostaBusy] = useState(false);
  const [dostaError, setDostaError] = useState<string | null>(null);
  const [popPip] = useState(() => {
    const p = pipPops.get(matchId);
    pipPops.delete(matchId);
    return p;
  });
  const [startFrom] = useState(() => previousTotals(matchId));
  const listRef = useRef<HTMLDivElement | null>(null);

  // The match was finished, e.g. on a teammate's phone: go to the next match or the round result
  const followFinishedMatch = useCallback(async () => {
    const roundId = useRoundStore.getState().roundData?.id;
    router.replace(roundId ? await currentRoundPath(roundId) : "/");
  }, [router]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const m = await getOngoingMatchAPI(matchId);
      // the server sent it, so this player may play it: the hand entry opened from here needn't ask again (#88)
      boardReadMatch(matchId);
      setOngoingMatch(m);
      if (m.round_id) setRoundData(await getRoundDataAPI(Number(m.round_id)));
      const handMark = takeHandMark(matchId);
      setMark(handMark);
      // only set, never cleared here: the mark is read once, and a second load (React's dev double mount) finds none
      if (handMark?.askDosta != null) setDostaHand(handMark.askDosta);
    } catch (error) {
      if (error instanceof OngoingMatchGoneError) {
        await followFinishedMatch();
        return;
      }
      if (error instanceof NotYourMatchError) {
        setLoadError({text: error.message, retry: false});
        return;
      }
      setLoadError({text: "Meč nije moguće učitati.", retry: true});
    } finally {
      setLoading(false);
    }
  }, [matchId, setOngoingMatch, setRoundData, followFinishedMatch]);

  useEffect(() => {
    load();
  }, [load]);

  // the hand entry opens with a view transition, which waits for the route; have it ready. It starts on Zvanja, unless
  // the table plays without them
  const firstStep = declarations ? "zvanja" : "score";
  useEffect(() => {
    router.router.prefetch(`/ongoing-match/${matchId}/ongoing-result/new/${firstStep}`);
  }, [router, matchId, firstStep]);

  // Vrijeme partije: the time left. The server closes the match as soon as it is up (unless the score is level), so
  // the board asks then and every 5 s after it, and follows the match to the next one or the table's result.
  const clock = useMatchClock(match);
  const levelNow = (match.player_pair1_score ?? 0) === (match.player_pair2_score ?? 0);

  // Several phones can follow the same match, so pick up hands entered elsewhere
  const refresh = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      setOngoingMatch(await getOngoingMatchAPI(matchId));
    } catch (error) {
      if (error instanceof OngoingMatchGoneError) await followFinishedMatch();
    }
  }, [matchId, setOngoingMatch, followFinishedMatch]);
  useEffect(() => {
    const intervalId = setInterval(refresh, clock.expired ? 5000 : 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refresh, clock.expired]);
  // the moment the time is up (a second later, so the server's clock is surely past it too)
  useEffect(() => {
    if (!clock.expired || levelNow) return;
    const t = setTimeout(refresh, 1000);
    return () => clearTimeout(t);
  }, [clock.expired, levelNow, refresh]);

  const p = (side: 1 | 2) => (side === 1 ? match.player_pair1_score : match.player_pair2_score) ?? 0;
  const totals: [number, number] = [p(sides.left), p(sides.right)];
  // the rules play the hands in order: the target goes up on a tie, and "s ovim dosta" decides the winner
  const results = match.results ?? [];
  const hands: PlayedHand[] = results.map(toPlayedHand);
  const firstTarget = match.score_threshold ?? MATCH_THRESHOLD;
  const state = matchState(hands, firstTarget, matchEnd);
  const threshold = state.target;
  const indexOf = (side: Side): 0 | 1 => (side === sides.left ? 0 : 1);

  // after a custom hand that took a team to the target: did anyone call "s ovim dosta"? (only on this phone)
  const lastHand = results[results.length - 1];
  const dostaTeams: DostaTeam[] =
    dostaHand != null && lastHand?.result_id === dostaHand && !lastHand.dosta_side
      ? dostaCallers(hands, firstTarget, matchEnd)
          .map((side) => ({side, name: sides.names[indexOf(side)], color: teamColor[indexOf(side)]}))
          .sort((a, b) => indexOf(a.side) - indexOf(b.side))
      : [];
  const asking = dostaTeams.length > 0;

  const winnerSide = loading || asking ? null : state.winner;
  const winner = winnerSide == null ? null : indexOf(winnerSide);

  // totals only count up when they change while watching (or right after saving a hand), not on first open
  const firstView = useRef(true);
  const animate = !loading && (startFrom != null || !firstView.current);
  const shownL = useCountUp(loading ? startFrom?.[0] ?? 0 : totals[0], animate ? 600 : 0, 200, startFrom?.[0]);
  const shownR = useCountUp(loading ? startFrom?.[1] ?? 0 : totals[1], animate ? 600 : 0, 200, startFrom?.[1]);
  useEffect(() => {
    if (!loading) firstView.current = false;
  }, [loading]);
  useEffect(() => {
    if (!loading) rememberTotals(matchId, totals);
  });

  // the celebration starts once the count-up has (nearly) arrived
  const [celebrate, setCelebrate] = useState<0 | 1 | null>(null);
  useEffect(() => {
    if (winner == null) {
      setCelebrate(null);
      return;
    }
    const t = setTimeout(() => setCelebrate(winner), 850);
    return () => clearTimeout(t);
  }, [winner]);

  const rows: HandRow[] = useMemo(
    () =>
      (match.results ?? []).map((r) => {
        // each hand's total: its points and its zvanja
        const [total1, total2] = handTotals(toPlayedHand(r));
        const left = sides.left === 1 ? total1 : total2;
        const right = sides.left === 1 ? total2 : total1;
        const animate = mark?.added != null && mark.added === r.result_id ? "in" : mark?.flash === r.result_id ? "flash" : undefined;
        return {id: r.result_id, left, right, animate};
      }),
    [match.results, sides.left, mark]
  );

  // keep the newest hand in view after one is added
  useEffect(() => {
    if (mark?.added == null) return;
    const t = setTimeout(() => listRef.current?.scrollTo({top: listRef.current.scrollHeight, behavior: "smooth"}), 80);
    return () => clearTimeout(t);
  }, [mark, rows.length]);

  const finish = async () => {
    if (finishing || winner == null) return;
    setFinishing(true);
    setFinishError(null);
    try {
      const outcome = await createMatchAPI(matchId);
      // The board keeps the finished match (and `finishing`) until the next page is up: that page loads its own match
      // behind a spinner. Emptying the store here turned Završi meč into Upiši igru under the finger, for the closed
      // match, and the hand entered there was lost.
      // replace, so going back doesn't open the match that no longer exists
      if (outcome.nextOngoingMatchId) {
        pipPops.set(outcome.nextOngoingMatchId, winner);
        router.replace(`/ongoing-match/${outcome.nextOngoingMatchId}`);
      } else {
        router.replace(`/round/${outcome.roundId ?? useRoundStore.getState().roundData?.id}/result`);
      }
    } catch (error) {
      if (error instanceof MatchAlreadyFinishedError) {
        await followFinishedMatch();
        return;
      }
      setFinishError("Meč nije moguće završiti. Pokušaj ponovno.");
      setFinishing(false);
    }
  };

  const pickDosta = async (side: Side) => {
    if (!lastHand) return;
    setDostaBusy(true);
    setDostaError(null);
    try {
      await callDosta(matchId, lastHand.result_id, [lastHand.team1_game_points, lastHand.team2_game_points], side);
      setOngoingMatch(await getOngoingMatchAPI(matchId));
      setDostaHand(null);
    } catch (error) {
      setDostaError(error instanceof Error ? error.message : "Nije spremljeno. Pokušaj ponovo.");
    }
    setDostaBusy(false);
  };
  const skipDosta = () => {
    setDostaHand(null);
    setDostaError(null);
  };
  const dostaPrompt = (
    <DostaPrompt teams={dostaTeams} onPick={pickDosta} onSkip={skipDosta} busy={dostaBusy} error={dostaError} />
  );
  // shown once the question is answered
  const targetFlag = !asking && (state.levelAtTarget ? <LevelFlag /> : <TargetFlag target={state.target} base={firstTarget} />);

  const openPhone = async (resultId: number) => {
    if (opening != null) return;
    setOpening(resultId);
    try {
      const hand = await openHandForEdit(resultId);
      markEntryOpened(matchId);
      // a custom hand has no zvanja: it opens on its points
      router.push(`${pathname}/ongoing-result/${resultId}/${hand.custom ? "score" : firstStep}`);
    } catch {
      setOpening(null);
    }
  };

  const openDesktop = async (resultId: number) => {
    try {
      await openHandForEdit(resultId);
      setEditingId(resultId);
    } catch {
      // keeps the current entry
    }
  };

  // A second tap while the hand entry is still opening (a double tap on Upiši igru) is ignored: pushing it twice
  // leaves an extra history entry, and saving would then go back to the first step instead of the board.
  const openedAt = useRef(0);
  const newHand = () => {
    if (finishing || Date.now() - openedAt.current < 1500) return;
    openedAt.current = Date.now();
    // the hands the board shows: a hand saved from another phone after this makes the server ask before saving
    startNewHand(matchId, rows.length);
    markEntryOpened(matchId);
    router.push(`${pathname}/ongoing-result/new/${firstStep}`);
  };

  const panels = (size: "phone" | "desktop") =>
    ([0, 1] as const).map((i) => (
      <ScorePanel
        key={i}
        index={i}
        name={sides.names[i]}
        wins={sides.wins[i]}
        of={matchesPerRound}
        total={i === 0 ? shownL : shownR}
        finalTotal={totals[i]}
        threshold={threshold}
        celebrate={celebrate === i}
        popPip={popPip === i}
        size={size}
      />
    ));

  // a tournament's table of one match has no "od 2"
  const matchLabel = matchesPerRound === 1 ? "Meč" : `Meč ${Math.min(sides.matchNumber, matchesPerRound)} od ${matchesPerRound}`;
  const finishButton = winner != null && (
    <PrimaryButton icon={<DoneRoundedIcon />} bg={teamColor[winner]} onClick={finish} loading={finishing}>
      Završi meč
    </PrimaryButton>
  );

  // the phone board's root shares its view-transition-name with the Započni igru card, which grows into it
  const boardSx = {viewTransitionName: "table", background: color.paper};

  if (loading)
    return isDesktop ? (
      <DesktopShell active="game" title="Meč">
        <CenteredSpinner />
      </DesktopShell>
    ) : (
      <Screen fill sx={boardSx}>
        <CenteredSpinner />
      </Screen>
    );

  if (loadError) {
    const body = <ErrorNote onRetry={loadError.retry ? load : undefined}>{loadError.text}</ErrorNote>;
    return isDesktop ? <DesktopShell active="game" title="Meč">{body}</DesktopShell> : <Screen>{body}</Screen>;
  }

  if (isDesktop) {
    const editIndex = editingId != null ? rows.findIndex((r) => r.id === editingId) + 1 : rows.length + 1;
    return (
      <DesktopShell
        active="game"
        compact={short}
        eyebrow={matchLabel}
        title={`${sides.names[0]} vs ${sides.names[1]}`}
        right={
          <Box sx={{display: "flex", alignItems: "center", gap: "10px"}}>
            <TimerChip clock={clock} />
            {targetFlag}
            {sides.tableNumber != null && (
              <Box
                sx={{display: "flex", alignItems: "center", gap: "10px", height: 44, px: "16px", borderRadius: "22px", background: color.white, fontSize: 15, fontWeight: 600, boxShadow: shadow.card}}
              >
                <TableRestaurantRoundedIcon sx={{fontSize: 20, color: color.navy}} />
                Stol {sides.tableNumber}
                {sides.roundNumber != null && ` · Kolo ${sides.roundNumber}`}
              </Box>
            )}
          </Box>
        }
      >
        <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0,1fr) 460px", gap: "20px"}}>
          <Box sx={{minHeight: 0, display: "flex", flexDirection: "column", gap: "14px"}}>
            <Box sx={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "14px"}}>{panels("desktop")}</Box>
            <HandList rows={rows} onOpen={openDesktop} selectedId={editingId} size="desktop" listRef={listRef} />
          </Box>
          {winner != null && editingId == null ? (
            <Box sx={{display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: "12px"}}>
              <Box sx={{p: "20px", borderRadius: "24px", background: color.white, display: "flex", flexDirection: "column", gap: "8px"}}>
                <Eyebrow>Kraj meča</Eyebrow>
                <Box sx={{fontSize: 17, fontWeight: 600}}>
                  Pobjednik meča: {sides.names[winner]}
                  {state.calledBy != null && " (s ovim dosta)"}. Klikni na igru za ispravak ili završi meč.
                </Box>
              </Box>
              {finishError && <ErrorNote>{finishError}</ErrorNote>}
              {finishButton}
            </Box>
          ) : clock.expired && !levelNow && editingId == null ? (
            <Box sx={{display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: "12px"}}>
              <TimeUpNote tied={false} />
            </Box>
          ) : (
            <HandEntryPanel
              matchId={matchId}
              sides={sides.sides}
              names={sides.names}
              handNumber={editIndex}
              editingId={editingId}
              onSaved={() => {
                setEditingId(null);
                load();
              }}
              onCancelEdit={() => setEditingId(null)}
            />
          )}
        </Box>
        {dostaPrompt}
      </DesktopShell>
    );
  }

  return (
    <Screen fill gap={0} sx={{...boardSx, pt: "calc(14px + env(safe-area-inset-top))"}}>
      <Box sx={{display: "flex", flexDirection: "column", gap: "12px", animation: "spFadeUp 320ms 120ms both"}}>
        <Box sx={{position: "relative", height: 44, display: "flex", alignItems: "center", justifyContent: "center"}}>
          <Box
            component="button"
            type="button"
            onClick={() => router.push("/", "back")}
            aria-label="Početni zaslon"
            sx={{
              ...buttonBase,
              position: "absolute",
              left: "-6px",
              top: 0,
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: color.white,
              color: color.navy,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: shadow.pill,
              "&:active": {transform: "scale(.94)"},
              "& svg": {fontSize: 24},
            }}
          >
            <HomeRoundedIcon />
          </Box>
          <Eyebrow>{matchLabel}</Eyebrow>
          <Box sx={{position: "absolute", right: "-6px", top: "6px", display: "flex", alignItems: "center", gap: "8px"}}>
            <TimerChip clock={clock} />
            {targetFlag}
          </Box>
        </Box>
        <Box sx={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "12px"}}>{panels("phone")}</Box>
      </Box>
      <HandList rows={rows} onOpen={openPhone} listRef={listRef} sx={{mt: "14px"}} />
      <Box sx={{pt: "14px", display: "flex", flexDirection: "column", gap: "10px"}}>
        {finishError && <ErrorNote>{finishError}</ErrorNote>}
        {clock.expired && !finishButton && <TimeUpNote tied={levelNow} />}
        {finishButton ||
          ((!clock.expired || levelNow) && (
            <PrimaryButton icon={<AddCircleRoundedIcon />} onClick={newHand} loading={opening != null}>
              Upiši igru
            </PrimaryButton>
          ))}
      </Box>
      <TimeWarning matchId={matchId} clock={clock} />
      {dostaPrompt}
    </Screen>
  );
}
