"use client";

import {useBackToClose} from "@/app/_hooks/useBackToClose";
import {longDate, sideInitials} from "@/app/_lib/blok/view";
import {color, font, teamColor, tint} from "@/app/_styles/tokens";
import {BRAND} from "@/app/_lib/brand";
import {buttonBase} from "@/app/_ui/sp";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import {Box, Modal} from "@mui/material";
import React, {useState} from "react";
import {Cup, type ResultData, ResultSides, ResultStats, STAT_ROWS} from "./Result";

// Podijeli (canvas BlokDijeli, BlokDijeliUkupno, note d4): the result as a picture for a WhatsApp group or an Instagram
// story, with the app's name, in three looks (Svijetla · Plava · Krem); Spremi sliku, Pošalji (the phone's sharing with
// the picture) and Poveznica (the public page's link, answer 9; a guest's Mi · Vi has none, so it isn't offered).

export type ShareLook = "svijetla" | "plava" | "krem";
const LOOKS: {key: ShareLook; label: string}[] = [
  {key: "svijetla", label: "Svijetla"},
  {key: "plava", label: "Plava"},
  {key: "krem", label: "Krem"},
];

function lookColors(look: ShareLook, leader: 0 | 1 | null) {
  if (look === "plava") return {top: color.navy, bottom: color.navy, brand: color.cream, small: tint.white[70]};
  if (look === "krem") return {top: color.cream, bottom: color.cream, brand: color.navy, small: color.muted};
  // solid colours: the card sits on the dark sheet, and the picture has nothing under it
  return {top: leader == null ? color.lineFill : leader === 0 ? color.sideGreen : color.sideRed, bottom: color.paper2, brand: color.navy, small: color.muted};
}

// The card as the picture shows it (and the public page, at full width)
export function ShareCard({data, lastPlayedAt, look = "svijetla", sx}: {data: ResultData; lastPlayedAt: string; look?: ShareLook; sx?: object}) {
  const c = lookColors(look, data.leader);
  return (
    <Box sx={{borderRadius: "24px", background: `linear-gradient(to bottom, ${c.top}, ${c.bottom})`, p: "18px 16px", display: "flex", flexDirection: "column", gap: "10px", ...sx}}>
      <Box component="span" sx={{fontFamily: font.display, fontSize: 15, fontWeight: 800, color: c.brand}}>
        {BRAND.name}
      </Box>
      <Box sx={{display: "flex", flexDirection: "column", alignItems: "center", gap: "6px"}}>
        <Cup leader={data.leader} size={52} />
        <Box component="span" sx={{fontSize: 10, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: c.small}}>
          {data.settings}
        </Box>
      </Box>
      <ResultSides data={data} compact />
      <ResultStats data={data} compact title />
      <Box component="span" sx={{fontSize: 10, color: c.small, pt: "8px"}}>
        Zadnja igra {longDate(new Date(lastPlayedAt))}
      </Box>
    </Box>
  );
}

// ---------- the picture, drawn on a canvas (1080 × 1920, a story) ----------

const W = 300;
const H = 533;
const SCALE = 1080 / W;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCup(ctx: CanvasRenderingContext2D, cx: number, cy: number, ink: string) {
  ctx.fillStyle = color.white;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  // bowl
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 11);
  ctx.lineTo(cx + 9, cy - 11);
  ctx.lineTo(cx + 9, cy - 4);
  ctx.quadraticCurveTo(cx + 9, cy + 5, cx, cy + 5);
  ctx.quadraticCurveTo(cx - 9, cy + 5, cx - 9, cy - 4);
  ctx.closePath();
  ctx.fill();
  // handles
  ctx.beginPath();
  ctx.arc(cx - 9, cy - 5, 4.5, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 9, cy - 5, 4.5, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  // stem and base
  ctx.fillRect(cx - 1.5, cy + 5, 3, 5);
  roundRect(ctx, cx - 7, cy + 10, 14, 3.5, 1.5);
  ctx.fill();
}

