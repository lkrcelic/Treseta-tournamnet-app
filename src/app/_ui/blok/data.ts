"use client";

import {
  addBlokHandAPI,
  editBlokHandAPI,
  finishBlokGameAPI,
  getBlokGameAPI,
  getMiViAPI,
  importMiViAPI,
  nextMiViAPI,
  restartMiViAPI,
  setBlokDealingAPI,
  startMiViAPI,
} from "@/app/_fetchers/blok";
import type {BlokGameView, BlokSeriesRow} from "@/app/_interfaces/blok";
import {
  addHand,
  deviceGameView,
  type DeviceMiVi,
  deviceResultView,
  deviceSummary,
  editHand,
  finishGame,
  newMiVi,
  nextGame,
  parseDeviceMiVi,
  restartGame,
  setDealing,
} from "@/app/_lib/blok/device";
import type {BlokHandInput, BlokTarget, MatchEnd} from "@/app/_lib/blok/rules";
import type {DealDir, Seat} from "@/app/_lib/blok/dealer";
import useAuthStore from "@/app/_store/authStore";
import {checkSession} from "@/app/_bootstrap/sessionCheck";
import {useCallback, useEffect, useRef, useState} from "react";

// Trešeta blok's data on the phone: a guest's Mi · Vi in localStorage (answer 8), everything else from the server.

const DEVICE_KEY = "blok-mi-vi";

