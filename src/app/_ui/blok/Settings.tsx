"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import {BLOK_TARGETS, type BlokTarget} from "@/app/_lib/blok/rules";
import {type DealDir, dealDirLabel} from "@/app/_lib/blok/dealer";
import RotateLeftRoundedIcon from "@mui/icons-material/RotateLeftRounded";
import RotateRightRoundedIcon from "@mui/icons-material/RotateRightRounded";
import {sideInitials} from "@/app/_lib/blok/view";
import {color, font, shadow, teamColor, tint} from "@/app/_styles/tokens";
import {BottomSheet, buttonBase, PageBar, Screen, Segmented} from "@/app/_ui/sp";
import {Box, SxProps, Theme} from "@mui/material";
import {useRouter} from "next/navigation";
import React, {useEffect, useState} from "react";
import {SIDE_BG} from "./BlokParts";

// A page under Blok's tab (package 1b's pattern, answers 26–28): the top row Natrag · title · Početna, the content, the
// main action at the bottom. Phone only: the computer goes to its Početna (answer 15).
export function BlokSubPage({
  title,
  fallback = "/blok",
  fill = false,
  gap = 14,
  right,
  children,
  sx,
}: {
  title: string;
  fallback?: string;
  fill?: boolean;
  gap?: number;
  right?: React.ReactNode;
  children: React.ReactNode;
  sx?: SxProps<Theme>;
}) {
  const isDesktop = useIsDesktop();
  const router = useRouter();
  const nav = useNavStack(title, fallback);
  useEffect(() => {
    if (isDesktop) router.replace("/");
  }, [isDesktop, router]);
  if (isDesktop) return null;
  return (
    <Screen fill={fill} gap={gap} sx={sx}>
      <PageBar title={title} nav={nav} right={right} />
      {children}
    </Screen>
  );
}

export const labelSx = {m: 0, p: "6px 4px 0", fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted} as const;

export function SectionTitle({children, sx}: {children: React.ReactNode; sx?: SxProps<Theme>}) {
  return (
    <Box component="h2" sx={{...labelSx, ...(sx as object)}}>
      {children}
    </Box>
  );
}

// One side in the "Tko igra" card: a big circle with its initials (or a dashed + to pick it) and its name
export type VersusSlot = {name: string; photoUrl?: string | null; placeholder?: boolean};

// Tko igra (BlokMiVi, BlokEkipe*): the two sides with "vs" between them. A slot can be a button (Ekipe: the side being
// picked has its colour's outline; a tap on a picked team goes back to its choice).
export function VersusCard({slots, active = null, onPick}: {slots: [VersusSlot, VersusSlot]; active?: 0 | 1 | null; onPick?: (i: 0 | 1) => void}) {
  return (
    <Box component="section" aria-label="Tko igra" sx={{flex: "none", background: color.white, borderRadius: "24px", boxShadow: shadow.card, p: "14px 12px", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: "8px"}}>
      {[0, 1].map((n) => {
        const i = n as 0 | 1;
        const s = slots[i];
        const on = active === i;
        const body = (
          <>
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: font.display,
                fontWeight: 800,
                fontSize: s.placeholder ? 30 : 22,
                overflow: "hidden",
                ...(s.placeholder ? {border: `2px dashed ${teamColor[i]}`, color: teamColor[i], boxSizing: "border-box"} : {background: SIDE_BG[i], color: teamColor[i]}),
              }}
            >
              {s.photoUrl ? <Box component="img" src={s.photoUrl} alt="" sx={{width: "100%", height: "100%", objectFit: "cover"}} /> : s.placeholder ? "+" : sideInitials(s.name).toUpperCase()}
            </Box>
            <Box component="strong" sx={{fontSize: 15, color: s.placeholder ? teamColor[i] : color.ink, maxWidth: "100%", overflowWrap: "anywhere"}}>
              {s.name}
            </Box>
          </>
        );
        const slotSx = {
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "8px",
          textAlign: "center",
          p: "10px 6px",
          borderRadius: "18px",
          border: `2px solid ${on ? teamColor[i] : "transparent"}`,
          background: on ? (i === 0 ? tint.green[9] : tint.red[6]) : "transparent",
        } as const;
        return (
          <React.Fragment key={i}>
            {i === 1 && (
              <Box component="span" aria-hidden sx={{fontFamily: font.display, fontSize: 18, fontWeight: 800, color: color.faint}}>
                vs
              </Box>
            )}
            {onPick ? (
              <Box component="button" type="button" aria-pressed={on} aria-label={s.placeholder ? `Odaberi: ${s.name}` : `${i === 0 ? "Tvoja ekipa" : "Protivnik"}: ${s.name}, promijeni`} onClick={() => onPick(i)} sx={{...buttonBase, ...slotSx}}>
                {body}
              </Box>
            ) : (
              <Box aria-label={s.name} sx={slotSx}>
                {body}
              </Box>
            )}
          </React.Fragment>
        );
      })}
    </Box>
  );
}

