"use client";

import {getAdminComplaintsAPI, getMyComplaintsAPI} from "@/app/_fetchers/zalbe";
import useCan from "@/app/_hooks/useCan";
import useAuthStore from "@/app/_store/authStore";
import useZalbeStore from "@/app/_store/zalbeStore";
import {useCallback, useEffect, useState} from "react";

// how old a list may be before a screen that shows it asks again (Moje žalbe and the admin's list always ask)
const FRESH_MS = 60_000;

// The signed-in player's own complaints (Zajednica's row, the tab's dot, Moje žalbe). always: read on every mount.
export function useMyComplaints({enabled = true, always = false}: {enabled?: boolean; always?: boolean} = {}) {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const rows = useZalbeStore((s) => (s.userId === userId ? s.mine : null));
  const at = useZalbeStore((s) => (s.userId === userId ? s.mineAt : 0));
  const setMine = useZalbeStore((s) => s.setMine);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (userId == null) return;
    try {
      setMine(userId, await getMyComplaintsAPI());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Žalbe se nisu učitale.");
    }
  }, [userId, setMine]);
  useEffect(() => {
    if (!enabled || userId == null) return;
    if (always || Date.now() - at > FRESH_MS) void reload();
    // once per mount and player
  }, [enabled, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  return {rows: enabled ? rows : null, error, reload};
}

// Every player's complaints, for whoever manages them (the admin's list, its counts in the menu and on Večer)
export function useAllComplaints({always = false}: {always?: boolean} = {}) {
  const allowed = useCan("complaint.manage");
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const rows = useZalbeStore((s) => (s.userId === userId ? s.all : null));
  const at = useZalbeStore((s) => (s.userId === userId ? s.allAt : 0));
  const setAll = useZalbeStore((s) => s.setAll);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (userId == null || !allowed) return;
    try {
      setAll(userId, await getAdminComplaintsAPI());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Žalbe se nisu učitale.");
    }
  }, [userId, allowed, setAll]);
  useEffect(() => {
    if (!allowed || userId == null) return;
    if (always || Date.now() - at > FRESH_MS) void reload();
  }, [allowed, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  return {rows: allowed ? rows : null, error, reload, allowed};
}
