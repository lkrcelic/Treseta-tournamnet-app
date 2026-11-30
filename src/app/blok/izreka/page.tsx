"use client";

import {sendSayingAPI} from "@/app/_fetchers/blok";
import type {SayingView} from "@/app/_interfaces/blok";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color, font, shadow} from "@/app/_styles/tokens";
import {SUIT_NAME, SuitMark} from "@/app/_ui/blok/BlokParts";
import {BlokSubPage, SectionTitle} from "@/app/_ui/blok/Settings";
import {ActionBar, buttonBase, ErrorNote, OutlineButton, PrimaryButton, Screen, SwitchRow} from "@/app/_ui/sp";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Nova izreka (canvas BlokIzrekaBojaA, note izr): up to 120 characters, the card's suit (Treseta's: Špade · Kope · Bate · Dinari, the
// picked one cream with a navy edge), Prikaži moj username (on by default), how it will look, and Pošalji izreku → Hvala
// (BlokIzrekaPoslano). It waits for an admin (decision 2), then takes its turn as Izreka dana (answer 18). Needs a
// login.

const MAX = 120;
const SUITS: SayingView["suit"][] = ["SPADE", "KOPE", "BATE", "DINARI"];

function SayingPreview({text, suit, username}: {text: string; suit: SayingView["suit"]; username: string | null}) {
  return (
    <Box sx={{display: "flex", alignItems: "center", gap: "12px"}}>
      <SuitMark suit={suit} height={44} />
      <Box sx={{display: "flex", flexDirection: "column", gap: "8px", minWidth: 0}}>
        <Box component="span" sx={{fontFamily: font.display, fontSize: 19, fontWeight: 800, lineHeight: 1.15, overflowWrap: "anywhere"}}>
          „{text.trim() || "…"}”
        </Box>
        {username && (
          <Box component="span" sx={{fontSize: 14, fontWeight: 600, color: color.muted}}>
            @{username}
          </Box>
        )}
      </Box>
    </Box>
  );
}

export default function NewSayingPage() {
  const router = useTransitionRouter();
  const username = useAuthStore((s) => s.user?.username ?? null);
  const [text, setText] = useState("");
  const [suit, setSuit] = useState<SayingView["suit"]>("SPADE");
  const [showName, setShowName] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{text: string; suit: SayingView["suit"]; username: string | null} | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await sendSayingAPI({text: text.trim(), suit, showUsername: showName});
      setSent({text: text.trim(), suit, username: showName ? username : null});
      setText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Izreka nije poslana.");
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <Screen gap={12} sx={{justifyContent: "center"}}>
        <Box sx={{flex: 1}} />
        <Box sx={{display: "flex", flexDirection: "column", alignItems: "center", gap: "14px", textAlign: "center", px: "12px"}}>
          <Box component="span" aria-hidden sx={{width: 72, height: 72, borderRadius: "50%", background: color.sideGreen, color: color.green, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 38}}}>
            <CheckRoundedIcon />
          </Box>
          <Box component="h1" sx={{m: 0, fontFamily: font.display, fontSize: 30, fontWeight: 800, letterSpacing: "-.02em"}}>
            {username ? `Hvala, ${username}!` : "Hvala!"}
          </Box>
          <Box component="p" sx={{m: 0, fontSize: 16, lineHeight: 1.45, color: color.muted}}>
            Izreka je poslana. Kad je admin odobri i dođe na red, bit će izreka dana na Bloku{sent.username ? ", s tvojim usernameom" : ""}.
          </Box>
        </Box>
        <Box sx={{background: color.white, borderRadius: "22px", boxShadow: shadow.card, p: "16px 18px", mt: "10px"}}>
          <SayingPreview {...sent} />
        </Box>
        <Box sx={{flex: 1}} />
        <OutlineButton onClick={() => setSent(null)}>Dodaj još jednu</OutlineButton>
        <PrimaryButton onClick={() => router.push("/blok", "back")}>Natrag na Blok</PrimaryButton>
      </Screen>
    );
  }

  return (
    <BlokSubPage title="Nova izreka" gap={12}>
      <SectionTitle>Izreka</SectionTitle>
      <Box sx={{position: "relative", background: color.white, borderRadius: "20px", border: `2px solid ${color.navy}`, p: "14px 16px 26px"}}>
        <Box
          component="textarea"
          aria-label="Izreka"
          maxLength={MAX}
          rows={2}
          value={text}
          placeholder="Npr. Tko ne broji karte, broji tuđe pobjede."
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value.replace(/\n/g, " "))}
          sx={{width: "100%", border: 0, outline: 0, resize: "none", background: "none", font: "inherit", fontFamily: font.display, fontSize: 20, fontWeight: 800, lineHeight: 1.25, color: color.ink, p: 0}}
        />
        <Box component="span" aria-live="polite" sx={{position: "absolute", right: 14, bottom: 8, fontSize: 12, color: color.muted}}>
          {text.length} / {MAX}
        </Box>
      </Box>
      <SectionTitle>Boja karte</SectionTitle>
      <Box role="radiogroup" aria-label="Boja karte" sx={{display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: "8px"}}>
        {SUITS.map((s) => {
          const on = suit === s;
          return (
            <Box
              key={s}
              component="button"
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSuit(s)}
              sx={{...buttonBase, height: 84, borderRadius: "16px", background: on ? color.cream2 : color.white, boxShadow: on ? `inset 0 0 0 2px ${color.navy}` : shadow.card, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: "6px", pb: "10px", fontSize: 13, fontWeight: 600, color: color.ink}}
            >
              <SuitMark suit={s} height={38} />
              {SUIT_NAME[s]}
            </Box>
          );
        })}
      </Box>
      <SwitchRow checked={showName} onChange={setShowName} onColor={color.green} sx={{background: color.white, borderRadius: "18px", boxShadow: shadow.card}}>
        <Box component="span" sx={{display: "flex", flexDirection: "column", textAlign: "left"}}>
          <Box component="span" sx={{fontSize: 16, fontWeight: 600}}>
            Prikaži moj username
          </Box>
          <Box component="span" sx={{fontSize: 13, color: color.muted}}>
            {showName && username ? `Ispod izreke piše @${username}` : "Izreka ide bez imena"}
          </Box>
        </Box>
      </SwitchRow>
      <SectionTitle>Ovako će izgledati</SectionTitle>
      <Box sx={{background: color.paper2, borderRadius: "20px", border: `1px solid ${color.line}`, p: "14px 16px", display: "flex", flexDirection: "column", gap: "8px"}}>
        <Box component="span" sx={{fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
          Izreka dana
        </Box>
        <SayingPreview text={text} suit={suit} username={showName ? username : null} />
      </Box>
      <ActionBar
        note={
          <Box component="span" sx={{display: "inline-flex", alignItems: "center", gap: "6px"}}>
            <InfoOutlinedIcon aria-hidden sx={{fontSize: 15}} />
            Neprimjerene izreke neće se pojaviti na Bloku.
          </Box>
        }
      >
        {error && <ErrorNote>{error}</ErrorNote>}
        <PrimaryButton onClick={send} loading={busy} disabled={!text.trim()}>
          Pošalji izreku
        </PrimaryButton>
      </ActionBar>
    </BlokSubPage>
  );
}
