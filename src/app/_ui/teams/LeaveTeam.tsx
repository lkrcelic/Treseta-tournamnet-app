"use client";

import {removeTeamPlayerAPI} from "@/app/_fetchers/team/manage";
import {teamsList} from "@/app/_hooks/useTeams";
import {removeTeamMember} from "@/app/_lib/ui/directory";
import {color, tint} from "@/app/_styles/tokens";
import {ConfirmSheet, OutlineButton} from "@/app/_ui/sp";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import React, {useState} from "react";

const LEAVE_TEXT = "više ne igraš za ovu ekipu. Odigrane večeri i rejting ostaju, a natrag te može dodati suigrač.";

// Izađi iz ekipe for a team's own player on its page (issue 119): a teammate may put anyone in the team, so the player takes
// themselves out again without an admin. Asks first; onLeft loads the page again (the player is no longer in it).
export function LeaveTeam({teamId, teamName, playerId, onLeft}: {teamId: number; teamName: string; playerId: number; onLeft: () => void}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = () => {
    setError(null);
    setOpen(true);
  };
  const close = () => {
    if (!busy) setOpen(false);
  };
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await removeTeamPlayerAPI(teamId, playerId);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Nisi izašao iz ekipe.");
      setBusy(false);
      return;
    }
    teamsList.update((list) => removeTeamMember(list, teamId, playerId));
    setBusy(false);
    setOpen(false);
    onLeft();
  };

  return (
    <>
      <OutlineButton
        height={52}
        tone={color.red}
        onClick={ask}
        sx={{
          flex: "none",
          alignSelf: "stretch",
          gap: "8px",
          px: "16px",
          borderRadius: "16px",
          border: `1.5px solid ${tint.red[35]}`,
          background: color.white,
          fontSize: 15,
          fontWeight: 600,
          "&:hover:not(:disabled)": {background: tint.red[6]},
          "& svg": {fontSize: 20},
        }}
      >
        <LogoutRoundedIcon aria-hidden />
        Izađi iz ekipe
      </OutlineButton>
      <ConfirmSheet
        open={open}
        onClose={close}
        onConfirm={confirm}
        title="Izaći iz ekipe?"
        text={`${teamName}: ${LEAVE_TEXT}`}
        action="Izađi iz ekipe"
        icon={<LogoutRoundedIcon />}
        busy={busy}
        error={error}
      />
    </>
  );
}
