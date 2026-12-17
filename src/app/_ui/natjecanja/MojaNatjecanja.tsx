"use client";

import {mojaNatjecanja, mojaNatjecanjaShown, natjecanjaGroups} from "@/app/_lib/ui/natjecanja";
import {EmptyState, ErrorNote, SectionLabel, TextButton} from "@/app/_ui/sp";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import {useState} from "react";
import {Box} from "@mui/material";
import {NatGroupsCard} from "./NatjecanjaList";
import useNatjecanjaData from "./useNatjecanjaData";

// Moj profil's Moja natjecanja: the tournaments and league nights the player's team played, once over, with its place,
// by month and newest first, as Natjecanja's Završeno draws them (mojaNatjecanja); the last five, and Prikaži sve opens
// the rest in place
export default function MojaNatjecanja() {
  const {input, loading, errors} = useNatjecanjaData({places: true});
  const [all, setAll] = useState(false);
  const shown = mojaNatjecanjaShown(mojaNatjecanja(input), all);
  const groups = natjecanjaGroups(shown.rows, "zavrseno", input.night);
  return (
    <Box component="section" aria-labelledby="moja-natjecanja" sx={{display: "flex", flexDirection: "column", gap: "8px"}}>
      <SectionLabel id="moja-natjecanja">Moja natjecanja</SectionLabel>
      {Object.entries(errors).map(
        ([which, e]) =>
          e && (
            <ErrorNote key={which} onRetry={e.retry}>
              {e.text}
            </ErrorNote>
          )
      )}
      <NatGroupsCard groups={groups} loading={loading} rows={3} heading="h3" empty={<EmptyState>Još nisi odigrao nijedno natjecanje.</EmptyState>} />
      {!loading && shown.hidden > 0 && (
        <TextButton onClick={() => setAll(true)} sx={{alignSelf: "center"}}>
          Prikaži sve ({shown.rows.length + shown.hidden})
          <ExpandMoreRoundedIcon aria-hidden />
        </TextButton>
      )}
    </Box>
  );
}
