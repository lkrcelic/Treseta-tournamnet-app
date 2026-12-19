"use client";

// Tko miješa (dizajn B, the user 19.12.): the small round table on the scorepad, between the boards and the hands, with
// a dot on the seat that deals the next hand and an arc to the one after them (option 1 · luk), and the screen behind
// it, Tko miješa sljedeću igru?, where a player picks the dealer at a round table and the direction of the deal.
// Seats here are the viewer's own (0 Ja, 1 Lijevi protivnik, 2 Partner, 3 Desni protivnik); the pages turn them.

import type {BlokGameView} from "@/app/_interfaces/blok";
import {type DealDir, dealOrder, nextDealer, type Seat, SEAT_NAMES, SEATS, tableSeat, viewerSeat} from "@/app/_lib/blok/dealer";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, shadow, teamColor} from "@/app/_styles/tokens";
import {ActionBar, buttonBase, ErrorNote, PrimaryButton} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React, {useState} from "react";
import {BlokSubPage, DirLabel, SectionTitle} from "./Settings";

// each seat's angle around the table (SVG degrees, y down): Ja at the bottom, Lijevi left, Partner top, Desni right
const ANGLE: Record<Seat, number> = {0: 90, 1: 180, 2: 270, 3: 0};
const point = (c: number, r: number, a: number): [number, number] => [+(c + r * Math.cos((a * Math.PI) / 180)).toFixed(2), +(c + r * Math.sin((a * Math.PI) / 180)).toFixed(2)];

// an arrowhead on a circle at angle a, pointing along the round (dir 1: angles go down, as udesno does on the screen)
function head(c: number, r: number, a: number, s: number, dir: DealDir): string {
  const [x, y] = point(c, r, a);
  const R = (a * Math.PI) / 180;
  const [tx, ty, nx, ny] = [dir * Math.sin(R), -dir * Math.cos(R), Math.cos(R), Math.sin(R)];
  const f = (n: number) => n.toFixed(2);
  return `M${f(x + tx * s * 1.3)} ${f(y + ty * s * 1.3)}L${f(x + nx * s)} ${f(y + ny * s)}L${f(x - nx * s)} ${f(y - ny * s)}z`;
}

// a seat on the viewer's own team is drawn in the left board's colour, the other team's in the right one's
const seatColor = (s: Seat) => teamColor[s % 2 === 0 ? 0 : 1];

function CardsIcon({size, sx}: {size: number; sx?: object}) {
  return (
    <Box component="svg" width={size} height={size} viewBox="0 0 24 24" aria-hidden sx={{flex: "none", ...sx}}>
      <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="3.5" y="6" width="10" height="14" rx="1.8" transform="rotate(-12 8.5 13)" />
        <rect x="10" y="4" width="10" height="14" rx="1.8" transform="rotate(10 15 11)" fill={color.cream} />
      </g>
    </Box>
  );
}

// The scorepad's table (option 1 · luk): who deals the next hand and where the round goes; a tap opens Tko miješa
export function DealerMap({dealer, dir, onOpen}: {dealer: Seat | null; dir: DealDir; onOpen: () => void}) {
  const a = dealer == null ? 90 : ANGLE[dealer];
  const [x1, y1] = point(16, 9, a - dir * 16);
  const [x2, y2] = point(16, 9, a - dir * 68);
  const [dx, dy] = point(16, 9, a);
  const label = dealer == null ? "Tko miješa? Odaberi" : `Miješa ${SEAT_NAMES[dealer]}, zatim ${SEAT_NAMES[nextDealer(dealer, dir)]}. Promijeni`;
  const mine = dealer == null || dealer % 2 === 0;
  return (
    <Box sx={{position: "relative", height: 0, zIndex: 2}}>
      <Box
        component="button"
        type="button"
        aria-label={label}
        data-testid="dealer-map"
        onClick={onOpen}
        sx={{...buttonBase, position: "absolute", left: "50%", top: "2px", transform: "translateX(-50%)", width: 26, height: 26, borderRadius: "13px", display: "flex", alignItems: "center", justifyContent: "center"}}
      >
        <svg width={26} height={26} viewBox="3 3 26 26" aria-hidden>
          <circle cx={16} cy={16} r={9} fill="none" stroke={color.ink} strokeWidth={1.8} opacity={0.3} />
          {dealer != null && (
            <>
              <path d={`M${x1} ${y1}A9 9 0 0 ${dir === 1 ? 0 : 1} ${x2} ${y2}`} fill="none" stroke={color.navy} strokeWidth={2.4} strokeLinecap="round" />
              <path d={head(16, 9, a - dir * 72, 2.8, dir)} fill={color.navy} />
              <circle cx={dx} cy={dy} r={3.4} fill={color.ink} />
            </>
          )}
        </svg>
      </Box>
      {dealer != null && (
        <CardsIcon
          size={18}
          sx={{position: "absolute", top: "6px", left: mine ? "calc(50% - 37px)" : "calc(50% + 19px)", color: seatColor(dealer), transition: "left .3s ease, color .3s ease", pointerEvents: "none"}}
        />
      )}
    </Box>
  );
}

