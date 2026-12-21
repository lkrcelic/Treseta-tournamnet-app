"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import {BLOK_TARGETS, type BlokTarget, type MatchEnd} from "@/app/_lib/blok/rules";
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

// A setting's title on Nova serija (Treseta's canvas "Nova partija (Kraj partije)", the user 20.12.): the name, smaller
// than SectionTitle so that Tko igra, Igra se do, Zvanja, Kraj partije and Smjer miješanja fit, and across from it, on
// the right, an (i) that opens what the setting means (info: its label for screen readers, and what it opens). It sits
// 8 px above its setting on the page's 14 px gap (6 on Ekipe's 12).
export function SettingTitle({children, info}: {children: React.ReactNode; info?: {label: string; onClick: () => void}}) {
  return (
    <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", minHeight: 28, px: "4px", mb: "-6px", flex: "none"}}>
      <Box component="h2" sx={{m: 0, fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
        {children}
      </Box>
      {info && <InfoButton label={info.label} onClick={info.onClick} />}
    </Box>
  );
}

// the (i): a small white circle like the top row's round buttons, its touch area 44 px
function InfoButton({label, onClick}: {label: string; onClick: () => void}) {
  return (
    <Box
      component="button"
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      sx={{...buttonBase, width: 44, height: 44, m: "-8px -8px -8px 0", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", "&:hover > span": {boxShadow: shadow.cardHover}}}
    >
      <Box component="span" aria-hidden sx={{width: 30, height: 30, borderRadius: "50%", background: color.white, color: color.navy, boxShadow: shadow.raised, display: "flex", alignItems: "center", justifyContent: "center", transition: "box-shadow 160ms ease"}}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M12 11v7" />
          <circle cx="12" cy="6.5" r="0.6" fill="currentColor" />
        </svg>
      </Box>
    </Box>
  );
}

// One side in the "Tko igra" card: a big circle with its initials (or a dashed + to pick it) and its name
export type VersusSlot = {name: string; photoUrl?: string | null; placeholder?: boolean};

// Tko igra (BlokMiVi, BlokEkipe*): the two sides with "vs" between them. A slot can be a button (Ekipe: the side being
// picked has its colour's outline; a tap on a picked team goes back to its choice). Treseta (canvas "Nova partija
// (Kraj partije)"): lower than Bela's, circles of 48 px, so that the settings under it fit.
export function VersusCard({slots, active = null, onPick}: {slots: [VersusSlot, VersusSlot]; active?: 0 | 1 | null; onPick?: (i: 0 | 1) => void}) {
  return (
    <Box component="section" aria-label="Tko igra" sx={{flex: "none", background: color.white, borderRadius: "20px", boxShadow: shadow.card, p: "8px 10px", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: "8px"}}>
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
                width: 48,
                height: 48,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: font.display,
                fontWeight: 800,
                fontSize: s.placeholder ? 24 : 17,
                overflow: "hidden",
                ...(s.placeholder ? {border: `2px dashed ${teamColor[i]}`, color: teamColor[i], boxSizing: "border-box"} : {background: SIDE_BG[i], color: teamColor[i]}),
              }}
            >
              {s.photoUrl ? <Box component="img" src={s.photoUrl} alt="" sx={{width: "100%", height: "100%", objectFit: "cover"}} /> : s.placeholder ? "+" : sideInitials(s.name).toUpperCase()}
            </Box>
            <Box component="strong" sx={{fontSize: 14, color: s.placeholder ? teamColor[i] : color.ink, maxWidth: "100%", overflowWrap: "anywhere"}}>
              {s.name}
            </Box>
          </>
        );
        const slotSx = {
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "6px",
          textAlign: "center",
          p: "6px",
          borderRadius: "16px",
          border: `2px solid ${on ? teamColor[i] : "transparent"}`,
          background: on ? (i === 0 ? tint.green[9] : tint.red[6]) : "transparent",
        } as const;
        return (
          <React.Fragment key={i}>
            {i === 1 && (
              <Box component="span" aria-hidden sx={{fontFamily: font.display, fontSize: 16, fontWeight: 800, color: color.faint}}>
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

// Nova serija's settings are 44 px high (Treseta's canvas "Nova partija (Kraj partije)"; Bela: 52)
const SETTING_SIZE = 44;

// Igra se do 31 · 41 · 51 (Treseta's targets; Bela: 501 · 701 · 1001)
export function TargetPicker({value, onChange}: {value: BlokTarget; onChange: (t: BlokTarget) => void}) {
  return (
    <Segmented<BlokTarget>
      variant="track"
      size={SETTING_SIZE}
      asTabs={false}
      label="Igra se do"
      value={value}
      onChange={onChange}
      items={BLOK_TARGETS.map((t) => ({key: t, label: String(t)}))}
    />
  );
}

// Zvanja with its title: Sa zvanjima · Bez zvanja (Bela: Samo Bela), and the (i) across from the title opens the sheet of
// Treseta's zvanja (Koja su zvanja, which was a link under the setting; Bela keeps the link for now, the user 20.12.)
export function ZvanjaSetting({declarations, onChange}: {declarations: boolean; onChange: (d: boolean) => void}) {
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <SettingTitle info={{label: "Koja su zvanja", onClick: () => setSheet(true)}}>Zvanja</SettingTitle>
      <Segmented<"da" | "ne">
        variant="track"
        size={SETTING_SIZE}
        asTabs={false}
        label="Zvanja"
        value={declarations ? "da" : "ne"}
        onChange={(k) => onChange(k === "da")}
        items={[
          {key: "da", label: "Sa zvanjima"},
          {key: "ne", label: "Bez zvanja"},
        ]}
      />
      <ZvanjaSheet open={sheet} onClose={() => setSheet(false)} declarations={declarations} />
    </>
  );
}

// Kraj partije with its title (Treseta's, as a tournament's; canvas "Nova partija (Kraj partije)"): S ovim dosta (the
// default) · Na prolaz, and the (i) opens what each means
export function MatchEndSetting({value, onChange}: {value: MatchEnd; onChange: (e: MatchEnd) => void}) {
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <SettingTitle info={{label: "Što je kraj partije", onClick: () => setSheet(true)}}>Kraj partije</SettingTitle>
      <Segmented<MatchEnd>
        variant="track"
        size={SETTING_SIZE}
        asTabs={false}
        label="Kraj partije"
        value={value}
        onChange={onChange}
        items={[
          {key: "S_OVIM_DOSTA", label: "S ovim dosta"},
          {key: "NA_PROLAZ", label: "Na prolaz"},
        ]}
      />
      <MatchEndSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}

// What each Kraj partije means: the tournament form's notes on it (matchEndNote), without its +5 min (Blok has no
// match time)
const MATCH_ENDS_TOLD: {key: MatchEnd; name: string; lines: string[]}[] = [
  {
    key: "S_OVIM_DOSTA",
    name: "S ovim dosta",
    lines: ["Ekipa može zvati „s ovim dosta” i pobijediti i s manje bodova: upisuje se kao ručna igra, a ekipa pobjeđuje čim s njom dođe do cilja.", "Kod izjednačenja na cilju cilj se diže za 10 (41 → 51)."],
  },
  {
    key: "NA_PROLAZ",
    name: "Na prolaz",
    lines: ["Pobjeđuje ekipa s više bodova kad netko dođe do cilja.", "Kod izjednačenja igra se još jedna igra.", "Umjesto ručnog unosa imate Kaput (11 : 0)."],
  },
];

export function MatchEndSheet({open, onClose}: {open: boolean; onClose: () => void}) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Kraj partije" closable>
      <Box sx={{display: "flex", flexDirection: "column", gap: "12px", pb: "4px"}}>
        <Box component="p" sx={{m: 0, fontSize: 14, lineHeight: 1.4, color: color.ink2}}>
          Kako partija završava kad netko dođe do cilja (31, 41 ili 51).
        </Box>
        {MATCH_ENDS_TOLD.map((m) => (
          <Box key={m.key} component="section" aria-label={m.name} sx={{display: "flex", flexDirection: "column", gap: "8px", p: "14px 16px", borderRadius: "16px", background: color.paper2}}>
            <Box component="h3" sx={{m: 0, display: "flex", alignItems: "center", gap: "8px", fontSize: 16, fontWeight: 700, color: color.ink}}>
              {m.name}
              {m.key === "S_OVIM_DOSTA" && (
                <Box component="span" sx={{p: "2px 8px", borderRadius: "8px", background: color.cream, color: color.navy, fontSize: 12, fontWeight: 700}}>
                  zadano
                </Box>
              )}
            </Box>
            <Box component="ul" sx={{m: 0, pl: "18px", display: "flex", flexDirection: "column", gap: "6px", fontSize: 14, lineHeight: 1.4, color: color.ink2}}>
              {m.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </BottomSheet>
  );
}

// Smjer miješanja (Tko miješa, dizajn B): Udesno · Ulijevo before a serija starts, "Prvi miješa nasumično" under it; the
// first partija's dealer is random
export function DealDirPicker({value, onChange}: {value: DealDir; onChange: (d: DealDir) => void}) {
  return (
    <>
      <DealDirTrack value={value} onChange={onChange} size={SETTING_SIZE} />
      <Box component="p" sx={{m: "-6px 0 0", textAlign: "center", fontSize: 13, fontWeight: 500, color: color.muted}}>
        Prvi miješa nasumično
      </Box>
    </>
  );
}

// the two fields Udesno · Ulijevo, the same before a serija starts and on Tko miješa? during a partija (the user, 20.12.)
// (size: 44 on Nova serija, as its other settings; 52 on Tko miješa?)
export function DealDirTrack({value, onChange, size = 52}: {value: DealDir; onChange: (d: DealDir) => void; size?: number}) {
  return (
    <Segmented<DealDir>
      variant="track"
      size={size}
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
