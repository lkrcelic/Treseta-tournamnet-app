import {Prisma, PrismaClient} from "@prisma/client";

// Failed logins per account from any address: the per-address limit in loginLimiting.ts is in memory and per address, so
// a few addresses or serverless instances would each get fresh tries. Higher than that limit, so a player isn't locked
// out by someone else failing with their username unless it is a real attack.
export const ACCOUNT_MAX_FAILURES = 20;
export const ACCOUNT_WINDOW_DURATION = 15 * 60 * 1000; // Minutes * seconds * miliseconds

// New accounts per address: sign-up is open to anyone and hashes a password each time, so a script could make thousands
// of junk accounts. Generous, since a league night or a tournament can have many new players on the venue's wifi.
export const SIGNUP_MAX = 20;
export const SIGNUP_WINDOW_DURATION = 60 * 60 * 1000; // Minutes * seconds * miliseconds
const SIGNUP_PREFIX = "signup:";

// Sponsor views and clicks per player (#13): the app sends one per opening of a page with the sponsors' band, so a
// script could otherwise add thousands a minute to the counts the sponsors are shown. Far above what a player browsing
// all night sends.
export const SPONSOR_EVENTS_MAX = 120;
export const SPONSOR_EVENTS_WINDOW_DURATION = 60 * 60 * 1000; // Minutes * seconds * miliseconds
const SPONSOR_PREFIX = "sponsor:";

const KEY_LENGTH = 200;

type Db = Pick<PrismaClient, "$queryRaw" | "$executeRaw">;

// One more for `key` in its window (a window that is over starts again at 1). One statement, so it holds across
// instances; callers count before the work, so parallel requests can't all get through.
async function countKey(db: Db, key: string, windowDuration: number, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - windowDuration);
  const [row] = await db.$queryRaw<{count: number}[]>(Prisma.sql`
    INSERT INTO "LoginFailure" ("key", "count", "first_failure")
    VALUES (${key.slice(0, KEY_LENGTH)}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "LoginFailure"."first_failure" < ${cutoff} THEN 1 ELSE "LoginFailure"."count" + 1 END,
      "first_failure" = CASE WHEN "LoginFailure"."first_failure" < ${cutoff} THEN ${now} ELSE "LoginFailure"."first_failure" END
    RETURNING "count"`);
  return row.count;
}

// Counts the attempt (before the password is checked, so parallel requests can't all get through) and says whether the
// account is locked.
export async function countAccountLogin(db: Db, key: string, now = new Date()): Promise<boolean> {
  const count = await countKey(db, key, ACCOUNT_WINDOW_DURATION, now);
  // a new window: drop the rows whose window is over, so names tried once don't pile up (sign-up and sponsor rows keep
  // their own hour)
  if (count === 1) {
    const cutoff = new Date(now.getTime() - ACCOUNT_WINDOW_DURATION);
    await db.$executeRaw`DELETE FROM "LoginFailure" WHERE "first_failure" < ${cutoff} AND "key" NOT LIKE ${SIGNUP_PREFIX + "%"} AND "key" NOT LIKE ${SPONSOR_PREFIX + "%"}`;
  }
  return count > ACCOUNT_MAX_FAILURES;
}

// A correct password clears the count, so a player logging in on several devices is never locked
export async function clearAccountLogins(db: Db, key: string): Promise<void> {
  await db.$executeRaw`DELETE FROM "LoginFailure" WHERE "key" = ${key.slice(0, KEY_LENGTH)}`;
}

// Counts a sign-up from this address and says whether it is over the limit (before the password is hashed)
export async function countSignup(db: Db, ip: string, now = new Date()): Promise<boolean> {
  const count = await countKey(db, SIGNUP_PREFIX + ip, SIGNUP_WINDOW_DURATION, now);
  if (count === 1) {
    const cutoff = new Date(now.getTime() - SIGNUP_WINDOW_DURATION);
    await db.$executeRaw`DELETE FROM "LoginFailure" WHERE "first_failure" < ${cutoff} AND "key" LIKE ${SIGNUP_PREFIX + "%"}`;
  }
  return count > SIGNUP_MAX;
}

// Counts a sponsor view or click of this player and says whether it is over the limit
export async function countSponsorEvent(db: Db, playerId: number, now = new Date()): Promise<boolean> {
  const count = await countKey(db, SPONSOR_PREFIX + playerId, SPONSOR_EVENTS_WINDOW_DURATION, now);
  if (count === 1) {
    const cutoff = new Date(now.getTime() - SPONSOR_EVENTS_WINDOW_DURATION);
    await db.$executeRaw`DELETE FROM "LoginFailure" WHERE "first_failure" < ${cutoff} AND "key" LIKE ${SPONSOR_PREFIX + "%"}`;
  }
  return count > SPONSOR_EVENTS_MAX;
}
