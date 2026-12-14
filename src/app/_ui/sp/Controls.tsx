import {color, ease, font, shadow} from "@/app/_styles/tokens";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import {Box, SxProps, Theme} from "@mui/material";
import React, {useEffect, useRef} from "react";
import {buttonBase, mergeSx, tabular} from "./base";
import {LiveDot} from "./Live";
import {TeamDot} from "./TeamDot";

// Visual 52×32 switch track. Use inside an element that has role="switch" + aria-checked. dim: a switch that can't be
// changed now; offColor: the track when off, for a switch on a navy card
export function SwitchTrack({on, onColor = color.navy, offColor = color.borderControl, dim = false}: {on: boolean; onColor?: string; offColor?: string; dim?: boolean}) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        position: "relative",
        flex: "none",
        width: 52,
        height: 32,
        borderRadius: "16px",
        background: on ? onColor : offColor,
        opacity: dim ? 0.5 : 1,
        transition: "background 180ms ease, opacity 180ms ease",
      }}
    >
      <Box
        component="span"
        sx={{
          position: "absolute",
          top: "3px",
          left: "3px",
          width: 26,
          height: 26,
          borderRadius: "50%",
          background: color.white,
          boxShadow: shadow.knob,
          transform: on ? "translateX(20px)" : "none",
          transition: `transform 180ms ${ease}`,
        }}
      />
    </Box>
  );
}

// A full-width row that toggles: label on the left, switch on the right (Create Round team list). disabled: the switch
// is dimmed and can't be changed
export function SwitchRow({
  checked,
  onChange,
  children,
  disabled,
  sx,
  onColor,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
  disabled?: boolean;
  sx?: SxProps<Theme>;
  onColor?: string;
}) {
  return (
    <Box
      component="button"
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      sx={mergeSx(
        buttonBase,
        {
          width: "100%",
          minHeight: 56,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          pl: "16px",
          pr: "14px",
          borderBottom: `1px solid ${color.line}`,
          fontSize: 16,
          fontWeight: 500,
          color: checked ? color.ink : color.muted,
          textAlign: "left",
        },
        sx
      )}
    >
      <Box component="span" sx={{display: "flex", alignItems: "center", gap: "8px", minWidth: 0}}>
        {children}
      </Box>
      <SwitchTrack on={checked} onColor={onColor} dim={disabled} />
    </Box>
  );
}

// Label + big number + stacked +/- buttons (Rounds, Window)
export function Stepper({
  label,
  value,
  onInc,
  onDec,
  canInc = true,
  canDec = true,
  sx,
}: {
  label: string;
  value: number;
  onInc: () => void;
  onDec: () => void;
  canInc?: boolean;
  canDec?: boolean;
  sx?: SxProps<Theme>;
}) {
  const stepBtn = {
    ...buttonBase,
    width: 44,
    height: 26,
    borderRadius: "9px",
    background: color.paper,
    color: color.navy,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    "&:disabled": {opacity: 0.35},
    "& svg": {fontSize: 20},
  } as const;
  return (
    <Box
      role="group"
      aria-label={label}
      sx={mergeSx(
        {
          background: color.white,
          borderRadius: "20px",
          p: "10px 8px 10px 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "6px",
          boxShadow: shadow.card,
        },
        sx
      )}
    >
      <Box sx={{display: "flex", flexDirection: "column"}}>
        <Box component="span" sx={{fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: color.muted}}>
          {label}
        </Box>
        <Box
          component="output"
          aria-live="polite"
          sx={{fontFamily: font.display, fontSize: 28, fontWeight: 800, lineHeight: 1.1, ...tabular}}
        >
          {value}
        </Box>
      </Box>
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px"}}>
        <Box component="button" type="button" aria-label={`Povećaj: ${label}`} onClick={onInc} disabled={!canInc} sx={stepBtn}>
          <AddRoundedIcon />
        </Box>
        <Box component="button" type="button" aria-label={`Smanji: ${label}`} onClick={onDec} disabled={!canDec} sx={stepBtn}>
          <RemoveRoundedIcon />
        </Box>
      </Box>
    </Box>
  );
}

// dot: a conference color before the label (null: a hollow ring); disabled: greyed out and not picked (Segmented
// only: Cijeli turnir with a playoff)
export type TabItem<K extends string | number> = {key: K; label: React.ReactNode; live?: boolean; count?: number; alert?: boolean; dot?: string | null; disabled?: boolean};

