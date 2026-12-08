"use client";

import {accentRoom, type Fit, type FitBox, fitLines, fitsLines, NAME_STEPS, refits, stepStyle} from "@/app/_lib/ui/fitText";
import {Box, type SxProps, type Theme} from "@mui/material";
import React, {useLayoutEffect, useRef, useState} from "react";

// A team's name that fits its box in three steps (fitLines; the user, 8.12.): one line at the box's font size (from sx,
// media queries included), one line a bit smaller, two lines in a tiny font (ending in "…" if needed). Upis igre had it
// first; the cards, rows and standings that show a team name use it too (8.12.). steps: option A (NAME_STEPS, the
// default), option B (ONE_LINE_STEPS: one line only, then "…"; the place's row on Početna's cards) or option C
// (TWO_LINE_STEPS: up to two lines, then two a bit smaller, then "…"; the name on Početna's cards), fitText.ts.
// - The box is as wide as the room it gets: `flex: 1` in a flex row, or as wide as the name (flex: 0 1 auto) when
//   something sits right after the name (a chevron, a pill) or the name is a link only as wide as itself; then the
//   element around it, or the one around that, needs a width of its own: FitText watches both. text-align (sx, or
//   inherited) aligns the name, on both lines.
// - children is the name as inline content: a string, or a link around it (a standings row's stretched link).
// - The step's font size and line height sit on the block inside the box, so two tiny lines are tiny lines high too, not
//   the box's own line height (e2e-reviewer, 8.12.); one line keeps the box's line height (stepStyle).
// - It is fitted again when the box gets another width or font size (refits; a shorter screen changes the font size at
//   the same width), when the room around it changes and when the name changes. A name drawn at full size that fits is
//   not laid out again, so a long list of rows costs one layout, not three a row.
export function FitText({children, sx, steps = NAME_STEPS}: {children: React.ReactNode; sx?: SxProps<Theme>; steps?: readonly Fit[]}) {
  const box = useRef<HTMLSpanElement>(null);
  const shown = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const measure = useRef<(again?: boolean) => void>(() => undefined);
  const measured = useRef<string | null>(null);
  // the steps are a constant of the caller's (NAME_STEPS, ONE_LINE_STEPS or TWO_LINE_STEPS); the measure reads the latest
  const stepsNow = useRef(steps);
  stepsNow.current = steps;
  const [fit, setFit] = useState<Fit>(steps[0]);
  useLayoutEffect(() => {
    const b = box.current;
    const s = shown.current;
    const t = text.current;
    if (!b || !s || !t) return;
    let last: FitBox | null = null;
    // the room: the element around the box and the one around that
    const around = [b.parentElement, b.parentElement?.parentElement].filter((e): e is HTMLElement => e != null);
    measure.current = (again = false) => {
      const now = {width: b.clientWidth, room: around.map((e) => e.clientWidth), fontSize: getComputedStyle(b).fontSize, text: t.textContent ?? ""};
      if (again) last = null;
      if (!refits(last, now)) return;
      last = now;
      let next: Fit = stepsNow.current[0];
      // drawn at full size on one line and fitting: nothing to lay out
      const full = s.style.whiteSpace === "nowrap" && s.style.fontSize === "1em";
      if (!full || !fitsLines(Array.from(t.getClientRects()), b.getBoundingClientRect().right, 1)) {
        // the name wrapping freely (a word longer than a line breaks), one client rect a line; then the block as React
        // last drew it. The edge is read at full size: a box as wide as its name is then as wide as the room lets it.
        const drawn = s.style.cssText;
        s.style.display = "block";
        s.style.whiteSpace = "normal";
        s.style.overflowWrap = "anywhere";
        s.style.fontSize = "1em";
        const right = b.getBoundingClientRect().right;
        next = fitLines((scale, lines) => {
          s.style.fontSize = `${scale}em`;
          return fitsLines(Array.from(t.getClientRects()), right, lines);
        }, stepsNow.current);
        s.style.cssText = drawn;
      }
      setFit((f) => (f.scale === next.scale && f.lines === next.lines ? f : next));
    };
    const ro = new ResizeObserver(() => measure.current());
    ro.observe(b);
    for (const e of around) ro.observe(e);
    document.fonts?.ready.then(() => measure.current(true)).catch(() => undefined);
    return () => {
      ro.disconnect();
      measure.current = () => undefined;
    };
  }, []);
  // the first name, and every new one: fitted before the screen is painted
  useLayoutEffect(() => {
    const now = text.current?.textContent ?? "";
    if (now === measured.current) return;
    measured.current = now;
    measure.current();
  });
  return (
    // option C's box clips too: the same room above the name for a capital's accent (accentRoom)
    <Box component="span" ref={box} sx={[{display: "block", minWidth: 0, overflow: "hidden"}, fit.ownLineHeight ? accentRoom : null, ...(Array.isArray(sx) ? sx : [sx])]}>
      <span ref={shown} style={stepStyle(fit)}>
        <span ref={text}>{children}</span>
      </span>
    </Box>
  );
}
