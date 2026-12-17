"use client";

import type {AdminComplaintRow, ComplaintRow, ComplaintThread} from "@/app/_interfaces/zalbe";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {byDay, type ComplaintState, complaintState, STATE_LABEL, TEXT_MAX, timeLabel, whenLabel} from "@/app/_lib/zalbe/rules";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {buttonBase, Card, ellipsis, InitialsAvatar} from "@/app/_ui/sp";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import {Box, SxProps, Theme} from "@mui/material";
import React, {useId, useState} from "react";

// Knjiga žalbi's parts (canvas "Z3–Z7 · Knjiga žalbi · igrač" and "ZA1–ZA3 · admin"): the state pill, a list row, the
// thread of messages and the field to write in.

const PILL: Record<ComplaintState, {bg: string; ink: string}> = {
  new: {bg: color.red, ink: color.white},
  waiting: {bg: tint.navy[8], ink: color.navy},
  answered: {bg: tint.green[13], ink: color.green},
  resolved: {bg: tint.navy[7], ink: color.muted},
};

export function StatePill({state}: {state: ComplaintState}) {
  return (
    <Box
      component="span"
      sx={{flex: "none", height: 24, px: "9px", borderRadius: "12px", display: "inline-flex", alignItems: "center", gap: "4px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", background: PILL[state].bg, color: PILL[state].ink, "& svg": {fontSize: 14}}}
    >
      {state === "resolved" && <CheckRoundedIcon aria-hidden />}
      {STATE_LABEL[state]}
    </Box>
  );
}

// the red count (Čekaju, the menu, Zajednica's row): a small circle, wider for two digits
export function CountBadge({n, label, sx}: {n: number; label?: string; sx?: SxProps<Theme>}) {
  return (
    <Box
      component="span"
      aria-label={label}
      sx={[
        {flex: "none", minWidth: 20, height: 20, px: "6px", boxSizing: "border-box", borderRadius: "10px", background: color.red, color: color.white, fontSize: 12, fontWeight: 700, lineHeight: 1, display: "inline-flex", alignItems: "center", justifyContent: "center"},
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {n}
    </Box>
  );
}

const rowSx = {
  ...buttonBase,
  display: "flex",
  alignItems: "center",
  gap: "12px",
  p: "12px 16px",
  textDecoration: "none",
  color: color.ink,
  textAlign: "left" as const,
  width: "100%",
  boxSizing: "border-box" as const,
  "& + &": {borderTop: `1px solid ${tint.navy[8]}`},
  "&:active": {background: color.paper2},
};

// a row of Moje žalbe: the title, then its state and when it last moved
export function PlayerRow({row, href}: {row: ComplaintRow; href: string}) {
  const state = complaintState(row);
  return (
    <Box component={TransitionLink} href={href} sx={rowSx}>
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px"}}>
        <Box component="strong" sx={{fontSize: 15, fontWeight: 700, ...ellipsis}}>
          {row.title}
        </Box>
        <Box component="span" sx={{display: "flex", alignItems: "center", gap: "8px", fontSize: 13, color: color.muted, minWidth: 0}}>
          <StatePill state={state} />
          <Box component="span" sx={ellipsis}>
            {whenLabel(state === "resolved" && row.resolvedAt ? row.resolvedAt : row.lastMessageAt)}
          </Box>
        </Box>
      </Box>
      <ChevronRightRoundedIcon aria-hidden sx={{flex: "none", fontSize: 20, color: color.faint}} />
    </Box>
  );
}

// a row of the admin's list: the player, the title, when, and how many of the player's messages wait
export function AdminRow({row, href, onPick, selected}: {row: AdminComplaintRow; href?: string; onPick?: () => void; selected?: boolean}) {
  const inner = (
    <>
      <InitialsAvatar name={row.player.name} src={row.player.photoUrl} size={40} />
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
        <Box component="strong" sx={{fontSize: 15, fontWeight: 700, ...ellipsis}}>
          {row.title}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.muted, ...ellipsis}}>
          {row.player.name} · {whenLabel(row.lastMessageAt)}
        </Box>
      </Box>
      {row.waiting > 0 ? (
        <CountBadge n={row.waiting} label={row.waiting === 1 ? "1 nova poruka" : `${row.waiting} novih poruka`} />
      ) : row.status === "RESOLVED" ? (
        <StatePill state="resolved" />
      ) : null}
    </>
  );
  const sx = {...rowSx, background: selected ? color.cream2 : "transparent", "&:hover": onPick ? {background: selected ? color.cream2 : color.paper2} : undefined};
  return onPick ? (
    <Box component="button" type="button" onClick={onPick} aria-current={selected || undefined} sx={sx}>
      {inner}
    </Box>
  ) : (
    <Box component={TransitionLink} href={href} sx={sx}>
      {inner}
    </Box>
  );
}

