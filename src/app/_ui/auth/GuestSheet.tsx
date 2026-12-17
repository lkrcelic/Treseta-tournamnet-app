"use client";

import {useBackToClose, useOverlayHistory} from "@/app/_hooks/useBackToClose";
import {authHref} from "@/app/_lib/publicPaths";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import useGuestSheet from "@/app/_store/guestSheetStore";
import {color, ease, font, shadow, tint} from "@/app/_styles/tokens";
import {buttonBase} from "@/app/_ui/sp";
import {Box, Drawer} from "@mui/material";
import {usePathname} from "next/navigation";
import {useEffect, useId} from "react";

// "Sjedni za stol." ("Gost i poziv" G4): a navy sheet for someone logged out who pressed Prijavi se or something
// locked. Prijavi se is the big button and Registriraj se the line under it: most people who see this already have an
// account (logged out, a new phone, the app on the home screen with its own cookies), so they shouldn't be led into
// making a second one. Both come back to the page that opened it (useGuestSheet's next). Mounted once in the layout;
// nothing for a player who is logged in. Like every sheet, the phone's Back closes it and stays on the page; and since it
// lives in the layout, leaving the page closes it too, so it never shows over a page that didn't open it (issue 142).
// Treseta: no suits over the title until it has pictures of its own (REDESIGN_SYNC_PLAN.md).
export default function GuestSheet() {
  const {open, next, why, close} = useGuestSheet();
  const signedIn = useAuthStore((s) => s.user != null);
  const titleId = useId();
  const pathname = usePathname();
  useBackToClose(open && !signedIn, close);
  // mounted once for everyone, so it also starts the tab's Back handling for sheets on the first page load
  useOverlayHistory();
  useEffect(() => close(), [pathname, close]);
  if (signedIn) return null;
  const link = {...buttonBase, textDecoration: "none"} as const;
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={close}
      transitionDuration={{enter: 260, exit: 200}}
      SlideProps={{easing: {enter: ease, exit: "cubic-bezier(.4,0,.6,1)"}}}
      slotProps={{backdrop: {sx: {background: tint.scrim[42]}}}}
      PaperProps={{
        role: "dialog",
        "aria-labelledby": titleId,
        sx: {
          maxWidth: 560,
          mx: "auto",
          borderRadius: "32px 32px 0 0",
          background: color.navy,
          color: color.white,
          boxShadow: shadow.sheet,
          p: "12px 22px calc(30px + env(safe-area-inset-bottom))",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
          overflow: "hidden",
        },
      }}
    >
      <Box aria-hidden sx={{alignSelf: "center", width: 40, height: 5, borderRadius: "3px", background: tint.creamOnNavy[45]}} />
      <Box sx={{display: "flex", flexDirection: "column", gap: "8px"}}>
        <Box component="h2" id={titleId} sx={{m: 0, fontFamily: font.display, fontSize: 34, fontWeight: 800, lineHeight: 1.02, letterSpacing: "-.02em"}}>
          Sjedni za stol.
        </Box>
        <Box component="p" sx={{m: 0, fontSize: 16, lineHeight: 1.45, color: color.cream, textWrap: "pretty"}}>
          {why === "signup" ? "Za prijavu na turnir treba ti račun." : "Ovo vide samo igrači s računom."} Prijavi se svojim, a ako ga još
          nemaš, registracija traje minutu.
        </Box>
      </Box>
      <Box
        component={TransitionLink}
        href={authHref("/login", next)}
        onClick={close}
        sx={{...link, height: 58, borderRadius: "18px", background: color.cream, color: color.ink, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, fontWeight: 700}}
      >
        Prijavi se
      </Box>
      <Box component="span" sx={{textAlign: "center", fontSize: 15, color: color.cream}}>
        Nemaš račun?{" "}
        <Box component={TransitionLink} href={authHref("/signup", next)} onClick={close} sx={{...link, display: "inline", fontWeight: 700, color: color.white, textDecoration: "underline", textUnderlineOffset: "3px"}}>
          Registriraj se
        </Box>
      </Box>
    </Drawer>
  );
}

