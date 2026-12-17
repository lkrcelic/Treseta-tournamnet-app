"use client";

import {getComplaintAPI, resolveComplaintAPI, sendComplaintMessageAPI, ZalbeError} from "@/app/_fetchers/zalbe";
import useEvery from "@/app/_hooks/useEvery";
import type {ComplaintThread} from "@/app/_interfaces/zalbe";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import useZalbeStore from "@/app/_store/zalbeStore";
import {color} from "@/app/_styles/tokens";
import {ConfirmSheet, EmptyState, ErrorNote, LoadingRows, OutlineButton} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import {Box} from "@mui/material";
import React, {useCallback, useEffect, useRef, useState} from "react";
import {Composer, Messages, ThreadHead} from "./ZalbeParts";

// how often an open thread reads new messages while it is in front
const POLL_MS = 20_000;

// One complaint (canvas Z6, Z7, ZA2, ZA3's right side): its head, the messages and, while it is open, the field to
// write in; the admin also has Označi kao riješenu. A resolved one is only read: the player gets Nova žalba instead.
// layout: the phone's own screen ("screen": the messages scroll, the field sits at the bottom) or a pane of the
// computer ("pane", the same inside the frame it is given).
export function useThread(id: number) {
  const [thread, setThread] = useState<ComplaintThread | null>(null);
  const [error, setError] = useState<{message: string; missing: boolean} | null>(null);
  const load = useCallback(async () => {
    try {
      const t = await getComplaintAPI(id);
      setThread(t);
      setError(null);
      // the player has read it: the row and the dot follow without asking the server again
      if (t.mine) {
        const s = useZalbeStore.getState();
        if (s.mine) useZalbeStore.setState({mine: s.mine.map((r) => (r.id === id ? {...r, playerReadAt: new Date().toISOString()} : r))});
      }
    } catch (e) {
      setError({message: e instanceof Error ? e.message : "Žalba se nije učitala.", missing: e instanceof ZalbeError && e.status === 404});
    }
  }, [id]);
  useEffect(() => {
    setThread(null);
    setError(null);
    void load();
  }, [load]);
  useEvery(thread?.status === "OPEN" ? POLL_MS : undefined, () => void load());
  return {thread, error, load};
}

export function ZalbaThread({id, onChanged}: {id: number; onChanged?: () => void}) {
  const router = useTransitionRouter();
  const {thread, error, load} = useThread(id);
  const [confirm, setConfirm] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const count = thread?.messages.length ?? 0;
  // a new message (or the thread opening) shows the last one
  useEffect(() => {
    if (count > 0) endRef.current?.scrollIntoView({block: "end"});
  }, [count]);

  if (error && !thread) {
    return error.missing ? <EmptyState>Žalba ne postoji.</EmptyState> : <ErrorNote onRetry={load}>{error.message}</ErrorNote>;
  }
  if (!thread) return <LoadingRows rows={3} height={80} />;

  const admin = !thread.mine;
  const send = async (text: string) => {
    await sendComplaintMessageAPI(id, text);
    await load();
    onChanged?.();
  };
  const resolve = async () => {
    setResolving(true);
    setResolveError(null);
    try {
      await resolveComplaintAPI(id);
      setConfirm(false);
      await load();
      onChanged?.();
    } catch (e) {
      setResolveError(e instanceof Error ? e.message : "Žalba nije spremljena.");
    }
    setResolving(false);
  };
  const firstName = thread.player.name.split(" ")[0];

  return (
    <>
      <Box sx={{flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "14px", mx: "-20px", px: "20px", pb: "8px"}}>
        <ThreadHead thread={thread} admin={admin} />
        <Messages thread={thread} />
        {admin && thread.status === "OPEN" && (
          <OutlineButton height={46} onClick={() => setConfirm(true)} sx={{flex: "none", fontSize: 15, borderRadius: "14px", border: `1.5px solid ${color.borderStrong}`, background: color.white}}>
            <CheckRoundedIcon aria-hidden sx={{fontSize: 20}} />
            Označi kao riješenu
          </OutlineButton>
        )}
        <div ref={endRef} />
      </Box>
      {thread.status === "OPEN" ? (
        <Composer placeholder={admin ? `Odgovori ${firstName}…` : "Napiši poruku…"} onSend={send} sx={{pt: "4px"}} />
      ) : admin ? (
        <Box component="p" sx={{m: 0, flex: "none", textAlign: "center", fontSize: 13, color: color.muted}}>
          Žalba je riješena. Igrač za novo pitanje otvara novu žalbu.
        </Box>
      ) : (
        <Box sx={{flex: "none", display: "flex", flexDirection: "column", gap: "10px"}}>
          <Box component="p" sx={{m: 0, textAlign: "center", fontSize: 13, color: color.muted}}>
            Žalba je riješena. Za novo pitanje otvori novu žalbu.
          </Box>
          <OutlineButton onClick={() => router.push("/zalbe/nova")} sx={{fontSize: 17, borderRadius: "28px", border: `1.5px solid ${color.borderStrong}`, background: color.white}}>
            <AddRoundedIcon aria-hidden />
            Nova žalba
          </OutlineButton>
        </Box>
      )}
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Označiti žalbu kao riješenu?"
        text="Igrač je i dalje može čitati, ali više ne može pisati u nju."
        action="Označi kao riješenu"
        icon={<CheckRoundedIcon />}
        danger={false}
        onConfirm={resolve}
        busy={resolving}
        error={resolveError}
      />
    </>
  );
}
