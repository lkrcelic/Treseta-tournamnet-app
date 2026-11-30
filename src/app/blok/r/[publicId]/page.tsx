"use client";

import {getPublicGameAPI} from "@/app/_fetchers/blok";
import {BlokPublicResult} from "@/app/_ui/blok/PublicResult";
import {useParams} from "next/navigation";

// A partija's public result (answer 9): Podijeli → Poveznica, readable without an account, on the phone and the
// computer (answer 15's exception)
export default function BlokPublicGamePage() {
  const publicId = useParams<{publicId: string}>().publicId;
  return <BlokPublicResult load={() => getPublicGameAPI(publicId)} id={publicId} />;
}
