import {create} from "zustand";

// Whether the signed-in player's own competition is being played now (Početna's status 3), for the red dot on the
// Natjecanja tab ("Belatronika — navigacija": the dot is on the trophy in the frames where the player plays, PocS3*,
// N1*, and not in statuses 1–2). Početna sets it, as it already reads it, so the bar itself reads nothing; one writer
// with one rule (a second one, Natjecanja's own rows, disagreed at a night's end and the dot came and went); kept for
// the page's life, per player.
type LiveNowState = {
  userId: number | null;
  live: boolean;
  set: (userId: number | null, live: boolean) => void;
};

const useLiveNowStore = create<LiveNowState>()((set) => ({
  userId: null,
  live: false,
  set: (userId, live) => set({userId, live}),
}));

export default useLiveNowStore;