// where each seat's chip sits on the 380 px card, from the card's centre line (x) and top (y)
const CHIP: Record<Seat, {x: number; y: number; small?: string; big: string}> = {
  2: {x: 0, y: 46, big: "Partner"},
  3: {x: 125, y: 167, small: "Desni", big: "protivnik"},
  1: {x: -125, y: 167, small: "Lijevi", big: "protivnik"},
  0: {x: 0, y: 288, big: "Ja"},
};
// where the cards token sits at each seat, from the table's centre
const TOKEN: Record<Seat, [number, number]> = {0: [0, 44], 1: [-44, 0], 2: [0, -44], 3: [44, 0]};

// Tko miješa sljedeću igru?: the round table with the four seats (a tap picks the dealer, the cards slide to them), the
// round under it, and the direction at the bottom (Udesno · Ulijevo)
export function DealerPicker({pick, dir, onPick, onDir}: {pick: Seat | null; dir: DealDir; onPick: (s: Seat) => void; onDir: (d: DealDir) => void}) {
  const tok = pick == null ? [0, 0] : TOKEN[pick];
  const [ax1, ay1] = point(80, 12, 60);
  const [ax2, ay2] = point(80, 12, 155);
  return (
    <>
      <Box
        component="section"
        role="radiogroup"
        aria-label="Mjesto za stolom"
        sx={{position: "relative", flex: "none", height: 380, background: color.white, borderRadius: "24px", boxShadow: shadow.card, overflow: "hidden"}}
      >
        <Box component="svg" width={160} height={160} aria-hidden sx={{position: "absolute", left: "calc(50% - 80px)", top: 110}}>
          <circle cx={80} cy={80} r={74} fill={color.creamPressed} />
          <circle cx={80} cy={80} r={66} fill={color.lineFill} />
          <circle cx={80} cy={80} r={64.5} fill="none" stroke={color.line} strokeWidth={3} />
          {/* the round, in the middle of the table: ↺ udesno, mirrored ↻ ulijevo */}
          <g transform={dir === 1 ? undefined : "translate(160 0) scale(-1 1)"} data-testid="deal-arrow" data-dir={dir}>
            <path d={`M${ax1} ${ay1}A12 12 0 1 0 ${ax2} ${ay2}`} fill="none" stroke={color.navy} strokeWidth={2.2} strokeLinecap="round" opacity={0.75} />
            <path d={head(80, 12, 150, 3.6, 1)} fill={color.navy} />
          </g>
        </Box>
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            left: `calc(50% - 22px + ${tok[0]}px)`,
            top: 190 - 22 + tok[1],
            width: 44,
            height: 44,
            borderRadius: "14px",
            background: color.white,
            boxShadow: shadow.segment,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: color.navy,
            transition: "left .35s ease, top .35s ease",
          }}
        >
          <CardsIcon size={26} />
        </Box>
        {SEATS.map((s) => {
          const c = CHIP[s];
          const on = pick === s;
          return (
            <Box
              key={s}
              component="button"
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={SEAT_NAMES[s]}
              onClick={() => onPick(s)}
              sx={{
                ...buttonBase,
                position: "absolute",
                left: `calc(50% - 46px + ${c.x}px)`,
                top: c.y,
                width: 92,
                height: 46,
                borderRadius: "14px",
                background: on ? color.navy : color.cream,
                color: on ? color.white : color.navy,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1.05,
                transition: "background .2s ease, color .2s ease",
              }}
            >
              {c.small && (
                <Box component="span" sx={{fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", opacity: 0.75}}>
                  {c.small}
                </Box>
              )}
              <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, fontSize: c.small ? 16 : 18}}>
                {c.big}
              </Box>
              {on && (
                <Box component="span" aria-hidden sx={{position: "absolute", top: "-6px", right: "-6px", width: 22, height: 22, borderRadius: "11px", background: color.green, boxShadow: `0 0 0 3px ${color.white}`, display: "flex", alignItems: "center", justifyContent: "center"}}>
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={color.white} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                </Box>
              )}
            </Box>
          );
        })}
      </Box>
      <Box component="p" sx={{m: 0, px: "4px", fontSize: 14, fontWeight: 500, lineHeight: 1.45, color: color.muted, textAlign: "center"}}>
        Špil karata ide onome tko miješa.
        <br />
        Miješa se redom: <span data-testid="deal-order">{dealOrder(dir)}</span>.
      </Box>
      <DirSwitch dir={dir} onDir={onDir} />
    </>
  );
}

