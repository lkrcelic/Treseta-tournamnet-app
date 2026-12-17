"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import {useMyComplaints} from "@/app/_hooks/useZalbe";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {MAX_OPEN, sortForPlayer} from "@/app/_lib/zalbe/rules";
import {color} from "@/app/_styles/tokens";
import {ActionBar, DesktopShell, EmptyState, ErrorNote, LoadingRows, PageBar, PrimaryButton, Screen} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import {Box} from "@mui/material";
import React from "react";
import {PlayerRow, RowGroup} from "./ZalbeParts";

// Moje žalbe (canvas Z4): the player's complaints, the open ones on top (a new answer first), the resolved ones under
// them, and Nova žalba. Nobody else sees them but the admin. The computer shows the same column in its frame.
export default function MojeZalbe() {
  const isDesktop = useIsDesktop();
  const router = useTransitionRouter();
  const nav = useNavStack("Žalbe / prijedlozi", "/zajednica");
  const {rows, error, reload} = useMyComplaints({always: true});
  const {open, resolved} = sortForPlayer(rows ?? []);
  const full = open.length >= MAX_OPEN;

  const list =
    error && !rows ? (
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
    ) : !rows ? (
      <LoadingRows rows={3} height={70} />
    ) : rows.length === 0 ? (
      <EmptyState>Nešto ne štima s rezultatom, ekipom ili aplikacijom? Napiši žalbu. Vidiš je samo ti i admin.</EmptyState>
    ) : (
      <>
        {open.length > 0 && (
          <RowGroup label="Otvorene">
            {open.map((r) => (
              <PlayerRow key={r.id} row={r} href={`/zalbe/${r.id}`} />
            ))}
          </RowGroup>
        )}
        {resolved.length > 0 && (
          <RowGroup label="Riješene">
            {resolved.map((r) => (
              <PlayerRow key={r.id} row={r} href={`/zalbe/${r.id}`} />
            ))}
          </RowGroup>
        )}
      </>
    );
  const note = full ? `Imaš ${MAX_OPEN} otvorenih žalbi. Novu možeš poslati kad admin neku riješi.` : "Žalbe vidiš samo ti i admin.";
  const action = (
    <PrimaryButton icon={<AddRoundedIcon />} disabled={full} onClick={() => router.push("/zalbe/nova")}>
      Nova žalba
    </PrimaryButton>
  );

  if (isDesktop) {
    return (
      <DesktopShell active="complaints" title="Žalbe / prijedlozi">
        <Box sx={{width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto", minHeight: 0, p: "2px", m: "-2px"}}>
          {list}
          <Box component="p" sx={{m: 0, pt: "4px", textAlign: "center", fontSize: 13, color: color.muted}}>
            {note}
          </Box>
          {action}
        </Box>
      </DesktopShell>
    );
  }
  return (
    <Screen gap={12}>
      <PageBar title="Žalbe / prijedlozi" nav={nav} />
      {list}
      <ActionBar note={note}>{action}</ActionBar>
    </Screen>
  );
}
