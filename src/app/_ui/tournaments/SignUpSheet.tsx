"use client";

import {BRAND} from "@/app/_lib/brand";
import {signUpAPI} from "@/app/_fetchers/tournament";
import {NewTeamForm} from "@/app/_ui/teams/NewTeamForm";
import {MyTeamOption, TournamentDetail} from "@/app/_interfaces/tournament";
import {nightLabel} from "@/app/_lib/nights";
import {authHref} from "@/app/_lib/publicPaths";
import {tournamentHref} from "@/app/_ui/tournaments/PlayerParts";
import {teamInitial} from "@/app/_lib/ui/profiles";
import {color, shadow, tint} from "@/app/_styles/tokens";
import {BottomSheet, buttonBase, ellipsis, ErrorNote, InitialsAvatar, PrimaryButton} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import HowToRegRoundedIcon from "@mui/icons-material/HowToRegRounded";
import RadioButtonCheckedRoundedIcon from "@mui/icons-material/RadioButtonCheckedRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import {Box} from "@mui/material";
import React, {useEffect, useState} from "react";

// Prijava ekipe (Claude Design "Natjecanja" F1–F4): the player picks one of their teams (each with all its players: who
// of them plays is picked on Tko igra before every Kolo), or makes a new team with a teammate who has an account and
// signs it up in the same step. A teammate without an account gets an invitation link instead, by WhatsApp or the
// phone's sharing ("Gost i poziv" S1–S3). The search finds players by name or username (both public, #88).

type Props = {t: TournamentDetail; open: boolean; onClose: () => void; onDone: (status: "REGISTERED" | "WAITING", team: string) => void};

