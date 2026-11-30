"use client";

import {decideSayingAPI, getAdminSayingsAPI} from "@/app/_fetchers/blok";
import type {SayingAdminRow} from "@/app/_interfaces/blok";
import useCan from "@/app/_hooks/useCan";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {displayDate} from "@/app/_lib/ui/text";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {SuitMark} from "@/app/_ui/blok/BlokParts";
import {useRead} from "@/app/_ui/blok/data";
import {Card, DesktopOnlyNote, DesktopShell, EmptyState, ErrorNote, LoadingRows, OutlineButton, SolidButton} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React, {useEffect, useRef, useState} from "react";

// Izreke (the admin's, on the computer only: REDESIGN_PLAN.md decision 2 and answer 40): the sayings players sent for
// Trešeta blok's Izreka dana. Those waiting first, each with Odobri and Odbij; then those decided, which can be decided
// again. An approved saying takes its turn as Izreka dana in the order of approval (answer 18). Anyone else is sent to
// Početna; the phone says it is on the computer.
export default function SayingsRoute() {
  const allowed = useCan("saying.manage");
  const isDesktop = useIsDesktop();
  const user = useAuthStore((s) => s.user);
  const router = useTransitionRouter();
  const notAllowed = user != null && (user.can != null || user.is_admin != null) && !allowed;
  const left = useRef(false);
  useEffect(() => {
    if (!notAllowed || left.current) return;
    left.current = true;
    router.replace("/", "back");
  }, [notAllowed, router]);
  if (!allowed) return null;
  return isDesktop ? <SayingsDesktop /> : <DesktopOnlyNote />;
}

const STATUS: Record<SayingAdminRow["status"], {label: string; ink: string; bg: string}> = {
  PENDING: {label: "Čeka", ink: color.ochre, bg: tint.gold[16]},
  APPROVED: {label: "Odobrena", ink: color.green, bg: tint.green[13]},
  REJECTED: {label: "Odbijena", ink: color.red, bg: tint.red[10]},
};

function SayingsDesktop() {
  const {data, error, reload, setData} = useRead(getAdminSayingsAPI, []);
  const [busy, setBusy] = useState<number | null>(null);
  const [actionError, setActionError] = useState<{id: number; text: string} | null>(null);
  const pending = (data ?? []).filter((s) => s.status === "PENDING");
  const decided = (data ?? []).filter((s) => s.status !== "PENDING");

  const decide = async (s: SayingAdminRow, status: "APPROVED" | "REJECTED") => {
    setBusy(s.id);
    setActionError(null);
    try {
      await decideSayingAPI(s.id, status);
      setData(await getAdminSayingsAPI());
    } catch (e) {
      setActionError({id: s.id, text: e instanceof Error ? e.message : "Izreka nije spremljena."});
    }
    setBusy(null);
  };

  const row = (s: SayingAdminRow) => (
    <Box component="li" key={s.id} sx={{display: "flex", alignItems: "center", gap: "16px", p: "14px 18px", borderTop: `1px solid ${color.line}`, "&:first-of-type": {borderTop: "none"}}}>
      <SuitMark suit={s.suit} height={40} />
      <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px"}}>
        <Box component="span" sx={{fontFamily: font.display, fontSize: 18, fontWeight: 800, lineHeight: 1.2, overflowWrap: "anywhere"}}>
          „{s.text}”
        </Box>
        <Box component="span" sx={{fontSize: 13.5, color: color.muted}}>
          {s.author ?? "Obrisani igrač"}
          {s.username ? ` · @${s.username}` : ""}
          {s.showUsername ? "" : " · bez usernamea na Bloku"} · poslano {displayDate(s.createdAt)}
          {s.decidedAt ? ` · ${STATUS[s.status].label.toLowerCase()} ${displayDate(s.decidedAt)}` : ""}
        </Box>
        {actionError?.id === s.id && <ErrorNote>{actionError.text}</ErrorNote>}
      </Box>
      <Box component="span" sx={{flex: "none", height: 26, px: "10px", borderRadius: "13px", background: STATUS[s.status].bg, color: STATUS[s.status].ink, fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center"}}>
        {STATUS[s.status].label}
      </Box>
      <Box sx={{flex: "none", display: "flex", gap: "8px"}}>
        {s.status !== "APPROVED" && (
          <SolidButton height={40} loading={busy === s.id} onClick={() => decide(s, "APPROVED")} aria-label={`Odobri: ${s.text}`}>
            Odobri
          </SolidButton>
        )}
        {s.status !== "REJECTED" && (
          <OutlineButton height={40} tone={color.red} disabled={busy === s.id} onClick={() => decide(s, "REJECTED")} aria-label={`Odbij: ${s.text}`}>
            Odbij
          </OutlineButton>
        )}
      </Box>
    </Box>
  );

  return (
    <DesktopShell active="sayings" eyebrow="Admin" title="Izreke">
      <Box sx={{maxWidth: 980, display: "flex", flexDirection: "column", gap: "18px"}}>
        <Box component="p" sx={{m: 0, fontSize: 15, color: color.ink2, lineHeight: 1.5}}>
          Izreke koje igrači pošalju za Izreku dana u Trešeta bloku. Odobrene dolaze na red jedna po danu, redom kojim su odobrene, pa ispočetka.
        </Box>
        {error ? (
          <ErrorNote onRetry={reload}>{error}</ErrorNote>
        ) : !data ? (
          <LoadingRows rows={4} height={72} />
        ) : (
          <>
            <Section title={`Čekaju odobrenje (${pending.length})`}>{pending.length ? pending.map(row) : <Box component="li"><EmptyState>Nijedna izreka ne čeka.</EmptyState></Box>}</Section>
            {decided.length > 0 && <Section title="Odlučene">{decided.map(row)}</Section>}
          </>
        )}
      </Box>
    </DesktopShell>
  );
}

function Section({title, children}: {title: string; children: React.ReactNode}) {
  return (
    <Box component="section" aria-label={title} sx={{display: "flex", flexDirection: "column", gap: "8px"}}>
      <Box component="h2" sx={{m: 0, fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
        {title}
      </Box>
      <Card sx={{boxShadow: shadow.card, borderRadius: "20px", p: 0}}>
        <Box component="ul" sx={{listStyle: "none", m: 0, p: 0}}>
          {children}
        </Box>
      </Card>
    </Box>
  );
}
