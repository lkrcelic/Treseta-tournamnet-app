# Bela's player redesign in Treseta: plan (17 Dec 2026)

Bela's player redesign (Bela's `REDESIGN_PLAN.md`, from `8a6a8ce2`, 28 Nov 2026) and the Bela work deployed after it
(up to `c06f2cbe`, 15 Dec 2026) come to Treseta by hand, in five phases. The nightly sync stops at the redesign until
then, and after each phase it stops at the first commit of the next phase (BELA_SYNC.md, "Bela's work waiting to
come over").

All of it is 125 Bela commits: 487 files, about 34,000 lines added, and 7 migrations.

## The user's answers (17 Dec 2026)

1. **Treseta takes the redesign**: the bottom bar Početna · Natjecanja · Blok · Zajednica on the player's phone, and the
   new Početna, Natjecanja, Zajednica and Karta built on it. Bela's own decisions in its `REDESIGN_PLAN.md` hold here too.
2. **Blok is a Treseta blok**: Bela blok's screens, serije, partije, Mi · Vi, sharing and Izreka dana, but scored by
   Treseta's rules (below). It is an Own version of Bela blok's rules, and of whatever depends on Bela's game.
3. **The guest gets what Bela's guest gets**: the bar, and the pages Bela opens without an account. Treseta never copied
   Gost i poziv, which the redesign's guest screens build on, so Phase 1 brings it over first. Treseta's league stays
   public without an account, as it is today.

## Treseta blok's rules (Phase 3)

These follow Treseta's league rules (BELA_SYNC.md, Game rules), so the scorepad counts the way a league table does.
They are the defaults this plan uses. Change any of them before Phase 3 and the plan follows.

- A hand ("igra") is 11 points, typed for one team with the other getting the rest, or a custom hand typed freely
  (Ručno).
- Zvanja (on or off per serija): 3 (tri iste · napola) and 4 (četiri iste), as in the league's Zvanja step.
- A partija goes to the serija's target: **41** by default, with **31** and **51** to pick from (Bela: 501 / 701 / 1001).
- A partija ends as the rulebook's section 10 says (`matchState`): teams level at or above the target play on to a
  target 10 higher, and a team that calls "s ovim dosta" (a custom hand, then the question) wins once it reaches the
  target with that hand.
- Not in Treseta blok: the trump caller, pad, štiglja and bela, and with them Padovi and Rušenja. The statistics keep
  what Treseta has: partije won, points.
- The suit pictures (Bela: herc, karo, pik, tref on Izreka dana and the win screen; herc, bundeva, list, žir on "Sjedni
  za stol.") need Treseta's suits (špade, kope, bate, dinari, as `_lib/game/scoring.ts` names them). **Open: the user to send four images.** Until then
  `SuitMark` shows a tile with the suit's initial (`SUIT_IMAGE` in `_ui/blok/BlokParts.tsx` takes the pictures).
- Migration: `prisma/migrations/<timestamp>_treseta_blok`, Bela's `bela_blok` tables adapted (the hand keeps
  `dosta_side`; no caller or štiglja columns).

## Phases

Every phase works on `bela-sync` in this repo (no worktree), commit by commit with `git cherry-pick -x` where a commit
can come over, and by hand where it can't. Each Bela commit that is adapted carries a "Treseta:" paragraph. A phase is
done when:

- BELA_SYNC.md has its Differences rows, its "Last synced Bela commit" and a Sync log row;
- `npm test`, ESLint, `npx tsc --noEmit` and `next build` pass, and `npm run test:db:local` passes;
- a fresh local database takes every migration with no drift, and the seed runs;
- a click-through on the built app (player on the phone, guest on the phone, admin on the computer) covers the phase's
  screens with no error page and no console or server errors;
- the `e2e-reviewer` agent has reviewed the phase's tests.

Nothing goes to `master` or production during this work. Each phase ends with a report: what came over, what was
adapted, what was skipped and why, and what to test. The user merges `bela-sync` (and tests its migrations on a copy
of production first).

| Phase | Bela range | Size | What |
| --- | --- | --- | --- |
| 1 | `3b85bfa`, `8e91edf`, `578330e`, `78caddb` (by hand) | 4 commits, ~30 files | Gost i poziv: the guest's Početna and the "Sjedni za stol." sheet, the `?next=` return after Prijava and Registracija, the guest's open pages. The league stays public |
| 2 | `8a6a8ce2..411c5efb` | 25 commits, ~200 files, 1 migration (`location_coords`) | Redesign packages 1–4: the bottom bar, the sub-page top row, Početna in three states, Natjecanja, Zajednica, Karta, the blue cards. Blok is the teaser screen until Phase 3 |
| 3 | `5bac4bb1..dbfc9eac` | 4 commits, ~100 files, 1 migration (`treseta_blok`) | Treseta blok (rules above): rules with unit tests, tables and services with a db test, routes, screens and tests |
| 4 | `dbfc9eac..a50ad6ac` | 51 commits, ~175 files, no migration | 1–9 Dec: Blok polish (each change carried into Treseta blok), the scorepads' order and fixes, Izađi iz ekipe, blue cards, long names, medals, Novo kolo and tournament fixes |
| 5 | `a50ad6ac..c06f2cbe` | 45 commits, ~170 files, 5 migrations | 9–15 Dec: Ekipe večeri, Novo kolo with Okupljanje, the tournament Prijave table, the fee per team, the tournament format and playoff, sponsor limits |

### Phase 1: Gost i poziv

From Bela's state at `d3aec1ff` (the redesign changes these files again in Phase 2): `_ui/home/GuestHome.tsx`,
`_ui/auth/GuestSheet.tsx`, `_store/guestSheetStore.ts`, Početna's guest branch, `?next=` (`loginUrl` and `authHref`,
Prijava, Registracija, Registracija s Googleom), Burza's "Prijavi se da vidiš broj", `seasonGlance` with its test,
`shadow.playingCard`, and the tournaments' Prijavi se without an account opening the sheet. Left out: Bela's
`requireUser` on the league's APIs and its closed league pages, because Treseta's league stays public. BELA_SYNC.md
drops Gost i poziv from Not copied and the matching Differences rows.