// The page Tko miješa sljedeću igru? (Mi · Vi and a team partija): the partija's dealer and direction, Spremi saves
// both and goes back to the scorepad. view.dealer is a table seat, turned here into the viewer's own.
export function DealerScreen({view, base, onSave}: {view: BlokGameView; base: string; onSave: (tableDealer: Seat, dir: DealDir) => Promise<void>}) {
  const router = useTransitionRouter();
  const side = view.series.viewerSide;
  const [pick, setPick] = useState<Seat | null>(view.dealer == null ? null : viewerSeat(view.dealer, side));
  const [dir, setDir] = useState<DealDir>(view.series.dealDir);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (pick == null) {
      setError("Prvo odaberi tko miješa.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(tableSeat(pick, side), dir);
      // back to the scorepad it was opened from, which reads the partija again
      if (window.history.length > 1) router.back();
      else router.replace(base, "back");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Miješač nije spremljen.");
      setBusy(false);
    }
  };

  return (
    <BlokSubPage title="Tko miješa?" fallback={base} fill gap={14}>
      <SectionTitle sx={{pt: "4px"}}>Mjesto za stolom</SectionTitle>
      <DealerPicker
        pick={pick}
        dir={dir}
        onPick={(s) => {
          setPick(s);
          setError(null);
        }}
        onDir={setDir}
      />
      <ActionBar>
        {error && <ErrorNote>{error}</ErrorNote>}
        <PrimaryButton onClick={save} loading={busy}>
          Spremi
        </PrimaryButton>
      </ActionBar>
    </BlokSubPage>
  );
}

// the small slider at the foot of the table screen: Udesno · Ulijevo, the knob slides to the one chosen
function DirSwitch({dir, onDir}: {dir: DealDir; onDir: (d: DealDir) => void}) {
  return (
    <Box sx={{mt: "auto", pt: "8px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px"}}>
      <Box component="span" sx={{pl: "4px", fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
        Smjer miješanja
      </Box>
      <Box
        component="button"
        type="button"
        role="switch"
        aria-checked={dir === -1}
        aria-label="Miješanje ulijevo"
        onClick={() => onDir(dir === 1 ? -1 : 1)}
        sx={{...buttonBase, position: "relative", flex: "none", width: 184, height: 40, borderRadius: "20px", background: color.cream, display: "grid", gridTemplateColumns: "1fr 1fr", alignItems: "center", fontSize: 13, fontWeight: 700}}
      >
        <Box
          component="span"
          aria-hidden
          sx={{position: "absolute", top: "3px", left: dir === 1 ? "3px" : "50%", width: "calc(50% - 3px)", height: 34, borderRadius: "17px", background: color.navy, boxShadow: shadow.pill, transition: "left .25s ease"}}
        />
        {([1, -1] as const).map((d) => (
          <Box key={d} component="span" sx={{position: "relative", display: "flex", justifyContent: "center", color: d === dir ? color.white : color.navy, transition: "color .25s ease"}}>
            <DirLabel dir={d} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
