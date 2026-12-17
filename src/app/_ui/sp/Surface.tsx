import {color, font} from "@/app/_styles/tokens";
import {Box, SxProps, Theme} from "@mui/material";
import React from "react";
import {cardSx, mergeSx} from "./base";
import {initials} from "@/app/_lib/ui/text";

type CardProps = {
  children?: React.ReactNode;
  sx?: SxProps<Theme>;
  component?: React.ElementType;
  // with component={TransitionLink}: a card that is a link
  href?: string;
  id?: string;
  "aria-labelledby"?: string;
  "aria-label"?: string;
  // e.g. "status" for a notice read out when it comes
  role?: string;
};

// White rounded surface
export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card({children, sx, component = "div", ...rest}, ref) {
  return (
    <Box component={component} ref={ref} sx={mergeSx(cardSx, sx)} {...rest}>
      {children}
    </Box>
  );
});

// White card whose content scrolls inside it (lists that fill the rest of the screen)
export const ScrollCard = React.forwardRef<HTMLDivElement, CardProps>(function ScrollCard({children, sx, ...rest}, ref) {
  return (
    <Card ref={ref} sx={mergeSx({flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain"}, sx)} {...rest}>
      {children}
    </Card>
  );
});

const AVATAR = {
  cream: {background: color.cream, color: color.navy},
  navy: {background: color.navy, color: color.cream},
  // rows of the Team and Player pages and the directories (13f, 13h)
  paper: {background: color.paper, color: color.navy},
} as const;

// Initials circle: cream on navy for the profile heroes, navy on cream in chips and lists, navy on paper in the rows
// of the Team and Player pages. letters replaces the initials of name (a team's one letter, teamInitial). src: the
// profile photo, as the server filtered it for the viewer; it fills the same circle, and the initials come back when
// there is none or it doesn't load.
export function InitialsAvatar({
  name,
  letters,
  src,
  size = 36,
  variant = "cream",
  sx,
}: {
  name: string;
  letters?: string;
  src?: string | null;
  size?: number;
  variant?: keyof typeof AVATAR;
  sx?: SxProps<Theme>;
}) {
  // the address that failed to load (a new one is tried again)
  const [failed, setFailed] = React.useState<string | null>(null);
  const photo = src && src !== failed ? src : null;
  return (
    <Box
      component="span"
      aria-hidden
      sx={mergeSx(
        {
          width: size,
          height: size,
          flex: "none",
          borderRadius: "50%",
          ...AVATAR[variant],
          fontFamily: size >= 56 ? font.display : undefined,
          fontSize: size >= 56 ? Math.round(size * 0.4) : size >= 38 ? 14 : size >= 36 ? 13 : 12,
          fontWeight: size >= 56 ? 800 : 700,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        },
        sx
      )}
    >
      {photo ? (
        <Box
          component="img"
          src={photo}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(photo)}
          sx={{width: "100%", height: "100%", objectFit: "cover", display: "block"}}
        />
      ) : (
        letters ?? initials(name)
      )}
    </Box>
  );
}

// Player chip: small avatar + a name (Moj profil's teams, Upravljanje ligom). `fullName` gives the avatar both
// initials when the chip shows only the first name (design 13c/13e: "IP Ivan").
export function PlayerChip({name, fullName, src, size = "md"}: {name: string; fullName?: string; src?: string | null; size?: "sm" | "md"}) {
  const sm = size === "sm";
  return (
    <Box
      component="span"
      sx={{
        height: sm ? 32 : 36,
        display: "inline-flex",
        alignItems: "center",
        gap: sm ? "6px" : "8px",
        pl: sm ? "3px" : "4px",
        pr: sm ? "10px" : "12px",
        borderRadius: sm ? "16px" : "18px",
        background: color.paper,
        fontSize: sm ? 14 : 15,
        fontWeight: 600,
        whiteSpace: "nowrap",
        // never wider than its row: a long username ends in "…" instead of being cut off
        maxWidth: "100%",
        minWidth: 0,
      }}
    >
      <InitialsAvatar name={fullName || name} src={src} size={sm ? 26 : 28} />
      <Box
        component="span"
        // cut short with "…": the whole name shows on hover
        onMouseEnter={(e: React.MouseEvent<HTMLElement>) => {
          const label = e.currentTarget;
          label.title = label.scrollWidth > label.clientWidth ? name : "";
        }}
        sx={{minWidth: 0, overflow: "hidden", textOverflow: "ellipsis"}}
      >
        {name}
      </Box>
    </Box>
  );
}

// Cream rounded square with an icon (league rows, team picker)
export function IconTile({children, size = 44, radius = 14}: {children: React.ReactNode; size?: number; radius?: number}) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        width: size,
        height: size,
        flex: "none",
        borderRadius: `${radius}px`,
        background: color.cream,
        color: color.navy,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        "& svg": {fontSize: size >= 44 ? 24 : 20},
      }}
    >
      {children}
    </Box>
  );
}

// Cream callout with an icon ("Inactive teams stay in the league ...")
export function InfoNote({icon, children, sx}: {icon: React.ReactNode; children: React.ReactNode; sx?: SxProps<Theme>}) {
  return (
    <Box
      sx={mergeSx(
        {
          borderRadius: "20px",
          background: color.cream,
          p: "16px 18px",
          display: "flex",
          gap: "12px",
          color: color.navy,
          "& > svg": {fontSize: 24, flex: "none"},
        },
        sx
      )}
    >
      {icon}
      <Box component="p" sx={{m: 0, fontSize: 14, lineHeight: 1.45, color: color.ink}}>
        {children}
      </Box>
    </Box>
  );
}
