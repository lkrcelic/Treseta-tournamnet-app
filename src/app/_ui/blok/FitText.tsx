"use client";

import {type Fit, type FitBox, fitLines, fitsLines, NAME_STEPS, refits} from "@/app/_lib/ui/fitText";
import {Box, type SxProps, type Theme} from "@mui/material";
import React, {useLayoutEffect, useRef, useState} from "react";

// A team's name that fits its box (Upis igre; the user, 8.12.) in three steps (fitLines): one line at the box's font
// size (from sx, media queries included), one line a bit smaller, two lines in a tiny font (ending in "…" if needed).
// The step's font size and line height sit on the block inside the box, so two tiny lines are tiny lines high too, not
// the box's own line height (e2e-reviewer, 8.12.). It is fitted again when the box gets another width or font size
// (refits): a shorter screen changes the font size at the same width.
export function FitText({children, sx}: {children: string; sx?: SxProps<Theme>}) {
  const box = useRef<HTMLSpanElement>(null);
  const shown = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<Fit>(NAME_STEPS[0]);
  useLayoutEffect(() => {
    const b = box.current;
    const s = shown.current;
    const t = text.current;
    if (!b || !s || !t) return;
    let last: FitBox | null = null;
    const measure = () => {
      const now = {width: b.clientWidth, fontSize: getComputedStyle(b).fontSize};
      if (!refits(last, now)) return;
      last = now;
      // the name wrapping freely, one client rect a line; then the block as React last drew it
      const drawn = s.style.cssText;
      s.style.display = "block";
      s.style.whiteSpace = "normal";
      const right = b.getBoundingClientRect().right;
      const next = fitLines((scale, lines) => {
        s.style.fontSize = `${scale}em`;
        return fitsLines(Array.from(t.getClientRects()), right, lines);
      });
      s.style.cssText = drawn;
      setFit((f) => (f.scale === next.scale && f.lines === next.lines ? f : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    document.fonts?.ready
      .then(() => {
        last = null;
        measure();
      })
      .catch(() => undefined);
    return () => ro.disconnect();
  }, [children]);
  const one = fit.lines === 1;
  return (
    <Box component="span" ref={box} sx={[{display: "block", minWidth: 0, overflow: "hidden"}, ...(Array.isArray(sx) ? sx : [sx])]}>
      <span
        ref={shown}
        style={{
          display: one ? "block" : "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: one ? "none" : 2,
          whiteSpace: one ? "nowrap" : "normal",
          textOverflow: "ellipsis",
          overflow: "hidden",
          fontSize: `${fit.scale}em`,
          lineHeight: 1.15,
        }}
      >
        <span ref={text}>{children}</span>
      </span>
    </Box>
  );
}
