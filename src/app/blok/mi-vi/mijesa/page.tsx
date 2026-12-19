"use client";

import {useMiVi} from "@/app/_ui/blok/data";
import {DealerScreen} from "@/app/_ui/blok/Dealer";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";

// Tko miješa sljedeću igru? of Mi · Vi (dizajn B): opened from the scorepad's table; a guest's on the phone, a
// logged-in player's on the server. Public, as Mi · Vi is.
export default function MiViDealerPage() {
  const miVi = useMiVi();
  if (miVi.error)
    return (
      <Screen>
        <ErrorNote onRetry={miVi.reload}>{miVi.error}</ErrorNote>
      </Screen>
    );
  if (!miVi.view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );
  return <DealerScreen view={miVi.view} base="/blok/mi-vi" onSave={miVi.setDealing} />;
}
