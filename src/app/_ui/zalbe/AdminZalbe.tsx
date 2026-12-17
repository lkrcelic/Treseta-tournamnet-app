"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import {useAllComplaints} from "@/app/_hooks/useZalbe";
import {adminList, type AdminTab, adminTab} from "@/app/_lib/zalbe/rules";
import {color} from "@/app/_styles/tokens";
import {Card, DesktopShell, EmptyState, ErrorNote, LoadingRows, PageBar, Screen, Segmented, tabPanelProps} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import {usePathname, useRouter, useSearchParams} from "next/navigation";
import React, {useState} from "react";
import {ZalbaThread} from "./ZalbaThread";
import {AdminRow, CountBadge} from "./ZalbeParts";

const EMPTY: Record<AdminTab, string> = {
  cekaju: "Nijedna žalba ne čeka odgovor.",
  odgovorene: "Nema žalbi na koje si odgovorio, a nisu riješene.",
  rijesene: "Još nema riješenih žalbi.",
};

const NOTE: Record<AdminTab, string> = {
  cekaju: "Čekaju: zadnja poruka je igračeva. Najstarija gore.",
  odgovorene: "Odgovorene: zadnja poruka je tvoja. Igrač ti može još pisati.",
  rijesene: "Riješene: igrač ih može čitati, ali ne i pisati u njih.",
};

// The admin's Žalbe (canvas ZA1, ZA3): every player's complaints in three tabs, Čekaju (with their count), Odgovorene
// and Riješene. The phone opens a complaint on its own page; the computer shows it beside the list (?z=<id>).
export default function AdminZalbe() {
  const isDesktop = useIsDesktop();
  const nav = useNavStack("Žalbe / prijedlozi", "/");
  const {rows, error, reload} = useAllComplaints({always: true});
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const picked = Number(params.get("z")) || null;
  const pickedRow = picked != null ? rows?.find((r) => r.id === picked) : undefined;
  const [tab, setTab] = useState<AdminTab>(() => "cekaju");
  // a complaint opened by its address shows its own tab
  const [synced, setSynced] = useState<number | null>(null);
  if (pickedRow && synced !== pickedRow.id) {
    setSynced(pickedRow.id);
    setTab(adminTab(pickedRow));
  }

  const waiting = rows ? adminList(rows, "cekaju").length : 0;
  const list = rows ? adminList(rows, tab) : [];
  const segmented = (
    <Segmented<AdminTab>
      variant="track"
      label="Žalbe"
      idPrefix="zalbe"
      value={tab}
      onChange={setTab}
      items={[
        // the count as the small red circle (canvas ZA1), not the plain number other tabs have
        {
          key: "cekaju",
          label: (
            <Box component="span" sx={{display: "inline-flex", alignItems: "center", gap: "6px"}}>
              Čekaju
              {waiting > 0 && <CountBadge n={waiting} label={`${waiting} čeka`} />}
            </Box>
          ),
        },
        {key: "odgovorene", label: "Odgovorene"},
        {key: "rijesene", label: "Riješene"},
      ]}
      sx={{flex: "none"}}
    />
  );
  const body =
    error && !rows ? (
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
    ) : !rows ? (
      <LoadingRows rows={4} height={64} />
    ) : list.length === 0 ? (
      <EmptyState>{EMPTY[tab]}</EmptyState>
    ) : (
      <Card sx={{p: 0, overflow: "hidden", flex: "none"}}>
        {list.map((r) =>
          isDesktop ? (
            <AdminRow key={r.id} row={r} selected={r.id === picked} onPick={() => router.replace(`${pathname}?z=${r.id}`, {scroll: false})} />
          ) : (
            <AdminRow key={r.id} row={r} href={`/zalbe/${r.id}`} />
          )
        )}
      </Card>
    );
  const note = (
    <Box component="p" sx={{m: 0, px: "4px", fontSize: 13, color: color.muted, flex: "none"}}>
      {NOTE[tab]}
    </Box>
  );

  if (isDesktop) {
    return (
      <DesktopShell active="complaintsAdmin" eyebrow="Admin" title="Žalbe / prijedlozi">
        <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(360px, 440px) minmax(0, 1fr)", gap: "24px"}}>
          <Box sx={{minHeight: 0, display: "flex", flexDirection: "column", gap: "12px"}}>
            {segmented}
            <Box {...tabPanelProps("zalbe", tab)} sx={{flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px", p: "2px", m: "-2px"}}>
              {body}
              {note}
            </Box>
          </Box>
          <Box
            component="section"
            aria-label="Žalba"
            sx={{minHeight: 0, borderRadius: "24px", background: color.paper2, p: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "12px", overflow: "hidden"}}
          >
            {picked != null ? (
              <ZalbaThread key={picked} id={picked} onChanged={reload} />
            ) : (
              <Box sx={{m: "auto", fontSize: 15, color: color.muted}}>Odaberi žalbu s popisa.</Box>
            )}
          </Box>
        </Box>
      </DesktopShell>
    );
  }
  return (
    <Screen gap={12}>
      <PageBar title="Žalbe / prijedlozi" nav={nav} />
      {segmented}
      <Box {...tabPanelProps("zalbe", tab)} sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
        {body}
        {note}
      </Box>
    </Screen>
  );
}
