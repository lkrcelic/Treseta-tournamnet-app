// Knjiga žalbi (DECISIONS 167): players of the complaint specs' own, onboarded and in no team, so the complaints a spec
// writes (and the dot on their Zajednica tab) never show on another spec's screen. No complaint is seeded: each spec
// writes its own. Seeded after Blok, last, so no other id of the world moves.
import {TEST_PASSWORD_HASH, type Ctx} from "../context";

export const ZALBE_PLAYERS = 2;

export async function seedZalbe(ctx: Ctx): Promise<void> {
  for (let i = 1; i <= ZALBE_PLAYERS; i++) {
    const n = String(i).padStart(2, "0");
    const p = await ctx.prisma.player.create({
      data: {
        username: `zalbe.igrac${n}`,
        password_hash: TEST_PASSWORD_HASH,
        email: `zalbe.igrac${n}@e2e.test`,
        player_role: "PLAYER",
        first_name: "Žalba",
        last_name: `Igrač ${n}`,
        birth_date: new Date(Date.UTC(1991, 0, i)),
        smoker: false,
        smoker_answered: true,
      },
    });
    ctx.catalog.zalbe.push({id: p.id, username: p.username, name: `${p.first_name} ${p.last_name}`});
  }
  ctx.log(`zalbe: ${ZALBE_PLAYERS} players without a team`);
}
