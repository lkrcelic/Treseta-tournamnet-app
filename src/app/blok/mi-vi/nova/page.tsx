"use client";

import {DEFAULT_TARGET, isBlokTarget, type BlokTarget} from "@/app/_lib/blok/rules";
import {miViReplaceNote} from "@/app/_lib/blok/view";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {NotRatedNote} from "@/app/_ui/blok/BlokParts";
import {useMiVi} from "@/app/_ui/blok/data";
import {BlokSubPage, DealDirPicker, SectionTitle, TargetPicker, VersusCard, ZvanjaPicker} from "@/app/_ui/blok/Settings";
import type {DealDir} from "@/app/_lib/blok/dealer";
import {ActionBar, ErrorNote, PrimaryButton} from "@/app/_ui/sp";
import {useSearchParams} from "next/navigation";
import {useState} from "react";

// Mi · Vi (canvas BlokMiVi): the sides are always Mi and Vi, the target and the zvanja; Kreni starts a new serija from
// 0 : 0 (note c2), replacing the player's Mi · Vi (answer 36). ?do=51&zvanja=0 comes prefilled (Nova serija on the
// win screen). Public: a guest's Mi · Vi is kept on the phone.
export default function MiViNewPage() {
  const router = useTransitionRouter();
  const q = useSearchParams();
  const asked = Number(q.get("do"));
  const [target, setTarget] = useState<BlokTarget>(isBlokTarget(asked) ? asked : DEFAULT_TARGET);
  const [declarations, setDeclarations] = useState(q.get("zvanja") !== "0");
  const [dealDir, setDealDir] = useState<DealDir>(q.get("smjer") === "-1" ? -1 : 1);
  const miVi = useMiVi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const replaces = miViReplaceNote(miVi.view);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await miVi.start(target, declarations, dealDir);
      router.replace("/blok/mi-vi");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mi · Vi nije započet.");
      setBusy(false);
    }
  };

  return (
    <BlokSubPage title="Mi · Vi" fallback="/blok/nova">
      <SectionTitle sx={{pt: "4px"}}>Tko igra</SectionTitle>
      <VersusCard slots={[{name: "Mi"}, {name: "Vi"}]} />
      <SectionTitle>Igra se do</SectionTitle>
      <TargetPicker value={target} onChange={setTarget} />
      <SectionTitle>Zvanja</SectionTitle>
      <ZvanjaPicker declarations={declarations} onChange={setDeclarations} />
      <SectionTitle>Smjer miješanja</SectionTitle>
      <DealDirPicker value={dealDir} onChange={setDealDir} />
      <ActionBar note={replaces ?? <NotRatedNote text="Nije rejtingirano" />}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <PrimaryButton onClick={start} loading={busy} disabled={miVi.view === undefined && !miVi.guest}>
          Kreni
        </PrimaryButton>
      </ActionBar>
    </BlokSubPage>
  );
}