export function readDevice(): DeviceMiVi | null {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    return raw ? parseDeviceMiVi(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeDevice(s: DeviceMiVi | null) {
  try {
    if (s) localStorage.setItem(DEVICE_KEY, JSON.stringify(s));
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    // a phone that keeps nothing (private browsing): the partija lives until the page is closed
  }
}

// a guest's Mi · Vi as a row of Serije (Blok's home, Nastavi seriju)
export function deviceSeriesRow(): BlokSeriesRow | null {
  const d = readDevice();
  if (!d) return null;
  const s = deviceSummary(d);
  return {
    id: 0,
    kind: "MI_VI",
    target: d.target,
    declarations: d.declarations,
    sides: [
      {name: "Mi", teamId: null, photoUrl: null},
      {name: "Vi", teamId: null, photoUrl: null},
    ],
    viewerSide: 1,
    tally: s.wins,
    points: s.points,
    createdAt: d.createdAt,
    lastPlayedAt: s.lastPlayedAt,
    open: s.open ? {gameId: 0, ...s.open} : null,
    lastGameId: d.games.some((g) => g.winner != null) ? 0 : null,
  };
}

// Whether the player is logged in: true, false, or null while it isn't known yet. A phone that has never stored the
// user (the first visit after logging in elsewhere, a cleared phone) learns it from the session check that every app
// load makes; until then a logged-in player isn't taken for a guest (whose Mi · Vi is on the phone).
let checked: Promise<void> | null = null;
export function useSignedIn(): boolean | null {
  const stored = useAuthStore((s) => s.user != null);
  const [known, setKnown] = useState(stored);
  useEffect(() => {
    if (stored || known) return;
    let alive = true;
    (checked ??= checkSession()).finally(() => alive && setKnown(true));
    return () => {
      alive = false;
    };
  }, [stored, known]);
  return stored ? true : known ? false : null;
}

// A guest's Mi · Vi goes to the account at the first Blok visit after logging in (answer 42), and leaves the phone
let bringing: Promise<void> | null = null;
export function bringDeviceMiVi(): Promise<void> {
  const device = readDevice();
  if (!device) return Promise.resolve();
  bringing ??= importMiViAPI(device)
    .then(() => writeDevice(null))
    .finally(() => {
      bringing = null;
    });
  return bringing;
}

export type MiVi = {
  // undefined while loading; null without a Mi · Vi (with "result": without a finished partija)
  view: BlokGameView | null | undefined;
  error: string | null;
  guest: boolean;
  reload: () => Promise<void>;
  start: (target: BlokTarget, declarations: boolean, dealDir: DealDir, matchEnd: MatchEnd) => Promise<void>;
  // Tko miješa sljedeću igru? (dealer as side 1's phone sees the table; Mi · Vi is always side 1)
  setDealing: (dealer: Seat, dealDir: DealDir) => Promise<void>;
  // expectedHands: the hands the scorepad showed (a logged-in player's other phone may have added one)
  addHand: (hand: BlokHandInput, expectedHands: number | null) => Promise<void>;
  editHand: (handId: number, hand: BlokHandInput) => Promise<void>;
  finish: () => Promise<void>;
  restart: () => Promise<void>;
  next: () => Promise<void>;
};

// The player's Mi · Vi: the phone's for a guest, the server's for a logged-in player. Every action reads the data
// again, so the screen always shows what is saved. view is the partija on the scorepad, or with "result" the last
// finished one (its win screen, DECISIONS 125).
export function useMiVi(which: "current" | "result" = "current"): MiVi {
  const signedIn = useSignedIn();
  const guest = signedIn === false;
  const [view, setView] = useState<BlokGameView | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    if (signedIn == null) return;
    if (guest) {
      const d = readDevice();
      setView(d ? (which === "result" ? deviceResultView(d) : deviceGameView(d)) : null);
      return;
    }
    try {
      await bringDeviceMiVi().catch(() => undefined);
      setView(await getMiViAPI(which));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mi · Vi se nije učitao.");
    }
  }, [guest, signedIn, which]);

  useEffect(() => {
    reload();
  }, [reload]);

  // a guest's change: the pure rule on the phone's copy (it throws the rule's message)
  const onDevice = useCallback(
    async (change: (d: DeviceMiVi) => DeviceMiVi) => {
      const d = readDevice();
      if (!d) throw new Error("Mi · Vi više nije na ovom mobitelu.");
      writeDevice(change(d));
      await reload();
    },
    [reload]
  );
  const gameId = view?.id ?? null;
  const onServer = useCallback(
    async (call: () => Promise<unknown>) => {
      await call();
      await reload();
    },
    [reload]
  );

  return {
    view,
    error,
    guest,
    reload,
    start: (target, declarations, dealDir, matchEnd) =>
      guest
        ? (writeDevice(newMiVi(target, declarations, new Date(), dealDir, Math.random, matchEnd)), reload())
        : onServer(() => startMiViAPI(target, declarations, dealDir, matchEnd)),
    setDealing: (dealer, dealDir) => (guest ? onDevice((d) => setDealing(d, dealer, dealDir)) : onServer(() => setBlokDealingAPI(gameId!, dealer, dealDir))),
    addHand: (hand, expected) => (guest ? onDevice((d) => addHand(d, hand)) : onServer(() => addBlokHandAPI(gameId!, hand, expected))),
    editHand: (handId, hand) => (guest ? onDevice((d) => editHand(d, handId, hand)) : onServer(() => editBlokHandAPI(handId, hand))),
    finish: () => (guest ? onDevice((d) => finishGame(d)) : onServer(() => finishBlokGameAPI(gameId!))),
    restart: () => (guest ? onDevice((d) => restartGame(d)) : onServer(() => restartMiViAPI())),
    next: () => (guest ? onDevice((d) => nextGame(d)) : onServer(() => nextMiViAPI())),
  };
}

// A team partija, read again every 15 s and when the phone comes back to it while it is played: the other team's
// phone may enter hands too (answer 23), as at a league table
export function useBlokGame(id: number) {
  const [view, setView] = useState<BlokGameView | null>(null);
  const [error, setError] = useState<{text: string; status: number | null} | null>(null);
  const finished = view?.winner != null;
  const alive = useRef(true);

  const reload = useCallback(async () => {
    try {
      const v = await getBlokGameAPI(id);
      if (alive.current) {
        setView(v);
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError({text: e instanceof Error ? e.message : "Partija se nije učitala.", status: (e as {status?: number}).status ?? null});
    }
  }, [id]);

  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  useEffect(() => {
    if (finished) return;
    const tick = () => document.visibilityState === "visible" && reload();
    const t = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload, finished]);

  return {view, error, reload};
}

// a small read for a page: the data, its error and a reload (null data while loading)
export function useRead<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  const reload = useCallback(async () => {
    setError(null);
    try {
      setData(await run());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Učitavanje nije uspjelo.");
    }
  }, [run]);
  useEffect(() => {
    reload();
  }, [reload]);
  return {data, error, reload, setData};
}
