import type {World} from "./world";

// One of the complaint specs' own players (seed scenarios/zalbe.ts: onboarded, in no team, nobody else signs in as
// them), so a spec's complaints and the Zajednica dot never show on another spec's screen
export function zalbePlayer(world: World["catalog"], i: number): {id: number; username: string; name: string} {
  const p = world.zalbe?.[i];
  if (!p) throw new Error(`the world has no complaint player ${i}: start the app again (app.sh start) for a world with scenarios/zalbe.ts`);
  return p;
}