### Phase 2: redesign packages 1–4

Cherry-picks in order. Expected adaptations: Bela's name and "Belatronika" → `BRAND`, the conference dots on the new
standings and cards, Treseta's places and Broj kola on the blue cards, no bans, Treseta's hands in any scorepad screen
touched, Karta's coordinates from Treseta's locations (migration `location_coords`, Bela's SQL). The Blok tab opens
the teaser (Bela's answer 10) until Phase 3.

### Phase 3: Treseta blok

`_lib/blok/rules.ts`, `entry.ts` and the hand entry (`_ui/blok/HandEntry.tsx`) are Own versions, built on Treseta's
`matchState` and Zvanja helpers. Serije, partije, Mi · Vi, history, sharing, public pages and Izreka dana come as Bela
has them. Unit tests for the rules (including a red test for each section 10 case), a db test for the services, and
Playwright for the Blok flow.

### Phases 4 and 5

These are like a nightly sync. Each Blok change is carried into Treseta blok. "Meč se uvijek igra do 1001" (`7e47efb9`)
becomes Treseta's 41 (`MATCH_THRESHOLD`). The fee per team (`entry_fee_per_team`) doubles amounts; check it against
Treseta's data. The tournament format comes as Bela has it, with Treseta's rules at its tables. Bela's routine
changes (`179096c7`, `301a5f6b`) are Not copied. Treseta's own routine reads Bela's, so they are already in effect.

## Before Phase 3 (done 18 Dec 2026)

Treseta's own C3 and C7 specs mark the teams' arrival before Složi kolo (`markArrived` in `e2e/helpers/c3.ts` and
`c7.ts`), as Bela's did in `ce3bdb63` (DECISIONS 103, with the sync of 11 Dec), and follow the sync of 11 Dec's other
changes (the no-show answer's `mine`, a decided table's state word). The turniri section is 130 of 131 green; the one
red test is Bela's own known #100 (`c7-kolo-ekran` 960 px: Playwright can't resize a full-screen window).

## Progress

| Phase | State |
| --- | --- |
| 1 | done 17 Dec 2026 (Gost i poziv, the league public) |
| 2 | done 17 Dec 2026 (packages 1–4, `411c5efb`). Playwright green but for the turniri section: 18 C3/C7 tests stop at Složi kolo on Bela's DECISIONS 103 (only arrived teams go into a Kolo), which came with the sync of 11 Dec and Treseta's own C3/C7 specs don't follow yet |
| 3 | done 18 Dec 2026 (Trešeta blok, `dbfc9eac`; BELA_SYNC.md · Trešeta blok). Open: Treseta's four suit pictures |
| 4 | done 19 Dec 2026 (`a50ad6ac`; BELA_SYNC.md · The redesign's Phase 4). Open: Treseta's four suit pictures (Izreka dana's big suit and Sjedni za stol. wait for them) |
| 5 | done 20 Dec 2026 (`c06f2cbe`; BELA_SYNC.md · The redesign's Phase 5). The five migrations want a test on a copy of production before they reach `master` |