// Igra se do 31 · 41 · 51 (Treseta's targets; Bela: 501 · 701 · 1001)
export function TargetPicker({value, onChange}: {value: BlokTarget; onChange: (t: BlokTarget) => void}) {
  return (
    <Segmented<BlokTarget>
      variant="track"
      size={52}
      asTabs={false}
      label="Igra se do"
      value={value}
      onChange={onChange}
      items={BLOK_TARGETS.map((t) => ({key: t, label: String(t)}))}
    />
  );
}

// Sa zvanjima · Bez zvanja (Bela: Samo Bela), and under it the sheet of Treseta's zvanja
export function ZvanjaPicker({declarations, onChange}: {declarations: boolean; onChange: (d: boolean) => void}) {
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <Segmented<"da" | "ne">
        variant="track"
        size={52}
        asTabs={false}
        label="Zvanja"
        value={declarations ? "da" : "ne"}
        onChange={(k) => onChange(k === "da")}
        items={[
          {key: "da", label: "Sa zvanjima"},
          {key: "ne", label: "Bez zvanja"},
        ]}
      />
      <Box
        component="button"
        type="button"
        onClick={() => setSheet(true)}
        sx={{...buttonBase, alignSelf: "center", height: 40, mt: "-6px", px: "4px", fontSize: 14, fontWeight: 600, color: color.muted, textDecoration: "underline", textUnderlineOffset: "3px"}}
      >
        Koja su zvanja
      </Box>
      <ZvanjaSheet open={sheet} onClose={() => setSheet(false)} declarations={declarations} />
    </>
  );
}

// Smjer miješanja (Tko miješa, dizajn B): Udesno · Ulijevo before a serija starts, "Prvi miješa nasumično" under it; the
// first partija's dealer is random
export function DealDirPicker({value, onChange}: {value: DealDir; onChange: (d: DealDir) => void}) {
  return (
    <>
      <DealDirTrack value={value} onChange={onChange} />
      <Box component="p" sx={{m: "-6px 0 0", textAlign: "center", fontSize: 13, fontWeight: 500, color: color.muted}}>
        Prvi miješa nasumično
      </Box>
    </>
  );
}

// the two fields Udesno · Ulijevo, the same before a serija starts and on Tko miješa? during a partija (the user, 20.12.)
export function DealDirTrack({value, onChange}: {value: DealDir; onChange: (d: DealDir) => void}) {
  return (
    <Segmented<DealDir>
      variant="track"
      size={52}
      asTabs={false}
      label="Smjer miješanja"
      value={value}
      onChange={onChange}
      items={[
        {key: 1, label: <DirLabel dir={1} />},
        {key: -1, label: <DirLabel dir={-1} />},
      ]}
    />
  );
}

// "↺ Udesno", "Ulijevo ↻": the turning arrow on the side the round goes
export function DirLabel({dir}: {dir: DealDir}) {
  const Icon = dir === 1 ? RotateLeftRoundedIcon : RotateRightRoundedIcon;
  const icon = <Icon aria-hidden sx={{fontSize: 20}} />;
  return (
    <Box component="span" sx={{display: "inline-flex", alignItems: "center", gap: "4px"}}>
      {dir === 1 && icon}
      {dealDirLabel(dir)}
      {dir === -1 && icon}
    </Box>
  );
}

// Treseta's zvanja (_lib/game/scoring.ts): 3 for three of a kind of the asovi, dvice or trice, or napola (as, dvica
// and trica of one suit); 4 for four of a kind. Bela's sheet lists its own (20 to 200, and Bela).
const ZVANJA: {group: string; rows: {points: number; name: string}[]}[] = [
  {
    group: "Tri iste ili napola",
    rows: [
      {points: 3, name: "Tri asa"},
      {points: 3, name: "Tri dvice"},
      {points: 3, name: "Tri trice"},
      {points: 3, name: "Napola: as, dvica i trica iste boje"},
    ],
  },
  {
    group: "Četiri iste",
    rows: [
      {points: 4, name: "Četiri asa"},
      {points: 4, name: "Četiri dvice"},
      {points: 4, name: "Četiri trice"},
    ],
  },
];

// The zvanja (Bela's BlokZvanjaBijelaCrna); a serija bez zvanja shows them grey (Bela's BlokBez1)
export function ZvanjaSheet({open, onClose, declarations}: {open: boolean; onClose: () => void; declarations: boolean}) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Zvanja" eyebrow={declarations ? undefined : "Ova serija se igra bez zvanja"} closable tall>
      <Box sx={{flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "4px"}}>
        {ZVANJA.map((g) => (
          <Box key={g.group} component="section" aria-label={g.group}>
            <Box component="h3" sx={{m: 0, p: "10px 0 4px", fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
              {g.group}
            </Box>
            <Box component="ul" sx={{listStyle: "none", m: 0, p: 0}}>
              {g.rows.map((r) => (
                <Box component="li" key={r.name} sx={{display: "flex", alignItems: "center", gap: "14px", minHeight: 46, borderBottom: `1px solid ${color.line}`, opacity: declarations ? 1 : 0.45}}>
                  <Box component="span" sx={{width: 44, fontFamily: font.display, fontSize: 21, fontWeight: 800, color: color.ink}}>
                    {r.points}
                  </Box>
                  <Box component="span" sx={{flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600}}>
                    {r.name}
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </BottomSheet>
  );
}