export async function drawShareImage(data: ResultData, lastPlayedAt: string, look: ShareLook): Promise<Blob> {
  try {
    await document.fonts.ready;
  } catch {
    // the system fonts then
  }
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Slika se ne može napraviti na ovom uređaju.");
  ctx.scale(SCALE, SCALE);
  const c = lookColors(look, data.leader);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, c.top);
  bg.addColorStop(1, c.bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const display = (size: number) => `800 ${size}px ${font.display}`;
  const body = (size: number, weight = 600) => `${weight} ${size}px ${font.body}`;

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = c.brand;
  ctx.font = display(16);
  ctx.textAlign = "left";
  ctx.fillText(BRAND.name, 18, 36);

  drawCup(ctx, W / 2, 92, data.leader == null ? color.faint : teamColor[data.leader]);
  ctx.fillStyle = c.small;
  ctx.font = body(9.5, 700);
  ctx.textAlign = "center";
  ctx.fillText(data.settings.toUpperCase(), W / 2, 138);

  // the sides
  ctx.fillStyle = color.white;
  roundRect(ctx, 14, 152, W - 28, 116, 14);
  ctx.fill();
  ([0, 1] as const).forEach((i) => {
    const y = 152 + 29 + i * 58;
    if (i) {
      ctx.fillStyle = color.line;
      ctx.fillRect(26, 152 + 58, W - 52, 1);
    }
    ctx.fillStyle = i === 0 ? color.sideGreen : color.sideRed;
    ctx.beginPath();
    ctx.arc(42, y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = teamColor[i];
    ctx.font = body(10, 800);
    ctx.textAlign = "center";
    ctx.fillText(sideInitials(data.names[i]).toUpperCase(), 42, y + 3.5);
    ctx.textAlign = "left";
    ctx.fillStyle = color.ink;
    ctx.font = body(13.5, 700);
    ctx.fillText(fit(ctx, data.names[i], 150), 66, y - 2);
    ctx.fillStyle = color.muted;
    ctx.font = body(9.5);
    ctx.fillText(data.subText[i], 66, y + 12);
    ctx.textAlign = "right";
    ctx.fillStyle = data.leader == null && data.statsTitle === "Ukupno" ? color.faint : teamColor[i];
    ctx.font = display(30);
    ctx.fillText(String(data.big[i]), W - 28, y + 10);
  });

  // the stats
  // Treseta's three rows (Bela: five, 176 high)
  ctx.fillStyle = color.white;
  roundRect(ctx, 14, 280, W - 28, 42 + STAT_ROWS.length * 28 - 6, 14);
  ctx.fill();
  ctx.fillStyle = color.muted;
  ctx.font = body(8.5, 700);
  ctx.textAlign = "center";
  ctx.fillText(data.statsTitle.toUpperCase(), W / 2, 298);
  STAT_ROWS.forEach(({label, key}, r) => {
    const y = 322 + r * 28;
    const a = data.stats[0][key];
    const b = data.stats[1][key];
    const lead = a > b ? 0 : b > a ? 1 : null;
    if (r) {
      ctx.fillStyle = tint.navy[7];
      ctx.fillRect(26, y - 18, W - 52, 1);
    }
    ctx.font = display(14);
    ctx.textAlign = "left";
    ctx.fillStyle = lead == null ? color.ink2 : lead === 0 ? teamColor[0] : color.faint;
    ctx.fillText(String(a), 30, y);
    ctx.textAlign = "right";
    ctx.fillStyle = lead == null ? color.ink2 : lead === 1 ? teamColor[1] : color.faint;
    ctx.fillText(String(b), W - 30, y);
    ctx.textAlign = "center";
    ctx.fillStyle = color.ink;
    ctx.font = body(10.5);
    ctx.fillText(label, W / 2, y - 1);
  });

  ctx.textAlign = "left";
  ctx.fillStyle = c.small;
  ctx.font = body(10, 500);
  ctx.fillText(`Zadnja igra ${longDate(new Date(lastPlayedAt))}`, 18, H - 22);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Slika se nije napravila."))), "image/png"));
}

// a name cut with "…" to the width it has
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}

// ---------- the sheet ----------

