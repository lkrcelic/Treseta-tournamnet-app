// Trešeta blok (Bela's REDESIGN_PLAN.md package 5): players of the blok specs' own, onboarded and in no team, so the serije,
// teams, Mi · Vi and sayings a spec makes for them never show on another spec's screen. Nothing of Blok itself is
// seeded: each spec makes what it plays and takes it away. Seeded last, so no other id of the world moves.
import {TEST_PASSWORD_HASH, type Ctx} from "../context";

export const BLOK_PLAYERS = 29;

export async function seedBlok(ctx: Ctx): Promise<void> {
  for (let i = 1; i <= BLOK_PLAYERS; i++) {
    const n = String(i).padStart(2, "0");
    const p = await ctx.prisma.player.create({
      data: {
        username: `blok.igrac${n}`,
        password_hash: TEST_PASSWORD_HASH,
        email: `blok.igrac${n}@e2e.test`,
        player_role: "PLAYER",
        first_name: "Blok",
        last_name: `Igrač ${n}`,
        birth_date: new Date(Date.UTC(1990, 0, i)),
        smoker: false,
        smoker_answered: true,
      },
    });
    ctx.catalog.blok.push({id: p.id, username: p.username, name: `${p.first_name} ${p.last_name}`});
  }
  ctx.log(`blok: ${BLOK_PLAYERS} players without a team`);
}
