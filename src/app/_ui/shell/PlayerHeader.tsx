"use client";

import {useManages} from "@/app/_hooks/useCan";
import {useMyRating} from "@/app/_hooks/useRatings";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import useAdminViewStore from "@/app/_store/adminViewStore";
import useAuthStore from "@/app/_store/authStore";
import {color, font, shadow} from "@/app/_styles/tokens";
import {Brand} from "@/app/_ui/auth/AuthFrame";
import {buttonBase, IconCircleButton, InitialsAvatar, visuallyHidden} from "@/app/_ui/sp";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import LeaderboardRoundedIcon from "@mui/icons-material/LeaderboardRounded";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import {Box} from "@mui/material";
import {usePathname} from "next/navigation";

// under 400 px an admin's Admin button is only an icon, and the title next to it is smaller; a player's title keeps
// its size (the canvas's tab title)
const narrowPhone = "@media (max-width: 399.98px)";
// Treseta: the brand's name inside <Brand variant="home">, longer than Bela's, takes two lines (one word each) on
// Početna, and a smaller logo and name under 400 px, so it fits beside the rating chip, Moj profil and Admin
const BRAND_NAME = "& > div > div > div:last-of-type";

// The header of the player's tabs on the phone ("Belatronika — navigacija"): the tab's title (Belatronika on Početna),
// then the rating chip and Moj profil. A guest has Prijava instead of both, the button the guest's Početna always had
// ("1a-gost"). Someone who manages something and switched to "Prikaz igrača" also has Admin, which switches back and
// opens their Početna (Večer lige or their Turniri).
export function PlayerHeader({title}: {title?: string}) {
  const signedIn = useAuthStore((s) => s.user != null);
  const manages = useManages();

  return (
    // 4 px more under the header than between the cards, as designed
    <Box component="header" sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", px: "4px", pb: "4px"}}>
      <Box
        component="h1"
        sx={{
          m: 0,
          fontWeight: "inherit",
          minWidth: 0,
          ...(signedIn && manages ? {[narrowPhone]: {"& > div": {fontSize: 27}}} : {}),
          ...(!title && {
            [BRAND_NAME]: {fontSize: 30, whiteSpace: "normal", width: "min-content"},
            [narrowPhone]: {"& > div": {gap: "8px"}, "& img": {width: 36, height: 36}, [BRAND_NAME]: {fontSize: 22}},
          }),
        }}
      >
        {title ? <Box sx={{fontFamily: font.display, fontSize: 32, fontWeight: 800, lineHeight: 1, letterSpacing: "-.02em", whiteSpace: "nowrap", color: color.ink}}>{title}</Box> : <Brand variant="home" />}
      </Box>
      {!signedIn ? (
        <Box
          component={TransitionLink}
          href="/login"
          sx={{...buttonBase, flex: "none", height: 40, display: "flex", alignItems: "center", gap: "6px", p: "0 16px 0 12px", borderRadius: "20px", background: color.navy, color: color.white, fontSize: 14.5, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 20}}}
        >
          <LoginRoundedIcon aria-hidden />
          Prijava
        </Box>
      ) : (
        <PlayerActions />
      )}
    </Box>
  );
}

// Admin (for whoever manages something, in Prikaz igrača), the rating chip and Moj profil: only a signed-in player's,
// so a guest's header asks nothing of the server (Rejting needs a login)
function PlayerActions() {
  const router = useTransitionRouter();
  const path = usePathname();
  const me = useAuthStore((s) => s.user);
  const isAdmin = useManages();
  const setAdminView = useAdminViewStore((st) => st.setView);
  const {me: myRating} = useMyRating();
  return (
        <Box sx={{flex: "none", display: "flex", alignItems: "center", gap: "8px"}}>
          {isAdmin && (
            <Box
              component="button"
              type="button"
              onClick={() => {
                setAdminView("admin");
                if (path !== "/") router.push("/");
              }}
              title="Natrag na admin"
              sx={{
                ...buttonBase,
                height: 44,
                display: "flex",
                alignItems: "center",
                gap: "6px",
                p: "0 14px 0 11px",
                borderRadius: "22px",
                background: color.navy,
                color: color.white,
                fontSize: 14,
                fontWeight: 700,
                boxShadow: shadow.raised,
                "& svg": {fontSize: 20},
                // a phone under 400 px has no room for the label next to the title: the icon alone
                [narrowPhone]: {width: 44, p: 0, justifyContent: "center"},
              }}
            >
              <AdminPanelSettingsRoundedIcon aria-hidden />
              <Box component="span" sx={{[narrowPhone]: visuallyHidden}}>
                Admin
              </Box>
            </Box>
          )}
          {myRating && <RatingChip rating={myRating.rating} />}
          <IconCircleButton label="Moj profil" onClick={() => router.push("/profile")}>
            {me?.photo_url ? <InitialsAvatar name={me.username} src={me.photo_url} size={40} variant="navy" /> : <AccountCircleRoundedIcon />}
          </IconCircleButton>
        </Box>
  );
}

// The rating next to the profile (as chess apps have it), for every league and tournament: opens Rejting
function RatingChip({rating}: {rating: number}) {
  return (
    <Box
      component={TransitionLink}
      href="/ratings"
      aria-label={`Rejting ${rating}`}
      sx={{...buttonBase, height: 40, display: "flex", alignItems: "center", gap: "5px", pl: "10px", pr: "12px", borderRadius: "20px", background: color.white, color: color.ink, fontSize: 16, fontWeight: 800, textDecoration: "none", boxShadow: shadow.pill, fontVariantNumeric: "tabular-nums", "& svg": {fontSize: 19, color: color.navy}}}
    >
      <LeaderboardRoundedIcon aria-hidden />
      {rating}
    </Box>
  );
}