// a list of rows under a small label (Otvorene, Riješene)
export function RowGroup({label, children}: {label?: string; children: React.ReactNode}) {
  const id = useId();
  return (
    <Box component="section" aria-labelledby={label ? id : undefined} sx={{display: "flex", flexDirection: "column", gap: "8px", flex: "none"}}>
      {label && (
        <Box component="h2" id={id} sx={{m: 0, px: "4px", pt: "6px", fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
          {label}
        </Box>
      )}
      <Card sx={{p: 0, overflow: "hidden"}}>{children}</Card>
    </Box>
  );
}

// the complaint's title, its state and when it was opened (or the player, for the admin)
export function ThreadHead({thread, admin}: {thread: ComplaintThread; admin: boolean}) {
  return (
    <Box sx={{display: "flex", flexDirection: "column", gap: "8px", px: "4px", flex: "none"}}>
      <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800, lineHeight: 1.2, letterSpacing: "-.01em", overflowWrap: "anywhere"}}>
        {thread.title}
      </Box>
      {admin ? (
        <Box sx={{display: "flex", alignItems: "center", gap: "8px", minWidth: 0}}>
          <InitialsAvatar name={thread.player.name} src={thread.player.photoUrl} size={28} />
          <Box component="span" sx={{fontSize: 14, fontWeight: 600, ...ellipsis}}>
            {thread.player.name}
          </Box>
          {thread.player.teams.length > 0 && (
            <Box component="span" sx={{fontSize: 13, color: color.muted, ...ellipsis}}>
              · {thread.player.teams.join(", ")}
            </Box>
          )}
          {thread.status === "RESOLVED" && <StatePill state="resolved" />}
        </Box>
      ) : (
        <Box sx={{display: "flex", alignItems: "center", gap: "8px"}}>
          <StatePill state={complaintState(thread)} />
          <Box component="span" sx={{fontSize: 13, color: color.muted}}>
            Otvorena {whenLabel(thread.createdAt)}
          </Box>
        </Box>
      )}
    </Box>
  );
}

// The messages, by day: the viewer's own on the right (navy), the other side's on the left (white)
export function Messages({thread}: {thread: ComplaintThread}) {
  const mineSide = (fromAdmin: boolean) => (thread.mine ? !fromAdmin : fromAdmin);
  const other = thread.mine ? "Admin" : thread.player.name;
  return (
    <Box component="ol" aria-label="Poruke" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: "10px"}}>
      {byDay(thread.messages).map((g) => (
        <React.Fragment key={g.day + g.messages[0].id}>
          <Box component="li" aria-hidden sx={{alignSelf: "center", fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: color.faint, pt: "4px"}}>
            {g.day}
          </Box>
          {g.messages.map((m) => {
            const mine = mineSide(m.fromAdmin);
            return (
              <Box component="li" key={m.id} sx={{maxWidth: "82%", alignSelf: mine ? "flex-end" : "flex-start", display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start", gap: "4px"}}>
                <Box component="span" sx={{fontSize: 12, fontWeight: 600, color: color.muted, px: "6px"}}>
                  {mine ? timeLabel(m.createdAt) : `${other} · ${timeLabel(m.createdAt)}`}
                </Box>
                <Box
                  component="p"
                  sx={{
                    m: 0,
                    p: "10px 14px",
                    fontSize: 15,
                    lineHeight: 1.4,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    borderRadius: "18px",
                    ...(mine ? {background: color.navy, color: color.white, borderBottomRightRadius: "6px"} : {background: color.white, color: color.ink, boxShadow: shadow.card, borderBottomLeftRadius: "6px"}),
                  }}
                >
                  {m.text}
                </Box>
              </Box>
            );
          })}
        </React.Fragment>
      ))}
      {thread.status === "RESOLVED" && thread.resolvedAt && (
        <Box component="li" sx={{alignSelf: "center", display: "flex", alignItems: "center", gap: "6px", p: "6px 12px", borderRadius: "12px", background: tint.navy[7], fontSize: 12.5, fontWeight: 600, color: color.muted, "& svg": {fontSize: 14}}}>
          <LockRoundedIcon aria-hidden />
          Admin je zatvorio žalbu · {whenLabel(thread.resolvedAt)}
        </Box>
      )}
    </Box>
  );
}

// The field to write in and the round send button. Sends with the button only (Enter makes a new line).
export function Composer({placeholder, onSend, sx}: {placeholder: string; onSend: (text: string) => Promise<void>; sx?: SxProps<Theme>}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(text);
      setText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Poruka nije poslana.");
    }
    setBusy(false);
  };
  const left = TEXT_MAX - text.length;
  return (
    <Box sx={[{flex: "none", display: "flex", flexDirection: "column", gap: "6px"}, ...(Array.isArray(sx) ? sx : [sx])]}>
      {error && (
        <Box role="alert" sx={{fontSize: 14, fontWeight: 600, color: color.red, px: "6px"}}>
          {error}
        </Box>
      )}
      <Box sx={{display: "flex", alignItems: "flex-end", gap: "8px"}}>
        <Box component="label" htmlFor={id} sx={{position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)"}}>
          Poruka
        </Box>
        <Box
          component="textarea"
          id={id}
          rows={1}
          value={text}
          maxLength={TEXT_MAX}
          placeholder={placeholder}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value)}
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 46,
            maxHeight: 140,
            fieldSizing: "content",
            resize: "none",
            boxSizing: "border-box",
            p: "11px 16px",
            borderRadius: "23px",
            border: `1.5px solid ${color.border}`,
            background: color.paper2,
            fontFamily: "inherit",
            fontSize: 16,
            lineHeight: 1.35,
            color: color.ink,
            outline: "none",
            "&:focus": {borderColor: color.navy, background: color.white},
          }}
        />
        <Box
          component="button"
          type="button"
          aria-label="Pošalji"
          onClick={send}
          disabled={busy || !text.trim()}
          aria-busy={busy || undefined}
          sx={{...buttonBase, width: 46, height: 46, flex: "none", borderRadius: "50%", background: color.navy, color: color.white, display: "flex", alignItems: "center", justifyContent: "center", "&:disabled": {opacity: 0.4}, "& svg": {fontSize: 22}}}
        >
          <SendRoundedIcon />
        </Box>
      </Box>
      {left < 100 && (
        <Box component="span" sx={{alignSelf: "flex-end", fontSize: 12, color: color.muted, pr: "54px"}}>
          {left} znakova
        </Box>
      )}
    </Box>
  );
}
