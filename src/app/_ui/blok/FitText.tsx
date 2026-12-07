"use client";

import {fitScale} from "@/app/_lib/ui/fitText";
import {Box, type SxProps, type Theme} from "@mui/material";
import React, {useEffect, useRef, useState} from "react";

// One line of text that shrinks to fit its box (a long team name in Upis igre, the user 8.12.): the box keeps its font
// size from sx (media queries included) and the text is scaled in em, down to min, then ends in "…".
export function FitText({children, min = 0.6, sx}: {children: string; min?: number; sx?: SxProps<Theme>}) {
  const box = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const b = box.current;
    const t = text.current;
    if (!b || !t) return;
    const fit = () => {
      // the scale the text has now (the last render's), and its width at the box's own size (1em)
      const current = parseFloat(t.style.fontSize) || 1;
      const needed = t.getBoundingClientRect().width / current;
      setScale(fitScale(b.clientWidth, needed, min));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    document.fonts?.ready.then(fit).catch(() => undefined);
    return () => ro.disconnect();
  }, [children, min]);
  return (
    <Box component="span" ref={box} sx={[{display: "block", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}, ...(Array.isArray(sx) ? sx : [sx])]}>
      <span ref={text} style={{fontSize: `${scale}em`}}>
        {children}
      </span>
    </Box>
  );
}