export default function SignUpSheet({t, open, onClose, onDone}: Props) {
  const [view, setView] = useState<"pick" | "new">("pick");
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eligible = t.my_teams.filter((m) => !m.entry && !m.reason);
  useEffect(() => {
    if (!open) return;
    setView(t.my_teams.length === 0 ? "new" : "pick");
    setPicked(eligible.length === 1 ? eligible[0].team_id : null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async (body: Parameters<typeof signUpAPI>[1]) => {
    setBusy(true);
    setError(null);
    try {
      const r = await signUpAPI(t.id, body);
      onDone(r.status, "new_team" in body ? body.new_team.name : (t.my_teams.find((m) => m.team_id === body.team_id)?.team_name ?? ""));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ekipa nije prijavljena.");
    }
    setBusy(false);
  };
  const eyebrow = `${t.name} · ${nightLabel(t.date)}`;
  const team = t.my_teams.find((m) => m.team_id === picked);

  if (view === "new") {
    return (
      <BottomSheet open={open} onClose={onClose} title="Nova ekipa" eyebrow={eyebrow} closable tall busy={busy}>
        {t.my_teams.length > 0 && (
          <Box component="button" type="button" onClick={() => setView("pick")} sx={{...buttonBase, alignSelf: "flex-start", height: 36, display: "flex", alignItems: "center", gap: "2px", pr: "10px", borderRadius: "10px", color: color.navy, fontSize: 14, fontWeight: 700, "& svg": {fontSize: 22}}}>
            <ChevronLeftRoundedIcon aria-hidden />
            Moje ekipe
          </Box>
        )}
        <NewTeamForm
          me={t.my_teams.flatMap((m) => m.players).find((p) => p.me) ?? null}
          inviteText={(teammate) => inviteText(teammate, t)}
          submitLabel="Kreiraj ekipu i prijavi"
          note={t.max_teams != null && t.teams >= t.max_teams ? "Turnir je pun: nova ekipa ide na listu čekanja." : null}
          busy={busy}
          error={error}
          onSubmit={(name, partnerId) => submit({new_team: {name, partner_id: partnerId}})}
        />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Koju ekipu prijavljuješ?" eyebrow={eyebrow} closable tall busy={busy}>
      <Box component="ul" aria-label="Moje ekipe" sx={{flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", listStyle: "none", m: 0, p: "2px", display: "flex", flexDirection: "column", gap: "10px", "& > li": {flex: "none"}}}>
        {t.my_teams.map((m) => (
          <TeamOption key={m.team_id} m={m} on={m.team_id === picked} onPick={() => setPicked(m.team_id)} />
        ))}
        <Box component="li">
          <Box
            component="button"
            type="button"
            onClick={() => setView("new")}
            sx={{...buttonBase, width: "100%", height: 56, borderRadius: "18px", border: `1.5px dashed ${tint.navy[35]}`, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: 16, fontWeight: 700, "& svg": {fontSize: 22}}}
          >
            <AddRoundedIcon aria-hidden />
            Nova ekipa
          </Box>
        </Box>
        <Box component="li" sx={{fontSize: 13, color: color.muted, textAlign: "center", pb: "4px"}}>
          {t.my_teams.some((m) => m.ban_until != null) ? "Zabranjena ekipa se ne može odabrati. Za pitanja se javite organizatoru." : "Prikazane su samo ekipe u kojima igraš."}
        </Box>
      </Box>
      {error && <ErrorNote>{error}</ErrorNote>}
      <PrimaryButton icon={<HowToRegRoundedIcon />} disabled={!team || !!team.reason || !!team.entry} loading={busy} onClick={() => team && submit({team_id: team.team_id})} sx={{flex: "none"}}>
        {team ? `Prijavi ekipu ${team.team_name}` : "Odaberi ekipu"}
      </PrimaryButton>
    </BottomSheet>
  );
}

// One of the player's teams: its letter and name, a radio, and every player of it; one that can't sign up says why
function TeamOption({m, on, onPick}: {m: MyTeamOption; on: boolean; onPick: () => void}) {
  const off = !!m.reason || !!m.entry;
  const why = m.entry === "REGISTERED" ? "Već je prijavljena." : m.entry === "WAITING" ? "Već je na listi čekanja." : m.reason;
  return (
    <Box component="li">
      <Box
        component="button"
        type="button"
        role="radio"
        aria-checked={on}
        aria-disabled={off || undefined}
        onClick={off ? undefined : onPick}
        sx={{
          ...buttonBase,
          width: "100%",
          p: "14px",
          borderRadius: "18px",
          background: on ? color.cream2 : color.white,
          border: `1.5px solid ${on ? color.navy : color.line}`,
          boxShadow: on ? shadow.card : "none",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          textAlign: "left",
          opacity: off ? 0.6 : 1,
          cursor: off ? "not-allowed" : "pointer",
        }}
      >
        <Box sx={{display: "flex", alignItems: "center", gap: "12px", width: "100%"}}>
          <InitialsAvatar name={m.team_name} letters={teamInitial(m.team_name)} src={m.photo_url} size={40} variant={on ? "navy" : "paper"} />
          <Box component="span" sx={{flex: 1, minWidth: 0, fontSize: 17, fontWeight: 800, ...ellipsis}}>
            {m.team_name}
          </Box>
          {m.ban_until != null ? (
            <BlockRoundedIcon aria-label="Zabrana prijava" sx={{color: color.red}} />
          ) : (
            !off && (on ? <RadioButtonCheckedRoundedIcon sx={{color: color.navy}} /> : <RadioButtonUncheckedRoundedIcon sx={{color: color.faint}} />)
          )}
        </Box>
        <Box sx={{width: "100%", display: "flex", flexDirection: "column", gap: "6px", pl: "2px"}}>
          <Box component="span" sx={{fontSize: 11.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
            Igrači
          </Box>
          {m.players.map((p) => (
            <Box key={p.id} sx={{display: "flex", alignItems: "center", gap: "8px", fontSize: 15, minWidth: 0}}>
              <InitialsAvatar name={p.name} src={p.photo_url} size={28} sx={{fontSize: 10}} />
              <Box component="span" sx={ellipsis}>
                {p.name}
              </Box>
              {p.me && (
                <Box component="span" sx={{flex: "none", color: color.muted}}>
                  (ti)
                </Box>
              )}
            </Box>
          ))}
        </Box>
        {why && (
          <Box component="span" sx={{fontSize: 13, fontWeight: 600, color: m.reason ? color.red : color.muted}}>
            {why}
          </Box>
        )}
      </Box>
    </Box>
  );
}

// The invitation: Registracija's link, which comes back to the tournament after logging in, with a line to the teammate
function inviteText(teammate: string, t: Pick<TournamentDetail, "id" | "name">): string {
  const url = `${window.location.origin}${authHref("/signup", tournamentHref(t.id))}`;
  return `${teammate ? `${teammate}, ` : ""}napravi račun u ${BRAND.name.replace("Liga", "Ligi")} pa se zajedno prijavimo na turnir ${t.name}: ${url}`;
}
