"use client";

import {createComplaintAPI} from "@/app/_fetchers/zalbe";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {TEXT_MAX, TEXT_MISSING, TITLE_MAX, TITLE_MISSING} from "@/app/_lib/zalbe/rules";
import useAuthStore from "@/app/_store/authStore";
import useZalbeStore from "@/app/_store/zalbeStore";
import {color} from "@/app/_styles/tokens";
import {ActionBar, DesktopShell, ErrorNote, Field, inputSx, PageBar, PrimaryButton, Screen, TextInput} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Nova žalba (canvas Z5): a title (up to 60 characters) and what happened (up to 1000), text only. Sending opens the
// new complaint's thread.
export default function NovaZalbaPage() {
  const isDesktop = useIsDesktop();
  const router = useTransitionRouter();
  const nav = useNavStack("Nova žalba", "/zalbe");
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (userId == null) return null;

  const titleError = tried && !title.trim() ? TITLE_MISSING : undefined;
  const textError = tried && !text.trim() ? TEXT_MISSING : undefined;
  const send = async () => {
    setTried(true);
    if (busy || !title.trim() || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const {id} = await createComplaintAPI(title, text);
      // Moje žalbe and Zajednica read the list again
      useZalbeStore.setState({mineAt: 0});
      router.replace(`/zalbe/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Žalba nije poslana.");
      setBusy(false);
    }
  };

  const form = (
    <>
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px"}}>
        <Field label="Naslov" error={titleError}>
          {(a11y) => <TextInput {...a11y} value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />}
        </Field>
        <Box component="span" sx={{alignSelf: "flex-end", fontSize: 12, color: color.muted, pr: "4px"}}>
          {title.length} / {TITLE_MAX}
        </Box>
      </Box>
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px"}}>
        <Field label="Što se dogodilo?" error={textError}>
          {(a11y) => (
            <Box
              component="textarea"
              {...a11y}
              value={text}
              maxLength={TEXT_MAX}
              rows={7}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value)}
              sx={{...inputSx, height: "auto", minHeight: 180, py: "12px", lineHeight: 1.45, resize: "vertical"}}
            />
          )}
        </Field>
        <Box component="span" sx={{alignSelf: "flex-end", fontSize: 12, color: color.muted, pr: "4px"}}>
          {text.length} / {TEXT_MAX}
        </Box>
      </Box>
      <Box component="p" sx={{m: 0, px: "4px", fontSize: 13, lineHeight: 1.4, color: color.muted}}>
        Napiši ligu ili turnir, datum i stol ako se žalba odnosi na igru. Admin odgovara u ovoj žalbi, a ti mu možeš pisati dok je ne zatvori.
      </Box>
      {error && <ErrorNote>{error}</ErrorNote>}
    </>
  );
  const action = (
    <PrimaryButton loading={busy} onClick={send}>
      Pošalji žalbu
    </PrimaryButton>
  );

  if (isDesktop) {
    return (
      <DesktopShell active="complaints" back={{label: "Žalbe / prijedlozi", href: "/zalbe"}} title="Nova žalba">
        <Box sx={{width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: "14px", overflowY: "auto", minHeight: 0, p: "2px", m: "-2px"}}>
          {form}
          {action}
        </Box>
      </DesktopShell>
    );
  }
  return (
    <Screen gap={14}>
      <PageBar title="Nova žalba" nav={nav} />
      {form}
      <ActionBar note="Žalbu vidiš samo ti i admin.">{action}</ActionBar>
    </Screen>
  );
}