// Arrow-key navigation shared by the tab strips (WAI-ARIA tabs pattern, automatic activation)
function useRovingKeys<K extends string | number>(items: TabItem<K>[], value: K, onChange: (k: K) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = items.findIndex((t) => t.key === value);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % items.length;
    if (e.key === "ArrowLeft") next = (i - 1 + items.length) % items.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].key);
    refs.current[next]?.focus();
  };
  return {refs, onKeyDown};
}

// Scrollable pill tabs on phone (Tablica okupljanja / Round 1 / ...). size "small": Početna's Poredak i kola
// ("Belatronika — navigacija" PocS3*): 36 px pills, 14 px text, the live dot before the name; "list": Natjecanja's
// tabs (N1*): 40 px, 15 px, the dot before the name
export function PillTabs<K extends string | number>({
  items,
  value,
  onChange,
  label,
  sx,
  idPrefix,
  size = "medium",
}: {
  items: TabItem<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  sx?: SxProps<Theme>;
  // gives the tabs ids and points them at `${idPrefix}-panel` (see tabPanelProps)
  idPrefix?: string;
  size?: "medium" | "small" | "list";
}) {
  const small = size === "small";
  const dotFirst = size !== "medium";
  const {refs, onKeyDown} = useRovingKeys(items, value, onChange);
  // the picked tab scrolls into view, also when it was picked elsewhere (an address, a long name off the edge). Only the
  // strip scrolls, sideways: scrollIntoView would also scroll the page to a strip lower on it (Početna's Poredak i kola,
  // whose open Kolo changes by itself when the next one is published)
  const index = items.findIndex((t) => t.key === value);
  useEffect(() => {
    const tab = refs.current[index];
    const strip = tab?.parentElement;
    if (!tab || !strip) return;
    const t = tab.getBoundingClientRect();
    const s = strip.getBoundingClientRect();
    // inside the strip's padding (the page's gutter it bleeds into), not against the screen's edge
    const pad = parseFloat(getComputedStyle(strip).paddingLeft) || 0;
    if (t.left < s.left + pad) strip.scrollLeft -= s.left + pad - t.left;
    else if (t.right > s.right - pad) strip.scrollLeft += t.right - (s.right - pad);
  }, [index, refs]);
  return (
    <Box
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      sx={mergeSx(
        {display: "flex", gap: size === "list" ? "6px" : "8px", overflowX: "auto", mx: "-20px", px: "20px", pb: "2px", flex: "none", scrollbarWidth: "none"},
        sx
      )}
    >
      {items.map((t, i) => {
        const on = t.key === value;
        return (
          <Box
            key={String(t.key)}
            component="button"
            type="button"
            role="tab"
            aria-selected={on}
            id={idPrefix ? `${idPrefix}-tab-${t.key}` : undefined}
            aria-controls={idPrefix ? `${idPrefix}-panel` : undefined}
            tabIndex={on ? 0 : -1}
            ref={(el: HTMLButtonElement | null) => {
              refs.current[i] = el;
            }}
            onClick={() => onChange(t.key)}
            sx={{
              ...buttonBase,
              flex: "none",
              height: small ? 36 : size === "list" ? 40 : 44,
              // the list's four tabs fit a 390 px phone with the app's 20 px gutters (the canvas has 16)
              px: small && !on ? "14px" : size === "list" ? "15px" : "16px",
              borderRadius: small ? "18px" : "22px",
              background: on ? color.navy : color.white,
              color: on ? color.white : size === "list" ? color.ink2 : color.ink,
              fontSize: small ? 14 : 15,
              fontWeight: small && on ? 700 : 600,
              whiteSpace: "nowrap",
              display: "flex",
              alignItems: "center",
              gap: small ? "6px" : "8px",
              boxShadow: small && on ? "none" : shadow.card,
              transition: "background 200ms ease, color 200ms ease",
            }}
          >
            {t.dot !== undefined && <TeamDot color={t.dot} ring={on} onNavy={on} />}
            {t.label}
            {/* the small and list pills show the dot before the name; it stays after it for screen readers ("Kolo 3 uživo") */}
            {t.live && <LiveDot pulse={false} label="uživo" size={small ? 7 : 8} sx={dotFirst ? {order: -1} : undefined} />}
          </Box>
        );
      })}
    </Box>
  );
}

