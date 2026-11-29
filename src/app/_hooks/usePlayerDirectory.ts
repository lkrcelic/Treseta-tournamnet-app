"use client";

import {getPlayersAPI} from "@/app/_fetchers/player/list";
import {sharedList} from "@/app/_hooks/useSharedList";
import type {AdminPlayerRow} from "@/app/_interfaces/player";

// Igrači as a player reads them (GET /api/players): the active players in Croatian name order
const playersList = sharedList<AdminPlayerRow>(getPlayersAPI, "Igrači se nisu učitali.");

export default function usePlayerDirectory() {
  return playersList.useList();
}
