import {create} from "zustand";
import type {AdminComplaintRow, ComplaintRow} from "@/app/_interfaces/zalbe";

// Knjiga žalbi's lists, kept for the page's life per player, so Zajednica's row, the dot on the Zajednica tab, Moje
// žalbe and the admin's count share one read instead of each asking the server (useZalbe.ts refreshes them).
type ZalbeState = {
  userId: number | null;
  mine: ComplaintRow[] | null;
  mineAt: number;
  all: AdminComplaintRow[] | null;
  allAt: number;
  setMine: (userId: number, rows: ComplaintRow[]) => void;
  setAll: (userId: number, rows: AdminComplaintRow[]) => void;
};

const useZalbeStore = create<ZalbeState>()((set, get) => ({
  userId: null,
  mine: null,
  mineAt: 0,
  all: null,
  allAt: 0,
  // another player's lists never show: a new login starts afresh
  setMine: (userId, rows) => set(get().userId === userId ? {mine: rows, mineAt: Date.now()} : {userId, mine: rows, mineAt: Date.now(), all: null, allAt: 0}),
  setAll: (userId, rows) => set(get().userId === userId ? {all: rows, allAt: Date.now()} : {userId, all: rows, allAt: Date.now(), mine: null, mineAt: 0}),
}));

export default useZalbeStore;