export function BlokShareSheet({open, onClose, data, lastPlayedAt, link}: {open: boolean; onClose: () => void; data: ResultData; lastPlayedAt: string; link: string | null}) {
  const [look, setLook] = useState<ShareLook>("svijetla");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useBackToClose(open, onClose, busy);

  const picture = async () => {
    const blob = await drawShareImage(data, lastPlayedAt, look);
    return new File([blob], "treseta-rezultat.png", {type: "image/png"});
  };
  const download = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setNote(null);
    try {
      setNote(await action());
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setNote(e instanceof Error ? e.message : "Nije uspjelo.");
    }
    setBusy(false);
  };
  const save = () =>
    run(async () => {
      download(await picture());
      return "Slika je spremljena.";
    });
  const send = () =>
    run(async () => {
      const file = await picture();
      if (navigator.canShare?.({files: [file]})) {
        await navigator.share({files: [file], title: BRAND.name});
        return null;
      }
      download(file);
      return "Ovaj preglednik ne dijeli slike: slika je spremljena.";
    });
  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(`${window.location.origin}${link}`);
      return "Poveznica je kopirana.";
    });

  const action = {...buttonBase, display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", color: color.white, fontSize: 13, fontWeight: 700, minWidth: 84, "&:disabled": {opacity: 0.5}} as const;
  const dot = {width: 52, height: 52, borderRadius: "50%", background: tint.white[14], display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 24}} as const;

  return (
    <Modal open={open} onClose={onClose} aria-labelledby="blok-share-title">
      <Box
        sx={{position: "fixed", inset: 0, background: color.ink, color: color.white, display: "flex", flexDirection: "column", gap: "18px", p: "calc(14px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom))", outline: "none", overflowY: "auto"}}
      >
        <Box sx={{display: "flex", alignItems: "center", gap: "10px"}}>
          <Box component="button" type="button" onClick={onClose} aria-label="Zatvori" sx={{...buttonBase, width: 44, height: 44, borderRadius: "50%", background: tint.white[14], color: color.white, display: "flex", alignItems: "center", justifyContent: "center"}}>
            <CloseRoundedIcon />
          </Box>
          <Box component="h2" id="blok-share-title" sx={{m: 0, fontFamily: font.display, fontSize: 20, fontWeight: 800}}>
            Podijeli rezultat
          </Box>
        </Box>
        <ShareCard data={data} lastPlayedAt={lastPlayedAt} look={look} sx={{alignSelf: "center", width: "100%", maxWidth: 300, color: color.ink}} />
        <Box role="radiogroup" aria-label="Izgled slike" sx={{display: "flex", justifyContent: "center", gap: "14px"}}>
          {LOOKS.map((l) => {
            const c = lookColors(l.key, data.leader);
            const on = look === l.key;
            return (
              <Box
                key={l.key}
                component="button"
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={l.label}
                onClick={() => setLook(l.key)}
                sx={{...buttonBase, width: 44, height: 44, borderRadius: "50%", background: `linear-gradient(to bottom, ${c.top}, ${c.bottom})`, boxShadow: on ? `0 0 0 3px ${color.ink}, 0 0 0 5px ${color.white}` : "none"}}
              />
            );
          })}
        </Box>
        <Box aria-live="polite" sx={{minHeight: 20, textAlign: "center", fontSize: 14, color: color.cream}}>
          {note}
        </Box>
        <Box sx={{mt: "auto", display: "flex", justifyContent: "space-around"}}>
          <Box component="button" type="button" onClick={save} disabled={busy} sx={action}>
            <Box component="span" aria-hidden sx={dot}>
              <DownloadRoundedIcon />
            </Box>
            Spremi sliku
          </Box>
          <Box component="button" type="button" onClick={send} disabled={busy} sx={action}>
            <Box component="span" aria-hidden sx={dot}>
              <IosShareRoundedIcon />
            </Box>
            Pošalji
          </Box>
          {link && (
            <Box component="button" type="button" onClick={copy} disabled={busy} sx={action}>
              <Box component="span" aria-hidden sx={dot}>
                <LinkRoundedIcon />
              </Box>
              Poveznica
            </Box>
          )}
        </Box>
      </Box>
    </Modal>
  );
}