// Segmented control: white track with a navy (variant "solid") or white-raised (variant "soft") selected segment;
// "panel" is a compact white box with a navy selected segment (Daily's table filter); "track" splits a beige track
// into equal parts with a white selected one (Burza's filters, Raspored's leagues). An item's `alert` count is red
// while it isn't selected.
export function Segmented<K extends string | number>({
  items,
  value,
  onChange,
  label,
  variant = "solid",
  size = 40,
  sx,
  asTabs = true,
  idPrefix,
}: {
  items: TabItem<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  variant?: "solid" | "soft" | "panel" | "track";
  size?: number;
  sx?: SxProps<Theme>;
  asTabs?: boolean;
  idPrefix?: string;
}) {
  const pick = (k: K) => {
    if (!items.find((t) => t.key === k)?.disabled) onChange(k);
  };
  const {refs, onKeyDown} = useRovingKeys(items, value, pick);
  const solid = variant === "solid";
  const panel = variant === "panel";
  const track = variant === "track";
  const navyOn = solid || panel;
  return (
    <Box
      role={asTabs ? "tablist" : "radiogroup"}
      aria-label={label}
      onKeyDown={onKeyDown}
      sx={mergeSx(
        track
          ? {display: "grid", gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))`, flex: "none", gap: "4px", p: "4px", borderRadius: "16px", background: color.lineFill}
          : {
              display: "flex",
              flex: "none",
              gap: solid ? "6px" : "4px",
              p: solid ? "4px" : "3px",
              borderRadius: solid ? "24px" : "14px",
              background: navyOn ? color.white : color.paper,
              boxShadow: navyOn ? shadow.card : "none",
            },
        sx
      )}
    >
      {items.map((t, i) => {
        const on = t.key === value;
        return (
          <Box
            key={String(t.key)}
            component="button"
            type="button"
            role={asTabs ? "tab" : "radio"}
            aria-selected={asTabs ? on : undefined}
            aria-checked={asTabs ? undefined : on}
            id={idPrefix ? `${idPrefix}-tab-${t.key}` : undefined}
            aria-controls={idPrefix && asTabs ? `${idPrefix}-panel` : undefined}
            tabIndex={on ? 0 : -1}
            ref={(el: HTMLButtonElement | null) => {
              refs.current[i] = el;
            }}
            onClick={() => pick(t.key)}
            disabled={t.disabled}
            sx={{
              ...buttonBase,
              flex: "none",
              minWidth: 0,
              whiteSpace: "nowrap",
              height: size,
              // a greyed-out choice; a locked field's picked one stays readable
              "&:disabled": on ? {cursor: "default"} : {color: color.faint, cursor: "default"},
              px: solid ? "16px" : panel ? "14px" : track ? "4px" : "12px",
              borderRadius: solid ? `${size / 2}px` : track ? "12px" : "11px",
              background: on ? (navyOn ? color.navy : color.white) : "transparent",
              color: on ? (navyOn ? color.white : color.ink) : solid ? color.ink : color.ink2,
              boxShadow: on && !navyOn ? (track ? shadow.pill : shadow.segment) : "none",
              fontSize: solid ? 15 : 14,
              fontWeight: track && on ? 700 : 600,
              display: "flex",
              alignItems: "center",
              justifyContent: track ? "center" : undefined,
              gap: "6px",
              transition: "background 160ms ease, color 160ms ease",
            }}
          >
            {t.dot !== undefined && <TeamDot color={t.dot} ring={on && navyOn} onNavy={on && navyOn} />}
            {t.label}
            {t.live && <LiveDot pulse={false} label="uživo" />}
            {t.count != null && (
              <Box
                component="span"
                sx={{fontSize: 12, fontWeight: 700, ...tabular, color: on && navyOn ? color.cream : t.alert ? color.red : color.faint}}
              >
                {t.count}
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

// Props for the element a tab strip controls
export function tabPanelProps(idPrefix: string, value: string | number) {
  return {role: "tabpanel", id: `${idPrefix}-panel`, "aria-labelledby": `${idPrefix}-tab-${value}`} as const;
}
