"use client";

import {getPublicSeriesAPI} from "@/app/_fetchers/blok";
import {BlokPublicResult} from "@/app/_ui/blok/PublicResult";
import {useParams} from "next/navigation";

// A serija's public Ukupno (answer 9), readable without an account, on the phone and the computer
export default function BlokPublicSeriesPage() {
  const publicId = useParams<{publicId: string}>().publicId;
  return <BlokPublicResult load={() => getPublicSeriesAPI(publicId)} id={publicId} />;
}
