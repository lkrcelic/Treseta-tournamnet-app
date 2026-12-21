# Syncing with the Bela app

The Bela app (`../Bela-Treseta-Tournamnet-app`) is primary: design, features and fixes are built there once and come
here every night. Only the differences listed under [Differences from Bela](#differences-from-bela) stay Treseta's
own; everything else is kept identical to Bela.

## Sync state

| | |
|---|---|
| Bela branch | `development`, read through the remote `bela` (the local Bela repo). Only commits come over, never Bela's uncommitted work |
| Last synced Bela commit | `edecf302` (17 Dec 2026) |
| Target branch | `master` |
| Sync branch | `bela-sync` in the repo itself (no worktree): created from `master`, or rebased onto it, by every run |

The nightly sync moves the last synced commit forward. The other rows are built into the scheduled task: change the
task along with them.

## How the nightly sync works

Every morning at about 05:00 (cron `0 5 * * *`, plus a few minutes of jitter) the Claude desktop app runs the
scheduled task **Bela → Treseta sync** (`bela-nightly-sync`; its prompt is
`~/.claude/scheduled-tasks/bela-nightly-sync/SKILL.md`). It runs while the app is open; a run missed because the app
was closed or the Mac was asleep starts when it is back. To run it now: Scheduled → Bela → Treseta sync → Run now.

The run works in the repo folder itself, not in a worktree, so the task must start there (the sandbox lets a run
write only inside the folder it started in). The run of 13 Oct used a worktree and nothing came over. The
task's permission mode shouldn't wait for approvals, since nobody is there to give them; both are its settings in the
app's Scheduled screen. A run that finds uncommitted changes in the repo stops without touching them.

1. Switches to `bela-sync`: creates it from `master`, or, when it exists, rebases it onto `master`, so an earlier
   run's unmerged commits stay and the sync continues after them. A rebase conflict stops the run.
2. Takes each new commit on Bela's `development`, oldest first, with `git cherry-pick -x`. Only Bela's changes count,
   not its shas: when Bela's history is rewritten, the last synced commit is found again by its tree (or its subject
   and date), as on 16 Oct 2026, when `e39abc1` became `b9afd0e`. A change to a shared file
   comes over as it is; a change to one of the differences below is handled as its kind says, and the commits under
   [Bela's work waiting to come over](#belas-work-waiting-to-come-over) as that section decides.
3. Stops at the first commit it can't bring over with confidence, keeps the ones before it, and says why.
4. Checks the result: unit tests, ESLint, `tsc` (no new errors), `next build`, and the migration SQL against the schema.
5. Records the Bela commit it reached (above, and in the [log](#sync-log)), and reports every file that differs from
   Bela without being listed below (drift).
6. Last, a must whenever `bela-sync` is ahead of `master`: on a fresh local database (`bela_sync_check` on the local
   Postgres at `localhost:5433`) it applies every migration, checks for drift against the schema, runs the seed,
   starts the built app on port 3100 (`bela-sync-check` in `.claude/launch.json`) and clicks through it as `admin` and
   `player`, then drops the database. A failure there, or a local Postgres that isn't running, heads the report.
7. A small sync goes to production by itself (the user's rule, 11 Dec 2026): when every commit on `bela-sync` is a
   straight copy of Bela (a cherry-pick without a conflict, only the mechanical Treseta edits, no migration, schema,
   package or Own version file) and every check above passed, the click-through included, it pushes `bela-sync` to
   `origin/master` and `origin/development`, fast-forward only. Anything bigger waits for you.
8. Switches back to the branch the repo was on, leaving `bela-sync` for you to merge.

Apart from step 7's fast-forward push it never commits to `master` and never pushes; it never changes the Bela repo, and
connects to no database but its own throwaway `bela_sync_check`.

**In the morning,** read the run's report in the app, then on `master`:

```bash
git log --oneline master..bela-sync
git merge --ff-only bela-sync
```

Look at `bela-sync` with `git log` / `git diff`. If you don't merge it, the next run rebases it onto `master` and
carries on from where it stopped.

**A night that brings a migration** tests it on a fresh local database, not on production's data. Before it reaches `master`
(the Vercel build applies migrations to production), test it as the transition did: apply all migrations to a fresh
local database and check for drift, then apply them to a restored copy of production and compare
`prisma/usefulQueries/transition_checks.sql` before and after.

```bash
export DATABASE_URL=postgresql://postgres@localhost:5433/bela_sync_check
export DATABASE_URL_UNPOOLED=$DATABASE_URL   # migrations connect through this one; without it .env's database is used
echo 'CREATE DATABASE bela_sync_check' | npx prisma db execute --url postgresql://postgres@localhost:5433/postgres --stdin
npx prisma migrate deploy
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
echo 'DROP DATABASE bela_sync_check' | npx prisma db execute --url postgresql://postgres@localhost:5433/postgres --stdin
```

**Bela is primary.** A fix or a feature for both apps goes into Bela and reaches Treseta the next morning. Change
Treseta directly only for what has to differ, and add it below.

## Bela's work waiting to come over

Every Bela commit up to `d3aec1ff` (28 Nov 2026) came over or was skipped by 11 Dec 2026, including Bela's test and
routine flow (brought here by hand on 15 Nov 2026, so its commits came up empty or carried only what Bela changed
after `1ac528b`) and DECISIONS 102 (Otključaj partiju, brought by hand on 23 Nov 2026, so `05c6df9` came up empty).
Decisions for Bela work that touches Treseta's differences before it comes over go here.

**The player redesign (Bela's REDESIGN_PLAN.md, from `8a6a8ce2`, 28 Nov 2026) comes over by hand, in phases**
(decided 17 Dec 2026; [REDESIGN_SYNC_PLAN.md](REDESIGN_SYNC_PLAN.md)). Treseta takes the redesign. Its Blok is a
Treseta blok: Bela blok's screens and data, scored by Treseta's rules (an Own version of Bela blok's rules). The guest
gets what Bela's guest gets, so Gost i poziv comes over first (Phase 1), with Treseta's league still public. The
phases are Gost i poziv, then `8a6a8ce2..411c5efb`, then `5bac4bb1..dbfc9eac` (Treseta blok), then
`dbfc9eac..a50ad6ac`, then `a50ad6ac..c06f2cbe`. The nightly sync doesn't bring these commits over itself: it stops at
the first Bela commit of the first phase that REDESIGN_SYNC_PLAN.md's Progress doesn't mark done, and reports it. All five phases are done since 20 Dec 2026, so the nightly sync goes on from `c06f2cbe` as before.

**Playwright tests waiting for a Bela fix.** Some of the suite's tests (`e2e/`) are `test.fail()` with `// BUG: …`
because a Bela fix hasn't reached Treseta's `master`. Once the fix is in the branch under test, the test passes and
Playwright reports it as an unexpected pass (red). The run that brings the fix removes the `test.fail()` in the
same commit; on `bela-sync` that is as soon as it's rebased onto a `master` that has the suite.

| Bela fix | Test to unmark |
| --- | --- |
| not fixed yet (Bela #84: the organizer's Makni ekipu) | `tests/dozvole/b-dozvole.spec.ts` › DELETE /api/admin/tournaments/[id]/teams/[teamId] · … · organizer; `tests/turniri/c7-svoj-turnir.spec.ts` › Makni takes a team off the organizer's own tournament |
| not fixed yet (Bela #86: someone else's table says "Provjeri vezu") | `tests/turniri/c7-tudi-turnir.spec.ts` › a table of the admin's live tournament tells the organizer it isn't theirs …; `tests/smoke/a-stranice.spec.ts` › organizer · /turniri/[id]/stol/[roundId] says "Ovo nije tvoj turnir." |
| not fixed yet (Bela #87: Upravljanje ligom and Nova liga open in full on the computer) | `tests/turniri/c7-admin-stranice.racunalo.spec.ts` › Upravljanje ligom by its address …; › Nova liga by its address …; `tests/smoke/a-stranice.racunalo.spec.ts` › player and organizer · /league/new is refused, player and organizer · /league/[leagueId]/manage · Podaci (konferencije) is refused, player · /turniri/novi is refused |

## Differences from Bela

Each difference is one of four kinds, and the nightly sync treats a Bela change to it by its kind:

- **Own version:** Treseta's file replaces Bela's. Bela's change isn't merged as it is: what it means for Treseta (a
  design, a fix, a new field) is carried into Treseta's version, and what belongs to Bela's game (zvanja, štiglja,
  the trump caller, 1001 points) is left out.
- **Small edit:** Bela's file with a small Treseta edit, usually a line or a constant. Bela's change is merged around
  the edit.
- **Not copied:** Bela files that never come here. A Bela change to them is dropped, or carried into the Treseta
  counterpart when there is one.
- **Treseta only:** files Bela doesn't have. They stay as they are.

Paths are under `src/app/` unless marked "(root)".

### Game rules (own version)

A hand is 11 points, or a custom hand typed freely; a match goes to 41; a round is two matches; a bye round is 5:0 twice.
A match ends by the rulebook's section 10: teams level at or above the target play on to a target 10 higher (41 → 51 →
61), and a team that calls "s ovim dosta" (entered as a custom hand, then asked on the scorepad) wins once it reaches
the target with that hand, even with fewer points. The hands carry the call (`dosta_side`) and a finished match its
winner (`Match.winner_side`); everything else is worked out by replaying the hands (`matchState`).

A tournament may instead play its matches "na prolaz" (Kraj partije, `MatchEnd`: `Tournament.match_end`, copied to
`Round.match_end` like Zvanja and Igra se do; a league is always `S_OVIM_DOSTA`): no "s ovim dosta" and no raise of the
target. Once a team is at the target the team with more points wins; level at or above it, one more hand is played,
and each such tie gives Vrijeme partije 5 more minutes (`MatchState.extensions`). The players' Custom key is Kaput
there, only a shortcut for 11 : 0 to the picked team (a normal hand, zvanja as usual; the server refuses a player's
custom hand at such a table). The admin's screens keep Ručni unos (Custom) for corrections and have no Kaput, and no
"s ovim dosta" question follows a custom hand. A level score shows the "Izjednačeno · još jedna igra" flag
(`LevelFlag`, `levelAtTarget`).

| Treseta | Bela counterpart | What it holds |
|---|---|---|
| `_lib/game/scoring.ts` (Treseta only) | `_lib/bela/scoring.ts` | `HAND_POINTS = 11`, `CUSTOM_HAND_MAX = 99`, `MATCH_THRESHOLD = 41`, `TARGET_RAISE = 10`, `BYE_MATCH_POINTS = 5`, `handError`, `matchWinner`, `matchState` (the hands replayed by the table's `MatchEnd`: target, winner, "s ovim dosta", `extensions`, `levelAtTarget`), `dostaCallers`, `ratedMatch`, `MATCH_ENDS`, `DEFAULT_MATCH_END`. Zvanja: `ZVANJA_VALUES = [3, 4]`, `handTotals`, `zvanjaError` and `canAddZvanje` against `ZVANJA_DEALS` (what the cards allow, derived again by `zvanjaDeals.test.ts`). Pure, unit tested |
| `_lib/validation/validateResult.ts` | same path | `normalizeHand` checks a hand and its zvanja (`sentZvanja`, `newHandZvanja`, `assertZvanja`; Bela has `declarationsError` for its own zvanja); `InvalidResultError` stays Bela's, since shared services import it |
| `_interfaces/result.ts`, `_interfaces/side.ts` (Treseta only) | `_interfaces/belaResult.ts`, `_interfaces/belaPlayerAnnouncement.ts` | A hand is `team1_game_points`, `team2_game_points`, `custom`; `TeamSide` |
| `_interfaces/match.ts`, `_interfaces/adminHand.ts` | same paths | Bela's export names (`AdminHandValidation`, `PadHand`, …) on Treseta's hands, so shared code reads them unchanged |
| `_lib/helpers/databaseHelpers.ts` | same path | Copies a finished match and its hands from `OngoingMatch`/`OngoingResult` to `Match`/`Result` |
| `_lib/service/admin/hands.ts`' `noWinnerWarning` | same path | Meč ostaje bez pobjednika? (a warning the admin confirms, `NoWinnerWarning`): compares the match's `winner_side` with the hands replayed (`matchState`), where Bela compares the stored points with the threshold or Vrijeme partije (`finishedMatchWinner`, not here) |
| `_lib/service/ongoingResult/*` (Treseta only) | `_lib/service/ongoingBelaResult/*` | Saves and edits a hand with Bela's row locks; holds a phone's hand back when another phone saved one meanwhile (`expected_hands`, `HandsChangedWarning`, a 409 the Igra step asks about: "Je li ovo nova igra?"); refuses a hand once the match is over, a player's correction once Vrijeme partije is up (Bela #45; the admin's
`updateHand` passes `admin`), a "s ovim dosta" call that can't stand, and a player's custom hand at a table "na prolaz" (`matchState.ts`: `ongoingMatchState` reads the table's `match_end`, `assertPlayersHand`; `update.ts` takes `admin`) |
| `_lib/service/ongoingMatch/getOneWithResults.ts`, `_lib/service/ongoingMatch/getRoundId.ts`, `_lib/service/match/finishOngoingMatch.ts`, `_lib/service/admin/hands.ts` | same paths | Bela's logic on Treseta's hand tables |
| `_store/game/resultStore.ts` (Treseta only) | `_store/bela/resultStore.ts`, `_store/bela/announcementStore.ts` | The keypad: the 11-split and Custom (Kaput at a table "na prolaz": `setKaput`), and each team's zvanja (3 and 4, `addZvanje`, `clearZvanja`) where Bela has its announcement store; persisted with `version: 1` |
| `_fetchers/ongoingResult/*`, `api/ongoing-result/*` (Treseta only) | `_fetchers/ongoingBelaResult/*`, `api/ongoing-bela-result/*` | Fetchers and routes for a hand |
| `ongoing-match/[matchId]/ongoing-result/layout.tsx`, `…/ui/WizardHeader.tsx`, `…/ui/pages/ScorePage.tsx`, `…/ui/pages/ZvanjaPage.tsx` (Bela's `AnnouncementPage.tsx`) | same paths, plus the trump-caller step | Hand entry in two steps, Zvanja (3 and 4) and Igra (the keypad with Custom where Bela has Štiglja, Kaput at a table "na prolaz"; the header is Bela's `TeamValueBoxes`, whose Treseta `zvanja` prop ends each box in a `ZvanjaStrip`, "Zvanja +7 · Σ 14" or "Bez zvanja · Σ 4", in the room of Bela's "Σ" line; `ZvanjaStrip` lives in `ongoing-match/ui/WizardParts.tsx`, and the admin's phone and both desktop panels show it too); a table "bez zvanja" and a custom hand skip Zvanja. Dalje and Natrag replace the step instead of pushing it, so the scoreboard stays one history entry behind. Spremi refused because the match was closed meanwhile (Vrijeme partije ran out, or a teammate finished it) says "Meč je već završen, pa ova igra nije spremljena." with Na meč to the board, as Bela's step 3 does since `a0686e1` and `e721909` (Treseta #2, 16 Nov 2026: `e721909`'s part of ScorePage is already carried in). A hand saved meanwhile from another phone asks "Je li ovo nova igra?" first (`ConfirmSheet`, Upiši i ovu); a refusal from that sheet still ends in Na meč. The `new/…` and `[resultId]/…` pages are shared |
| `ongoing-match/ui/handFlow.ts`, `ongoing-match/ui/HandEntryPanel.tsx`, `ongoing-match/[matchId]/page.tsx` | same paths | `handFlow.ts` has Bela's `matchClosed`, and `saveRefusal` and `MATCH_CLOSED_TEXT` (Bela keeps the text in its ScorePage) for the Igra step's refused Spremi. The desktop entry panel (with a row of 3, 4 and Obriši zvanja) and the hand rows (each hand's total), without "Tko je zvao" (so the team cards don't pass `ScorePanel`'s `onPick`, which picks Bela's caller); `startNewHand(matchId, hands)` and `saveHand`'s `force` for the hand saved from two phones; after a custom hand the scoreboard asks "Je li netko zvao „s ovim dosta”?", and a raised target shows as the "Do 51" flag. At a table "na prolaz" (`roundData.match_end`): Kaput on the Custom key, no question, and the `LevelFlag` on a level score at the target |
| `ongoing-match/ui/MatchEnd.tsx` (Treseta only) | none | The "s ovim dosta" question (a bottom sheet), the "Do 51" flag and "na prolaz"'s "Izjednačeno · još jedna igra" (`LevelFlag`), used by the scoreboard and the admin scorepad |
| `_lib/ui/adminEntry.ts`, `league/[leagueId]/daily-standings/table/AdminEntryPanel.tsx` | same paths | The admin scorepad: Normal and Custom, where Bela has "Ručni unos"; Custom's hint names "s ovim dosta" ("za ispravak" at a table "na prolaz": the panel's `naProlaz`; no Kaput for the admin). `levelAtTarget` for the "na prolaz" flag; `dostaAskHand`, the hand the "s ovim dosta" question is about (by its place in the match, `handPlace`, see Turniri · A corrected match goes back in play); `phoneBoardAction`, the phone board's Upiši igru or Završi meč. Zvanja as Bela's shape (`addZvanje`, `clearZvanja`) with 3 and 4 and Treseta's check, and the row hidden at a table "bez zvanja". `manualFields` (the phone's Custom sheet) takes 0 to `CUSTOM_HAND_MAX` (Bela: 0 to 9999). `adminEntry.ts` also holds `roundBackBy` (Natrag na kolo after a reload), which Bela keeps in the not copied `_lib/ui/tableScope.ts` |
| `_ui/admin/TablePhone.tsx` | same path | The admin's phone scorepad on Bela's board and sheets: Bela's korak 2 (zvanja: 3 and 4) and korak 3 (the keypad, the 11-split) without its korak 1 (the trump caller, opened as 2); a table "bez zvanja" opens on 3 (Bela's redirect from a Korak 2 or 3 without a hand isn't here); Natrag na kolo reads `roundBackBy` from `adminEntry.ts`; Custom (0 to 99, a custom hand) where Bela has Ručno and Ručni unos; after a custom hand the "s ovim dosta" question (`DostaPrompt`, through `runSheet`'s `after`, before Bela's `anyway` and `allow`; the hand by its place, `dostaAskHand`), and the "Do 51" flag on the board, or `LevelFlag` (`levelAtTarget`); `dostaCallers` gets the pad's `matchEnd` (no question "na prolaz"); Upiši igru and Custom on a finished match too, as on the computer, since "Meč ostaje bez pobjednika?" tells the admin to add the hands that were played (`phoneBoardAction`; decided 16 Nov 2026, Bela's phone has them only on the match being played and Otključaj partiju instead) |
| `_bootstrap/refreshUser.ts`, `_utils/resetStores.ts` | same paths | No announcement store |
| `_lib/__tests__/`: `scoring`, `serverHand`, `handEntryStores`, `scoreboardMatch`, `adminEntry`, `tableOverview`, `roundClose`, `finishedMatchEdit`, `tableLock` tests, `db/roundClose`, `db/finishedMatchEdit`, `db/tournamentNaProlaz`, `db/unlock`, `db/doubleHand`, `db/standings`, `db/byeWinner` and `refusedHand` (Treseta only), `helpers/handEntry.ts` | same names | Tests of Treseta's rules (`tableOverview`: Treseta's hands, 41 and Custom's 0–99; the `db/` tests play custom hands to 41 and a bye worth `2 × BYE_MATCH_POINTS`; `byeWinner`: a league night's and a Kolo's bye give each match to the real team as its `winner_side`, and the migration `20261115140000_bye_winner_side` gives it to the byes written before; `roundClose` has no tournament table of one match; `tableLock` and `db/unlock` a Nedolazak of `NO_SHOW_SCORE` and a resumed match with a zvanje and a custom hand, and `db/unlock` Treseta's own tests of an unlocked match whose hands raised the target (41 : 41, and "na prolaz" level twice), which gets the tournament's minutes from the unlock and keeps them at the next hand; `db/doubleHand` Treseta's hands through `createResult`; `db/standings` Bela's two nights with each match one custom hand to 41) |

### Shared files with a small edit

| File | Treseta's edit |
|---|---|
| `_hooks/useStartGame.ts`, `round/lineup/[roundId]/page.tsx`, `league/[leagueId]/daily-standings/table/TablePreview.tsx` | `1001` → `MATCH_THRESHOLD` |
| `_lib/__tests__/adminGuards.test.ts` | One more rule (18 Nov 2026): a handler of one tournament, table or hand checks whose it is before it reads the request's body (`ownershipAfterBody`), since a body that doesn't parse answered someone else's table with 400 instead of 403. Treseta's hand-correction route had read the body first since `543f6e46` (10 Nov), which the 11 Nov sync's conflict kept, and now has Bela's order. Worth taking into Bela, where every handler already passes; once Bela has it, take Bela's |
| `league/[leagueId]/daily-standings/table/[roundId]/page.tsx` | `1001` → `MATCH_THRESHOLD` (the comment says "Custom" for "Ručni unos"); after a custom hand `save` passes `run` an `after` (before Bela's `anyway` and `allow`) that opens the "s ovim dosta" question (`DostaPrompt`, `askDosta` with the hand's place for `dostaAskHand`, and `pickDosta`); the "Do 51" flag (`TargetFlag`), or "na prolaz"'s `LevelFlag`, next to the admin pill; a match tab adds "· do 51"; `dostaCallers` gets `pad.matchEnd`, and `AdminEntryPanel` its `naProlaz` |
| `_lib/service/admin/recalc.ts`, `_lib/service/ratings/ratings.ts` | The ratings read each match's `winner_side` through `ratedMatch`, so a "s ovim dosta" win with fewer points is a win (Bela compares the points). `recalc.ts` also has `RATINGS_FROM`, below |
| `_lib/service/round/insertPairRounds.ts` | Bye matches `BYE_MATCH_POINTS : 0` (Bela: `301 : 0`), threshold `MATCH_THRESHOLD`, and the real team as each match's `winner_side` (`createByeMatches`; Bela has no `winner_side`), as a no-show's matches have it |
| `ongoing-match/ui/useMatchSides.ts` | Imports `TeamSide` from `_interfaces/side` |
| `_interfaces/round.ts`, `_interfaces/adminHand.ts` | A table's `match_end` (`RoundExtendedResponseValidation`) and the pad's `matchEnd` ("na prolaz", see Game rules) |
| `_store/ongoingMatchStore.ts` | The hands field is `results` (Bela: `belaResults`) |
| `_lib/service/admin/recalc.ts` | `RATINGS_FROM` = 1 Aug 2025, so the whole Treseta history is rated (Bela: 7 Oct 2025) |
| `_lib/rating/glicko2.ts` | One comment: "for teams of two" (Bela: "for Bela teams of two") |
| `public/static/kalkulator-turnira-bc05b74508.html` (root) | Kalkulator turnirskih formata: its two texts say a Kolo is one match "do 41" (Bela: "do 1001"), a game is 45 minutes at first (Bela: 35) and the bye wins 5 : 0 (`BYE_MATCH_POINTS`; Bela: 301 : 0) |
| `next.config.mjs` (root) | Redirects the old `/match/:id` to `/` |
| `package.json`, `package-lock.json` (root) | The name `treseta-tournament-app`, and `build` runs `node scripts/previewAdmin.js` after the migrations. On a lock file conflict, take Bela's lock file and put the two names back |
| `.gitignore` (root) | Also ignores `.env`, `/backups/` and `/e2e/report/` (`e2e/run.sh`'s report) |
| `.claude/skills/testovi/SKILL.md` (root) | Treseta's tests: a paragraph on shared code (tested in Bela) and Treseta's own (tested here, listed in this file); Treseta's hand entry and rules (Custom, Kaput, "s ovim dosta", zvanja 3 and 4; 11, 41, "na prolaz"); examples `5102b331` and Bela's #74 (Bela: `1bb39ea`, #74); db model `db/timeLimit.test.ts` and `createResult` (Bela: `doubleHand`, `createBelaResult`); rules of play from `_lib/game/scoring.ts` and `helpers/handEntry.ts` until Treseta has a generator; expectations from this file and Bela's DECISIONS; an issue for shared code goes to Bela, and no routine labels; the nightly run is `treseta-e2e-nightly` |
| `.claude/agents/e2e-reviewer.md` (root) | The range example `master..bela-sync`, the nightly run instead of the release review, intent from this file, and a step 5: Treseta's own code has its test here, and shared code changed here directly is a finding |

### Branding

| File | Treseta's |
|---|---|
| `_lib/brand.ts` (Treseta only) | "Trešeta Liga" and its accusative, no line above the name (Bela: "Piatnik"), the app icon's path (`icon`) and the transparent logo's (`logo`; Bela: the bell, `public/bell.webp`) |
| `layout.tsx`, `global-error.tsx`, `_ui/auth/AuthFrame.tsx`, `_ui/sp/DesktopShell.tsx`, `_ui/sp/PageMessage.tsx`, `_ui/profiles/PageParts.tsx`, `_ui/install/InstallSheet.tsx`, `_ui/home/PhoneHome.tsx` (three comments, and the header's brand: next to the rating chip the name takes two lines, smaller under 400 px), `_hooks/useLeagues.ts`, `league/[leagueId]/standings/page.tsx` (two comments) | Bela's "Bela Liga", "Piatnik Bela Liga", "Piatnik" and "BL" read from `BRAND` (the Brand block shows no eyebrow while `BRAND.eyebrow` is empty); the install sheet's titles and texts read `BRAND.name` and `BRAND.nameAccusative`. The install sheet's `AppIcon` draws `BRAND.icon` on cream where Bela draws `/icons/icon-192.png` (its bell). `AuthFrame.tsx`'s `Brand` puts `BRAND.logo` before the name (login, sign-up, Početna) where Bela puts the bell: on login the name is set in two lines and the logo is as tall as both. Početna's comments say logo where Bela's say bell |
| `public/manifest.webmanifest` (root) | `name`, `short_name`, `description`, and the maskable icon `icon-maskable-512.png` |
| `public/icons/*`, `public/logo.png`, `src/app/favicon.ico`, `src/app/icon.png` (root) | Treseta's flower logo (blue and yellow petals in a black ring), not Bela's "BL": `icon-192.png` and `icon-512.png` on a transparent background, `icon-maskable-512.png` and `apple-touch-icon.png` on the cream `#F5F2EA`; `logo.png`, `favicon.ico` and `icon.png` (the browser tab's, which Next links with a version) transparent. A Bela change to its icons is dropped, and Bela's bell (`public/bell.webp`) is not copied |

Bela's Blok is "Trešeta blok" here, in its text and its tests (REDESIGN_SYNC_PLAN.md).

New Bela text with the app's name or the sponsor uses `BRAND` here, and its file joins this table. Example league
names in Bela's tests and comments stay as they are, and `_lib/navStack.ts`'s storage key `bela.navStack` stays Bela's:
the apps have separate origins.

### Conferences

A league can split its teams into conferences, each with a name and a color. The color is a dot before the team's
name, and Daily's night table and League standings get a view per conference. Create Round can pair every conference
on its own ("Only within conferences"). Bela doesn't have conferences for now. The plan and decisions are in
[docs/arhiva/CONFERENCES_PLAN.md](docs/arhiva/CONFERENCES_PLAN.md).

Conferences are a core part of Treseta and stay as they are. A Bela change is merged around them and never changes
what they do, how they look or what they say; when it can't be (Bela reworks a screen or a flow they live in, and it
isn't clear where they go), the sync stops at that commit. In Create Round, conferences decide the pairing, and Bela's
seating (smoking tables) runs after it and only places the pairs at tables.

New files (Treseta only):

| Treseta | What it holds |
|---|---|
| `_lib/conferences.ts` | The palette (re-exported from `_styles/conferences.ts`), the rules for a league's list (none or 2–6, names and colors unique), the lookup the screens use, tonight's teams by conference for Create Round, and "Distribute evenly". Pure, unit tested in `_lib/__tests__/conferences.test.ts` |
| `_lib/service/league/conferences.ts`, `api/leagues/[id]/conferences/route.ts`, `api/leagues/[id]/conferences/teams/route.ts`, `_fetchers/league/conferences.ts` | Reading a league's conferences (public) and saving them and the teams' conferences (admin) |
| `_styles/conferences.ts` | The six conference colors, kept in `_styles/` with the design tokens (the tokens test skips it) |
| `_hooks/useConferences.ts`, `_hooks/useConferenceFilter.ts` | A league's conferences for the screens, and the conference picked on Daily and League standings |
| `_ui/sp/TeamDot.tsx` | The dot before a team's name, taken from the Start Game card |
| `_ui/league/ConferenceEditor.tsx`, `_ui/league/ConferenceFilter.tsx`, `league/[leagueId]/manage/ConferencesCard.tsx`, `league/[leagueId]/manage/ConferenceParts.tsx` | The editor, the filter chips, and Manage League's conference cards and team picker |

Shared files with Treseta's conference code. A Bela change to one of them is merged around that code, as for a small
edit:

| File | Treseta's edit |
|---|---|
| `_interfaces/league.ts`, `_lib/service/league/leagues.ts`, `_fetchers/league/leagues.ts`, `_hooks/useLeagueTeams.ts`, `api/leagues/[id]/teams/[teamId]/route.ts`, `_ui/admin/LeaguePhone.tsx` | Create League takes conferences; a league's team list has each team's `conference_id`, and the team PATCH sets it (a team added on the phone's league screen starts with `conferenceId: null`) |
| `_interfaces/round.ts`, `api/rounds/generate-multiple/route.ts`, `_fetchers/round/createMultipleRounds.ts`, `_ui/round/CreateRound.tsx` | Create Round (desktop): the "Samo unutar konferencija" switch (`withinConferences`, under Rounds and Window, next to the smoking tables; the fetcher sends it after `smokingTables`) and the team list's dots. The switch is local state, off for every league, outside Bela's saved Novo kolo draft; `useCreateRound` also returns `hasConferences`, `withinConferences` and `setWithinConferences` for the phone. The route gives the teams their average age, pairs (by conference when asked), checks repeats, then Bela's `seatRounds` only places the pairs at tables |
| `_ui/admin/CreateRoundPhone.tsx`, `_ui/admin/DraftPhone.tsx` | The admin's phone: Novo kolo has the "Samo unutar konferencija" switch under the window, and Skica kola the teams' dots (its rows from `draftTableRows` with the league's conferences; `DraftTableList` draws each name with `TeamLabel`, whose `nameSx` gives Bela's two lines) |
| `_lib/matching/multipleRoundMatching.ts` | `generateGroupedRoundPairings` at the end of the file, which pairs every conference on its own with the unchanged pairing; a conference with too few teams throws `InvalidResultError` (a 400) |
| `api/rounds/open/route.ts`, `_fetchers/round/getOpenByPlayerId.ts`, `_hooks/useOpenTable.ts`, `_ui/home/StartCard.tsx` | The Start Game card shows the two teams' conference colors (green and red in a league without conferences) |
| `_lib/ui/standings.ts`, `_lib/ui/tables.ts`, `_ui/sp/Standings.tsx`, `_ui/sp/Controls.tsx`, `_ui/sp/index.ts`, `_lib/__tests__/conferences.test.ts` | Standings and table rows carry each team's conference (`conferenceOf` is a field of `toStandingsRows`' options; `toTableRows` has it as a third parameter, `draftTableRows` as a second), the standings draw its dot before the linked name (after the team's avatar, on the podium cards, the phone rows and the desktop table), a tab item can have a dot, and the kit exports `TeamDot` |
| `league/[leagueId]/daily-standings/page.tsx`, `league/[leagueId]/daily-standings/ui/RoundTables.tsx`, `league/[leagueId]/daily-standings/ui/RoundEditing.tsx`, `league/[leagueId]/standings/page.tsx`, `_ui/home/DesktopHome.tsx`, `league/[leagueId]/manage/DraftView.tsx` | The dots (also on Skica's tables, which replaced the pairings page, in and out of Uredi stolove; at a published round's tables the phone puts the avatar before the dot and name, and the desktop row puts the avatars next to the score with the dots just outside them), and the conference filter on Daily's night table and League standings. Ukupni poredak's +/− shows on the whole league's table only, not in a conference's view. Uredi stolove's pickers (on Dnevni poredak and in Skica: the desktop's pair dialog and the phone's pair sheet) take the league's `conferenceOf` and put each team's dot before its name, in the lists and the picked fields (the bye has none); `DesktopRound` on Dnevni poredak passes it on |
| `league/new/page.tsx`, `league/[leagueId]/manage/page.tsx`, `league/[leagueId]/manage/LeagueDetailsView.tsx` | Nova liga's Conferences switch and editor before Okupljanje (and their count in its summary); Upravljanje ligom's team picker, filter and Distribute card (Podaci shows the conferences card as its `aside`, under Okupljanje in the right column) |

The database part (the `Conference` table and `LeagueTeam.conference_id`) is under Database.

### Database

| Path (root) | Kind | Treseta's |
|---|---|---|
| `prisma/schema.prisma` | Own version | Bela's schema with Treseta's hand tables (`Result`, `OngoingResult`: `team1_game_points`, `team2_game_points`, `custom`, `dosta_side`, and each team's zvanja `team1_zvanja3`, `team1_zvanja4`, `team2_zvanja3`, `team2_zvanja4`) and `Match.winner_side`, without Bela's announcement tables and without `TeamScore.tournament_id` (see Turniri). `Tournament.declarations` and `Round.declarations` are Bela's; `Tournament.match_end`, `Round.match_end` and the `MatchEnd` enum (migration `20261111160000_match_end`) are Treseta's, with `score_threshold`. Bela's changes to the other models are merged in. The datasource also has `directUrl = env("DATABASE_URL_UNPOOLED")`, so migrations use Neon's direct connection (Bela has only `url`). Treseta also has the `Conference` table and `LeagueTeam.conference_id` (see Conferences), and Lokacije (see Lokacije): the `Location` table, `location_id` on `League`, `LeagueNight` and `Tournament` where Bela has `location_name`, `location_address` and `location_url`, `LeagueNight.second_location_id`, `LeagueNightTeam`, `Round.location_slot`, and `slot` in `CreateRoundDraft`'s key |
| `prisma/migrations/**` | Treseta only | This database's history. Bela's migrations are never copied: a Bela schema change gets a Treseta migration with Bela's SQL adapted to this schema, named with a timestamp after the newest migration here. Bela's names can collide with Treseta's: Bela's `20261011120000_league_nights_burza` has the timestamp of Treseta's `20261011120000_match_like_bela`, so it came as `20261011233000_league_nights_burza`, and Bela's `20261014120000_round_status` has the timestamp of Treseta's `20261014120000_s_ovim_dosta`, so it came as `20261014130000_round_status`, and Bela's `20261111120000_hide_entries` has the timestamp of Treseta's `20261111120000_zvanja`, so it came as `20261117120000_hide_entries` and Bela's `20261112120000_night_rounds` as `20261117120100_night_rounds`, after Lokacije's `20261115120000_locations_drop_text`. Bela's `20261123120000_join_indexes` is here under its own name, with the indexes on `Result` and `OngoingResult` (Bela: `BelaResult`, `OngoingBelaResult` and the announcement tables), and Bela's `20261120120000_tournament_smoking_tables` came as `20261123120100_tournament_smoking_tables`. Bela's `20261114130000_night_second_rounds` (a second place's own Broj kola) isn't copied: see Lokacije |
| `prisma/seed.ts` | Own version | The Treseta seed (users `admin` and `player`, a league of 8 teams in two conferences, playing 16 Thursday nights from five weeks before the last Thursday at Caffe bar Kartaš; Lanterna in Lokacije, and the next night at both places with Sjever at Kartaš, three of Jug at Lanterna and Lavovi not placed). Seed data for new Bela tables is added here, with a place as `location_id` |
| `prisma/usefulQueries/**` | Own version | Treseta's queries, with `transition_checks.sql`. Bela's aren't copied |

### Repository files

| Path (root) | Kind |
|---|---|
| `README.md`, `.windsurfrules` | Own version |
| `CLAUDE.md` | Own version: Bela is primary, then Bela's Tests and Supported layouts sections word for word (a Bela change to those two comes over) |
| `ORKESTRACIJA_AGENATA.md`, `UNIT_PLAN.md`, `E2E_PLAN.md` | Own version: Treseta's plans, built on Bela's. A Bela change to its plans is carried in only when it changes how Treseta tests (the skill, the hook, the suite, the generator) |
| `.claude/skills/testovi/SKILL.md`, `.claude/agents/e2e-reviewer.md` | Small edit (below) |
| `rutine/` | Treseta only: `README.md` and `treseta-e2e-nightly.md`, the prompt of Treseta's nightly test run. Bela's `rutine/` is Not copied, so a Bela change to its `rutine/README.md` is dropped here |
| `docs/arhiva/` | Treseta only: `TRANSITION_PLAN.md`, `CONFERENCES_PLAN.md`, `TOURNAMENTS_PLAN.md`, `ZVANJA_PLAN.md`, `ProcessFlow.md` and `Task.md`, moved there on 15 Nov 2026 as Bela did with its own; Bela's `docs/arhiva/` is Not copied |
| `BELA_SYNC.md`, `LOCATIONS_PLAN.md`, `REDESIGN_SYNC_PLAN.md`, `.env.example` | Treseta only |
| `e2e/seed/play.ts`, `e2e/seed/live.ts`, `e2e/seed/verify.ts` | Own version: the generator plays and checks Treseta's game (11 points, Kaput, zvanja 3 and 4, Custom and "s ovim dosta", 41/51, "na prolaz", bye and no-show 5 : 0, table wins by `winner_side`). A Bela change that isn't about Bela's game (a new scenario field, a faster write) is carried in |
| `e2e/seed/scenarios/places.ts`, `e2e/local/env.e2e`, `e2e/sekcije/K.md`, `e2e/sekcije/L.md`, `e2e/helpers/k.ts`, `e2e/tests/liga/k-*.spec.ts`, `e2e/helpers/l.ts`, `e2e/tests/liga/l-*.spec.ts` | Treseta only: the places (Lokacije) the leagues and tournaments point at; the suite's made-up env (Treseta doesn't track `.env`); the conferences and places sections, and their tests (Bela has no conferences, and keeps one place per night as text) |
| `e2e/seed/context.ts`, `e2e/seed/index.ts`, `e2e/seed/scenarios/*.ts` | Small edit: places in the catalog and made first; Treseta's league names, 45 minutes, `location_id`, `NO_SHOW_SCORE`, `BYE_MATCH_POINTS`, wins by `winner_side`, `score_threshold` and `match_end` on tournaments, and the "na prolaz" tournament where Bela has the one with hidden sign-ups (Sakrij broj prijava came with the sync of 17 Nov 2026; the world's tournaments send `hide_entries: false`, and none hides its count yet) |
| `e2e/local/app.sh`, `e2e/helpers/fixtures.ts`, `e2e/playwright.config.ts` | Small edit: databases `treseta_e2e_<id>` and ports 4000+ (Bela's are 3900+, so both suites run at once), the sections K and L and the id `nightly` (port 4040, `e2e/run.sh`'s), the env from `e2e/local/env.e2e`; the install sheet kept away with `navigator.standalone` (configurable, so `blok-instalacija` opens its page in the browser), where Bela sets its install snooze |
| `e2e/run.sh` | Treseta only (18 Nov 2026): the whole suite on one target for the nightly run (`rutine/treseta-e2e-nightly.md`), on the local harness: `next build`, a fresh generated world through `e2e/local/app.sh` (id `nightly`), every test with one retry, the report in `e2e/report/`, the server and database taken down. Bela has no `run.sh` (its plan's compose stack was never built); if Bela makes one, compare and keep the routine's contract (`--sha`, `--data seed`, `e2e/report/`) |
| `E2E_SUITE_PLAN.md`, `e2e/sekcije/README.md`, `e2e/sekcije/C*.md`, `e2e/FLOWS.md` | Own version: Bela's plan and briefs with Treseta's game, ports and sections |
| `e2e/helpers/scorepad.ts`, `e2e/helpers/c1.ts`, `e2e/tests/liga/c1-*.spec.ts`, `e2e/helpers/c5.ts`, `e2e/tests/liga/c5-*.spec.ts`, `e2e/helpers/c2.ts`, `e2e/tests/liga/c2-*.spec.ts`, `e2e/helpers/c3.ts`, `e2e/tests/turniri/c3-*.spec.ts`, `e2e/helpers/c4.ts`, `e2e/tests/liga/c4-*.spec.ts`, `e2e/helpers/c6.ts`, `e2e/tests/prijava/c6-*.spec.ts`, `e2e/helpers/c9.ts`, `e2e/tests/profil/c9-*.spec.ts`, `e2e/helpers/c8.ts`, `e2e/tests/burza/c8-*.spec.ts`, `e2e/helpers/b.ts`, `e2e/tests/dozvole/b-*.spec.ts`, `e2e/helpers/c7.ts`, `e2e/tests/turniri/c7-*.spec.ts`, `e2e/helpers/a.ts`, `e2e/tests/smoke/a-*.spec.ts` | Own version: the scorepad helper and section C1 play Treseta's hand entry (Zvanja 3 and 4, the 11-split, Ručno and "s ovim dosta", Do 51); C3 tests Treseta's tournament day (Nedolazak 4/6/10, Uredi ishod, Vrati stol, "na prolaz", 5 : 0), and its Sakrij broj prijava tests make their own tournament with `hide_entries` and Treseta's request (a place, 41, "s ovim dosta", 45 minutes) where Bela's use the world's `tournaments.hidden`; C4 Treseta's Vrijeme partije (45 minutes, 5 more per raised target); C5 Treseta's reopening of a corrected match (`467ea599`) and its no-winner warnings, and `c5-otkljucaj` is Bela's Otključaj partiju spec on Treseta's hands and 45 minutes ("Sljedeće kolo" with the table moved to the league night, its own restore through Treseta's admin hand routes) with a Treseta-only test of a match level at 41 (to 51) that gets the tournament's 45 minutes from the unlock, not 50, and keeps them at the next hand. C6, C8 and C9 are Bela's (`972cd52`, `ba24386`, `2e846dd`) on Treseta: no install sheet on Prijava, the brand "Trešeta Liga", Gost i poziv's "Sjedni za stol." and `?next=` (since 17 Dec 2026), Treseta's icon as C9's photo, C8's `dropNight` putting a night's Podjela back too, C8's own test of a guest's login from Objavi, and C9's chips by `@username` since `5defdb6` (usernames public) came with the sync of 17 Nov 2026. B and C7 are Bela's (`b9200c7`, `df3655d`, with `f6c8af3`'s issue numbers) on Treseta: B's table is built from Treseta's routes (`api/ongoing-result`, conferences, Lokacije, Podjela, and Bela's Otključaj partiju since the sync of 17 Nov 2026) and C7 tests the organizer's Treseta tournament (Lokacija, Igra se do, Kraj partije, Uredi ishod 5 : 0, Vrati stol, Vrijeme kola, the Konferencije, Podjela and Lokacije refusals), both without Bela's `8db335f` (DECISIONS #99) until it comes with the sync. A is Bela's (`6ce96bd`, `f6c8af3`) with Treseta's pages: Lokacije, the Zvanja and Igra steps where Bela has its trump caller and announcements, Upravljanje ligom's Ekipe, Podaci, Podjela and Kola views, a tournament Kolo with Vrijeme kola, Uredi ishod and Vrati stol, the "na prolaz" tournament where Bela has hidden sign-ups, and Treseta's guest (Bela's guest Početna and `?next=`, with the league's season table public). `e2e/helpers/health.ts` is Bela's word for word (A's extension). Bela has the same paths for Bela's game. `e2e/helpers/fixtures.ts`' `api()`, `login()` and per-context `X-Forwarded-For` are word for word Bela's pilot (Bela `267f515`) |
| `scripts/previewAdmin.js` | Treseta only: on a Vercel preview, makes `lkrcelic` (password `sifra`) an admin on the preview's Neon branch, and fails the build if that database is production |
| `public/card.png` | Treseta only, left from the old app and unused |

### Not copied from Bela

- `public/bell.webp`, Bela's bell (see Branding).
- `.env` (Bela tracks it; here it is ignored), `next-env.d.ts` (ignored here), `.idea/`, `bela-tournament-app.zip`,
  `tmp-file.ts`, `skills-lock.json`, `backups/`, and `.claude/` except the skill `testovi` and `.claude/agents/`.
- Bela's documents: `PLAN.md`, `DECISIONS.md`, `BACKEND_REVIEW.md`, `REFINEMENTS.md`, `TEST_REPORT.md`, `BLOCKERS.md`,
  `RATING_INTEGRATION.md`, `docs/arhiva/**`, `rutine/**` (Bela's routine prompts), any other Markdown file Bela
  adds at its root, and its `reports/` folder. `CLAUDE.md`, `ORKESTRACIJA_AGENATA.md`, `E2E_PLAN.md` and `UNIT_PLAN.md` have Treseta's own
  versions (Repository files).
- Bela's Playwright tests on Bela's hands, which Treseta's own specs cover: `e2e/tests/liga/c5-dopisi-igru.racunalo.spec.ts`
  and `c5-upozorenje.spec.ts` (Treseta's `c5-bez-pobjednika` and `c5-ispravak`). Bela's newer tests of shared flows that Treseta's own C3,
  C4 and C7 don't have yet (Pušački stolovi on a tournament, Kolo 1 before Početak, Javi organizatoru, the open
  tournament page's polling, a player's correction after Vrijeme partije) are to be ported.
- Bela's Švicarac + playoff specs that play Bela's hands through Bela's `e2e/helpers/turnir.ts` (`accb3a9f`, DECISIONS
  172–175): `e2e/helpers/turnir.ts`, `e2e/tests/turniri/c3-turnir-do-finala.spec.ts`, `c3-ispravak-crte.spec.ts`,
  `c3-odlazak-iz-glavne.spec.ts`, `c3-playoff-nedolazak.spec.ts` and the phone's `c3-turnir-sljedece-nedjelje.spec.ts`,
  with their FLOWS.md rows (the sync of 20 Dec 2026). To be ported onto Treseta's c3 helpers and hands (`handsTo`,
  `playTable`), like the newer tests above.
- Bela's E2E files have Treseta's versions since 15 Nov 2026 (branch `e2e-suite`, [E2E_SUITE_PLAN.md](E2E_SUITE_PLAN.md)):
  see Repository files. A Bela change to them is carried in by their kind there.
- Bela's database files: `prisma/migrations/**` (see Database), `prisma/seedHelpers.ts`, `prisma/usefulQueries/**`.
- Bela's game: `_lib/bela/`, `_interfaces/belaResult.ts`, `_interfaces/belaPlayerAnnouncement.ts`, `_store/bela/`,
  `_lib/__tests__/handPreview.test.ts` (the Σ with pad and štiglja, `e5b82b7`, which Treseta's Σ doesn't need),
  `_fetchers/ongoingBelaResult/`, `_lib/service/ongoingBelaResult/`, `api/ongoing-bela-result/`, and the hand entry's
  trump-caller and announcement steps (`ongoing-match/[matchId]/ongoing-result/new/` and `…/[resultId]/`:
  `trump-caller/`, `announcement/`; `…/ui/pages/TrumpCallerPage.tsx`, `…/ui/pages/AnnouncementPage.tsx`). Their
  Treseta counterparts are under Game rules.
- Unused images: `public/TitleBackground.png`, `public/TitleBackgroundSponsors.png`, `public/background.png`,
  `public/title.png`.

### Gost i poziv with the league public

Bela's Gost i poziv (`3b85bfa`, DECISIONS #75, and `8e91edf`, `578330e`, `78caddb`) came over by hand on 17 Dec 2026, as
Phase 1 of the redesign ([REDESIGN_SYNC_PLAN.md](REDESIGN_SYNC_PLAN.md)): the guest's Početna (`_ui/home/GuestHome.tsx`),
the "Sjedni za stol." sheet (`_ui/auth/GuestSheet.tsx`, `_store/guestSheetStore.ts`) on a tournament's Prijavi se,
Burza's "Prijavi se da vidiš broj" and the menu's locked items, and Prijava and Registracija coming back to any page
(`?next=`: `loginUrl`, `authHref`). What stays Treseta's: the league's season table is public, as it always was here
(Bela closed it with Gost i poziv and opened it again on 30 Nov 2026).

| File | Treseta's edit |
|---|---|
| `_lib/pageGate.ts`, `_lib/publicPaths.ts` | `/league/<id>/standings` stays open (Bela at `d3aec1ff`: closed; Bela's later `isPublicLeaguePath` is the same rule) |
| `_ui/home/GuestHome.tsx` | Ukupni poredak is an open tile, and the locked night says "Ligu igraju samo igrači s računom." (Bela: the tile locked, "Ligu prate i igraju …"); the header sets "Trešeta Liga" in two lines, as PhoneHome does, so it fits beside Prijava |
| `_ui/sp/DesktopShell.tsx` | the guest's menu opens Ukupni poredak; Dnevni poredak, Rejting and Raspored are locked |
| `_ui/auth/GuestSheet.tsx` | no suits over the title until Treseta has pictures of its own suits (Bela: ♥ ♠ ♦ ♣ cards, later bela's suit pictures) |
| `api/leagues/route.ts`, `api/leagues/[id]/standings/route.ts` | no `requireUser` (Bela at `d3aec1ff` asked for one) |

Their tests: `_lib/__tests__/pageGate.test.ts` and `session.test.ts` (the season table is an open page, `?next=` from
any page), and the Playwright tests `e2e/tests/prijava/c6-prijava.racunalo.spec.ts` › a guest's Liga on the computer's
Početna opens Ukupni poredak and keeps the other league pages locked behind Sjedni za stol. and `c6-prijava.racunalo.spec.ts` › a guest's
menu on the computer opens Ukupni poredak and keeps the other league pages locked behind Sjedni za stol.

### The player redesign (Phase 2, 17 Dec 2026)

Bela's redesign packages 1–4 (`8a6a8ce2..411c5efb`: the bottom bar, the sub-page top row, Početna in three states with
its blue cards and live panels, Natjecanja, Zajednica, Karta) came over by hand ([REDESIGN_SYNC_PLAN.md](REDESIGN_SYNC_PLAN.md)
Phase 2), each adapted commit with its "Treseta:" paragraph. What stays Treseta's in them:

| File | Treseta's edit |
|---|---|
| `_ui/shell/PlayerHeader.tsx` | Početna's brand takes two lines (one word each), smaller under 400 px (`BRAND_NAME`), as Treseta's PhoneHome had it: "Trešeta Liga" is longer than "Belatronika" |
| `_ui/home/StartCard.tsx` | Započni igru shows each team's conference dot: on the computer in place of the side's color, on the phone beside the initials (Bela: initials only). Tested by `e2e/tests/liga/k-tocka.spec.ts` › Započni igru on Početna shows the two teams' conference colors… |
| `_ui/home/LivePanels.tsx` | The league's Poredak i kola under the blue box passes the conferences (`useConferences`) to Ukupni and Dnevni poredak and the Kolo's tables, and draws each standings row's name with its dot (`TeamLabel`). Tested by `e2e/tests/liga/k-tocka.spec.ts` › Poredak i kola under Početna's blue box shows each team's dot in its conference color on Ukupni and Dnevni poredak and the Kolo's tables |
| `_ui/home/BlueCard.tsx` | No league bans (BELA_SYNC.md · Tu smo without the bans): `banned` is always false and there is no Zabrana box; the league's Sljedeći stol has the conference dots beside the initials (`TableShape`'s `conferences`; tested by `e2e/tests/liga/k-tocka.spec.ts` › Sljedeći stol on Početna shows the two teams' conference colors, the player's own team first); the tournament's kind line adds "· do 51" and "· na prolaz" (Igra se do, Kraj partije) with `rulesChips` in `_lib/tournaments.ts`, which `_ui/tournaments/PlayerParts.tsx` uses too (tested by `_lib/__tests__/tournaments.test.ts` › a tournament card's chips name only what differs from a league match: bez zvanja, do 51, na prolaz) |
| `_ui/home/LeagueArrival.tsx` | Without Bela's `banLine` |
| `_ui/home/PhoneHome.tsx` | The Blok card reads "Trešeta blok" and "Upiši igre i zvanja." (Bela: Bela blok, štiglje); no ban on Odlazimo |
| `_ui/home/GuestHome.tsx` | (the computer's guest Početna) Ukupni poredak is an open tile (`OpenTile`, Bela's former HomeTile); the tab is kept under `treseta.homeTab` |
| `blok/page.tsx` | The teaser until Phase 3 read "Tvoj trešeta blok"; since Phase 3 it is Trešeta blok's home (see below) |
| `_lib/service/location/coords.ts` | The Maps link lookup's User-Agent is "TresetaLiga" |
| `_lib/service/league/nights.ts` | `tonightOverLeagues`, `playedOut` and a night's `over` (Bela's DECISIONS 104, 115) without `second_rounds_per_night`: a night is played out once every place has played the night's Broj kola (Lokacije). Tested by `_lib/__tests__/db/tonightOver.test.ts` (two Kola at each of two places) |
| `_lib/service/league/arrival.ts` (Treseta's own) | Odlazimo after a Kolo is out at the team's place leaves (`koloOut`, Bela's DECISIONS 119); the night is still over only when every place has played the night's Broj kola, and there are no bans. Bela's `notHereTonight` and `lockArrivals` are as Bela's. Tested by `_lib/__tests__/db/arrivalLeave.test.ts` › two places: a Kolo out only at the other place keeps Odlazimo a withdrawal; one out at the team's own place makes it a leave |
| `_lib/service/round/publication.ts` | A Skica with a team no longer here isn't published (Bela's DECISIONS 121), without Bela's ban check (`assertMayPlay`) |
| `_hooks/useOpenTable.ts`, `_lib/ui/tables.ts`, `league/[leagueId]/manage/DraftView.tsx`, `league/[leagueId]/manage/DatesView.tsx` | The conferences beside Bela's new fields (`wins`, `draftGone`); a new night's row has no `second_rounds_per_night` |

The Playwright that came with it:

- Bela's specs that are Bela's word for word here: `e2e/tests/navigacija/*` with Treseta's names ("Trešeta blok", the
  header "Trešeta Liga"), `e2e/tests/burza/c8-odigrana.spec.ts`, `e2e/tests/dozvole/b-poredak-javan.spec.ts`,
  `e2e/tests/liga/c1-skica-nije-tu.spec.ts`, `e2e/helpers/nightEnd.ts`. They keep Bela's Croatian test names.
- Own version: `e2e/tests/navigacija/nav-natjecanja-zavrseno.spec.ts` (Treseta's hands) and `nav-zajednica.spec.ts`
  (Treseta's `publishNextKolo` and `removeTournament`); `e2e/helpers/leagueTable.ts` (four 11 : 0 hands a match).
- Treseta's own specs took Bela's new checks on Treseta's helpers: `c3-kolo2` (#85 on Početna with Poredak i kola,
  Odlazimo between a tournament's Kolos, Kolo 1's table ends), `c1-kraj` (Kraj kola ends with Gotovo), `c1-stol`
  (the board's top row), `b-dozvole` (`/api/locations/map`), `a.ts` (the guest's and a player's Početna, Igrači and Ekipe).
- `e2e/helpers/c3.ts` has Bela's names (`day`, `escape`, `Entry`, `pickTeams`, `markArrived`, `runClock`, `makeReady`,
  the `admin` and `tournaments` fixtures) made of Treseta's helpers, so Bela's specs need few edits; Bela's
  `publishNextKolo`, `koloTables`, `playTable` and `removeTournament` keep Treseta's arguments.
- Treseta's own specs keep their English test names (Bela `1d56bcd6` put every test name in Croatian): `e2e/FLOWS.md`
  and this file cite them. Bela's sections of FLOWS.md for the redesign (Navigacija) are taken as Bela has them.
- The generator: `e2e/seed/scenarios/places.ts` gives both places Karta's coordinates, and `tonight.ts` has Bela's
  `playedOut` league.

Migration `20261129120000_location_coords` is Bela's SQL as it is (two nullable columns on `Location`).

### Trešeta blok (Phase 3, 18 Dec 2026)

Bela blok (`5bac4bb1..dbfc9eac`, Bela's REDESIGN_PLAN.md package 5) came over by hand as Trešeta blok
([REDESIGN_SYNC_PLAN.md](REDESIGN_SYNC_PLAN.md) Phase 3): Bela's screens, serije, Mi · Vi, history, sharing, public
pages and Izreka dana, scored by Treseta's rules. What stays Treseta's:

| File | Treseta's version |
|---|---|
| `_lib/blok/rules.ts`, `_lib/blok/entry.ts` | Own version on `_lib/game/scoring.ts`: a hand is 11 points, or a custom hand (Ručno, up to 99 a side, no zvanja); zvanja 3 and 4 by count as the cards allow (`canAddZvanje`); a partija goes to 31, 41 (default) or 51 by `matchState` (level at or above the target: 10 more; "s ovim dosta" with a custom hand that reaches it wins), so `gameWinner` and `gameState` take the hands (Bela: the score); `dostaSides`; the stats are Zvanja (points), Kaput (hands of 11 : 0) and Dosta (partije won by the call). Bela: the trump caller, pad, štiglja, zvanja 20–200, 501/701/1001, Padovi, Rušenja, Zvao adut, Štiglje. Tested by `blokRules` and `blokEntry` (Treseta's own) |
| `_lib/blok/device.ts`, `_lib/blok/view.ts`, `_interfaces/blok.ts` | A guest's Mi · Vi checks Treseta's hand (zvanja counts, `custom`, `dosta`) and refuses a call that can't stand, also in a copy read back from the phone; "41 · sa zvanjima" / "bez zvanja"; the requests take Treseta's hand and targets. Tested by Bela's `blokDevice`, `blokView`, `blokRequests` with Treseta's hands |
| `prisma/schema.prisma`, migration `20261130120000_treseta_blok` | Bela's `bela_blok` with Treseta's `BlokHand` (`game_points1/2`, `team1_zvanja3/4`, `team2_zvanja3/4`, `custom`, `dosta_side`, CHECKs for 11 together unless custom, a custom hand ≤ 99 without zvanja, "s ovim dosta" only on a custom hand), a target of 31, 41 or 51, and `CardSuit` with Treseta's suits (`SPADE`, `KOPE`, `BATE`, `DINARI`; Bela: `HERC`, `KARO`, `PIK`, `TREF`) |
| `_lib/service/blok/core.ts`, `games.ts` | The hand's columns as above; a partija's winner from its hands, and a new hand or a correction that leaves "s ovim dosta" short of its target is refused (`checkCall`). Tested by `db/blok.test.ts`: Bela's with Treseta's hands, plus Treseta's own ("s ovim dosta" on the server, a level score and a correction that takes a call away, the hand's CHECKs) |
| `_ui/blok/HandEntry.tsx` | Own version: the side boxes with the zvanja strip, Zvanja 3 and 4, the keypad with Ručno in Štiglja's place (`PointsKeypad`'s `onCustom`), and after a custom hand that reached the target the league's `DostaPrompt` (its sides from `entry.ts`'s `askDosta`); a board's tap opens it on that side (`?strana=`, Bela's `?zvao=` picks the caller). Since 20 Dec (Treseta's canvas "Upis igre: zvanja u redu tipki", option B): the room goes mostly to the keys (`grow`: a gap 1, the boxes 3.5, a row of keys 2.75; Bela: the boxes 2, the keypad 2), so the boxes are about Bela's height and 12 % more; their numbers are larger (the name 19 px, the game points up to a third of the box's width, the pill 19, Ukupno 26 in a 32 px strip; Bela: 15, 23 %, 15, 18 in 24), since Treseta's are two digits at most; without zvanja the zvanja row stays in its place, hidden, so the keys don't move. Tested by `blok-mi-vi.spec.ts` › Upis igre: 3, 4 i Obriši zvanja su red tipki … |
| `_ui/blok/Scorepad.tsx` | The winner and the target from the hands (`gameState`): "Izjednačeno · igra se do 41", "Pobjednik partije: … (s ovim dosta)" |
| `_ui/blok/Settings.tsx` | Igra se do 31 · 41 · 51; Sa zvanjima · Bez zvanja (Bela: Samo Bela); the sheet lists Treseta's zvanja (tri iste ili napola 3, četiri iste 4) |
| `_ui/blok/Result.tsx`, `Share.tsx`, `PublicResult.tsx` | Zvanja, Kaput, S ovim dosta (`STAT_ROWS`, three rows on the picture too); `BRAND.name` where Bela has `APP_NAME` (Belatronika); the public page says "bod/boda/bodova" |
| `_ui/blok/BlokParts.tsx`, `blok/izreka/page.tsx`, `izreke/page.tsx` | Treseta's suits by name; `SuitMark` draws a tile with the suit's initial until Treseta has its suit pictures (`SUIT_IMAGE` is empty). Bela's `public/blok/herc.png`, `karo.png`, `pik.png`, `tref.png` are Not copied. The score sheet drawing has Treseta's hands |
| `blok/page.tsx`, `blok/ekipe/page.tsx`, `_ui/teams/NewTeamForm.tsx`, `TeammateAdd.tsx`, `_ui/tournaments/SignUpSheet.tsx` | "Tvoj trešeta blok"; the invites and the team form say `BRAND.name` ("Trešeta Ligi") and "igramo trešetu" where Bela says Belatronici and Belu |
| `ongoing-match/ui/WizardParts.tsx` | Treseta's version with Bela's `compact` keypad, and `onCustom` (Ručno). Since 20 Dec `ZvanjaButtons`' `blok` is 3 · 4 · Obriši zvanja in one row of keys like the keypad's, which grows with the room as a row of the keypad does, Obriši zvanja outlined like X; the `compact` keypad's digits are 30 px (26, 24 on short screens; Bela: 25). Both from `BLOK_KEY`. Tested by `blok-mi-vi.spec.ts` › Upis igre: 3, 4 i Obriši zvanja su red tipki … |

The Playwright: `e2e/tests/blok/*` are Bela's with Treseta's hands (`helpers/blok.ts` `enterHand`: a side, its zvanja
and points, or Ručno with the "s ovim dosta" answer), targets and suits, plus Treseta's own test of a level score and
"s ovim dosta" in Mi · Vi (`blok-mi-vi.spec.ts` › Mi · Vi do 31: izjednačeno na cilju …) and of Upis igre's own layout
(`blok-mi-vi.spec.ts` › Upis igre: 3, 4 i Obriši zvanja su red tipki …); `e2e/FLOWS.md` has the section.

### The redesign's Phase 4 (19 Dec 2026)

Bela's `dbfc9eac..a50ad6ac` (1–9 Dec: Blok polish, the scorepads' order, Izađi iz ekipe, Pušački stolovi on Skica kola,
whole numbers, live tables, blue cards, long names in three steps, medals, Izreka dana) came over commit by commit
([REDESIGN_SYNC_PLAN.md](REDESIGN_SYNC_PLAN.md) Phase 4), each adapted one with its "Treseta:" paragraph. Bela's
`CHANGELOG.md` and `DECISIONS.md` are Not copied, so the commits that only touched them came up empty. Skipped: Bela's
suits over "Sjedni za stol." (`0b898431`, `b916745b`; the row for `_ui/auth/GuestSheet.tsx` stands), Belatronika's
header on a 360 px phone (`e62cd011`; Treseta's brand has its own two lines), Bela's Tko je zvao (`4a5f06df`), and the
Upis igre layout rounds (`4d4f24ea`, `e899a6d6`, `0ee7dd29`, and the layout parts of `8ce6f881` and `d3e591e3`), which
came over as one Treseta port (`0318cd5c`) after the chain, their shared parts (FitText, `ActionPair`) with their
commits. What stays Treseta's:

| File | Treseta's edit |
|---|---|
| `_ui/sp/TeamDot.tsx` | `TeamLabel`'s `fit`: the name in Bela's three steps (`FitText`, Bela's DECISIONS 135) beside the conference dot |
| `_ui/sp/Standings.tsx`, `league/[leagueId]/daily-standings/ui/RoundTables.tsx`, `_ui/home/LivePanels.tsx` | Bela's `FitText` names through `TeamLabel fit`, with Bela's sizes, so the conference dots stay; RoundTables' live figures (`tableFigures`) as Bela's |
| `_ui/home/BlueCard.tsx`, `_ui/home/StartCard.tsx` | The conference dot before the `FitText` name; Sljedeći stol without the score (Bela's DECISIONS 136) keeps its dots; no Zabrana box; the tournament card's format line is gone as in Bela, Treseta's rules chips with it |
| `_ui/blok/HandEntry.tsx` | Own version on Bela's final layout (canvas A6.1, DECISIONS 130–134 and 140): the sides' boxes with the game points large, the zvanja pill and Ukupno; no Tko je zvao, Pad or Štiglja; Zvanja (3, 4) only in a serija with zvanja and not on Ručno; the keypad with Ručno |
| `ongoing-match/ui/WizardParts.tsx` | `SHORT` and `SHORTER` as Bela's; `ZvanjaButtons`' `blok` (Bela's heights for Blok, the computer's panels keep theirs); the compact keypad grows as Bela's |
| `_ui/blok/Settings.tsx` | Treseta's zvanja without the card pictures (Bela's `849b82ca`) |
| `_ui/blok/BlokParts.tsx`, `_interfaces/blok.ts`, `blok/izreka/page.tsx` | Izreka dana as Bela's option B (80 characters, smaller by length, `@anonimni igrač`) with Treseta's suits; the big suit in the corner is `SuitMark`'s tile turned and sized as Bela's picture of the matching suit (`BIG_SUIT`) until Treseta has suit pictures |
| `_ui/home/PhoneHome.tsx` | Still "Trešeta blok" in Bela's smaller label |
| `src/app/_lib/__tests__/wholeNumbers.test.ts`, `db/rosterFreeze.test.ts`, `db/blok.test.ts`, `blokRequests.test.ts`, `db/tournamentZvanja.test.ts` | Small edit: a long serija to 41, `MATCH_THRESHOLD`, the day before Treseta's `RATINGS_FROM` (1 Aug 2025), Treseta's suits; the request has no `smoking_tables` |

The Playwright that came with it:

- Bela's as they are: `e2e/tests/liga/imena-ekipa.spec.ts`, `e2e/tests/navigacija/nav-natjecanja-imena.spec.ts`,
  `e2e/helpers/cardName.ts`, and the new tests in `nav-pocetna*.spec.ts`; `nav-pocetna-turnir`'s Kraj turnira plays
  Treseta's 44 : 0 with our team the only one of the four in no league (Treseta's world has three such teams).
- `e2e/tests/blok/*` on Treseta's hands: the title test in `blok-mi-vi`, the win screen's long name beside 42
  (`blok-rezultat`), Izreka dana with a Treseta saying of 80 (`blok-izreka`), and Treseta's own Upis igre layout tests
  (`blok-mi-vi`: the side's box, no scroll on Bela's screens, under the status bar, the whole screen; `blok-ekipe`:
  long names in the sides' boxes, no Tko je zvao).
- Treseta's own specs: `c7-svoj-turnir.racunalo` takes Bela's Skica kola · Pušački stolovi test (English name);
  `c7-dan-turnira` and `c7-svoj-turnir` never had Bela's phone tests of the smoking tables and keep theirs;
  `c7-admin-stranice.racunalo` takes the skipped transition's test. `e2e/helpers/c3.ts` gets Bela's `makeTournament`
  and an `open_signups` option; `e2e/helpers/scorepad.ts` Bela's `removeKolo`.

### The redesign's Phase 5 (20 Dec 2026)

Bela's `a50ad6ac..c06f2cbe` (9–15 Dec: Ekipe večeri, a Kolo made of the teams that are here, Novo kolo opening with
Okupljanje, the tournament's Prijave as one table, the fee per team, the tournament format with playoff and repasaž)
came over commit by commit ([REDESIGN_SYNC_PLAN.md](REDESIGN_SYNC_PLAN.md) Phase 5), each adapted one with its
"Treseta:" paragraph. Skipped: Bela's `CHANGELOG.md`-only commits, its routine commits (`179096c7`, `301a5f6b`; `rutine/`
is Not copied), `afaa9bcc` (Bela's 1001 as one constant: Treseta has `MATCH_THRESHOLD` already) and `4f61e3bb` (Bela's
zvanja in 16 cards; Treseta checks its own zvanja by what the cards allow). The five migrations are Bela's SQL as it is,
under Bela's names (their timestamps come after Treseta's newest): `20261211120000_night_list`,
`20261211180000_tournament_prijave`, `20261211200000_draft_sitting_out_drop` (drops `CreateRoundDraft.sitting_out`,
which nothing reads since Bela's DECISIONS 151), `20261214120000_entry_fee_per_team` (doubles every fee: a Treseta team
pays for two players too) and `20261214130000_tournament_format` (every tournament SWISS). What stays Treseta's:

| File | Treseta's edit |
|---|---|
| `_ui/round/CreateRound.tsx`, `_ui/admin/CreateRoundPhone.tsx` | Bela's new Novo kolo (the arrival table, Sve ekipe, the night's list, Okupljanje) with Treseta's conference dot on each row (`TeamLabel`), "Samo unutar konferencija" (in Kola i prozor on the phone) and its argument to `createMultipleRoundsAPI`, and no league bans: no Zabrana chip, red row, disabled Potvrdi dolazak or `banned` reason |
| `_lib/ui/nightTeams.ts` | `Banned` takes a team's id, so a league team without `ban` fits (Treseta's league has none) |
| `_lib/service/league/arrival.ts`, `api/rounds/generate-multiple/route.ts`, `_lib/service/league/nightList.ts`, `_ui/admin/LeaguePhone.tsx`, `_ui/admin/AdminTonight.tsx`, `_ui/league/split/SplitParts.tsx`, `league/[leagueId]/manage/page.tsx` | Without Bela's ban checks (`assertMayPlay`) and Zabrana tags in the league; `nightSelection` gives no ban; Treseta's `nightRounds` sets and no `placeRounds` (Broj kola is the night's at both places) |
| `prisma/schema.prisma`, `_lib/service/league/nights.ts`, `_ui/admin/GatheringForm.tsx`, `league/[leagueId]/manage/DatesView.tsx` | Bela's Ekipe večeri fields without the second place's own Broj kola (`second_rounds_per_night`) |
| `_lib/ui/adminEntry.ts` | Custom's empty field counts as 0 (Bela's #132) within Treseta's 0–99 |
| `_lib/service/ongoingMatch/create.ts` | The request has no `score_threshold` (Bela's #140); the match takes its table's target (41, or a tournament's 51), as before |
| `_ui/tournaments/TournamentForm.tsx`, `_ui/sp/Controls.tsx` | Bela's format cards above Treseta's Igra se do and Kraj partije (four columns); `TabItem` has Treseta's `dot` and Bela's `disabled` |
| `_ui/tournaments/PlayerParts.tsx` | Treseta's rules chips beside Bela's format and repasaž rows |
| `_lib/repechageChances.ts`, `public/static/kalkulator-turnira-bc05b74508.html` | The bye wins by `BYE_MATCH_POINTS` (Bela: 301); the calculator's game is 45 minutes at first |
| `_ui/sp/Profile.tsx` | Treseta's import beside Bela's keyboard fix |

The tests that came with it:

- db and unit tests on Treseta's game and league: `matchThreshold` (a match to its table's 41), `arrivalAnyNight` (a
  team with a sign-up ban is confirmed), `nightList` (no ban in the selection), `tournamentFormat`, `arrivalReopen`,
  `sponsorEvents` (Treseta's request and 45 minutes), `tournamentStages` (the bye's 5), `tableOverview` (13 : 0 in
  Custom); Treseta's `byeWinner` marks its teams here before Objavi, and its tournament db tests start matches without a
  target.
- Bela's new specs as they are: `c1-dolazak-novo-kolo.racunalo`, `c1-ekipe-veceri*`, `c1-novo-kolo-okupljanje*`,
  `c3-prijave-tablica.racunalo`, `c3-format` (with Treseta's helpers), `blok-instalacija` (Treseta's heading; it turns the fixture's `navigator.standalone` off and closes Početna's sheet first),
  `c9-dodaj-tipkovnica`; Bela's `c3-format.racunalo` counts Treseta's 45 minutes. Treseta's versions: `c1-oznake-ekipa`
  (computer and phone: no league bans), `c1-semafor-dvostruki-dodir` (Nema zvanja, 7 : 4), `c1-rucno-prazno-polje`
  (Custom 13 : 0).
- Treseta's own specs follow the new screens: `c1-novo-kolo`, `c3-dolazak`, `c3-prijave` (one Prijave tab on the phone,
  with Bela's new phone test), `c7-dan-turnira` (Potvrdi dolazak, Otišli, Vrati ekipu), `c7-svoj-turnir` (Obriši
  prijavu, Kotizacija po ekipi), the K and L specs (the teams marked here before Novo kolo; the place in the card's
  Lokacija group since Phase 4), `c1-semafor-zadnja-igra` (Custom correction). `e2e/helpers/c3.ts` takes the format's
  fields; `e2e/seed/live.ts` starts matches without a target.

### Bela's work of 16–17 Dec 2026 (the sync of 20 Dec 2026)

Bela's `a1fde50e..edecf302` (Ukupni poredak on Dnevni poredak, Moja natjecanja, Knjiga žalbi, Završeno natjecanje and
Moje partije, Pitanja on Zajednica, Švicarac + playoff played to the end, a Kolo before the tournament's day only a
sketch) came with the nightly sync, each adapted commit with its "Treseta:" paragraph. The two migrations are Bela's SQL
as it is, under Bela's names (after Treseta's newest): `20261217120000_knjiga_zalbi` and `20261217180000_tournament_stages`.
What stays Treseta's:

| File | Treseta's edit |
|---|---|
| `_ui/league/LeagueStandingsBody.tsx` | `emptyText` ("Ova konferencija još nema ekipa."); the league's standings page passes the conference's table name and waits for the conferences, and Dnevni poredak's Ukupni poredak tab draws the conference dots (Conferences) |
| `_lib/__tests__/db/tournamentStages.test.ts` | Small edit, with Treseta's own tests: E (a tournament to 51 "na prolaz": the tables after Kolo 1, their byes and the playoff's take it) and B's no-show at the final (3 matches of 5, each `NO_SHOW_SCORE` by `winner_side`). The games are Treseta's custom hands to the table's target, by margins of a Golomb ruler moved up by 2 (no two differences or sums of two alike, each at most 99, one custom hand; Bela: 610 + 13l² + 3l over 1001), the corrections on `Result` with `custom`, and the request's 45 minutes, 41 and "s ovim dosta" |
| `_lib/__tests__/db/teamDelete.test.ts` | The played match is `MATCH_THRESHOLD : 30` (Bela: 1001 : 700) |
| `_lib/__tests__/db/standings.test.ts` | Ukupni poredak after night 1 has Treseta's differences, 32, 10 and 5 (Bela: 802, 602 and 100) |
| `e2e/tests/zalbe/knjiga-zalbi.spec.ts` | The example complaint reads 41 : 32 (Bela: 1001 : 820) |
| `e2e/seed/scenarios/tournamentStages.ts` | Small edit: Kup s repasažem and Kup u playoffu are at Klub Dubrava (Bela: Pitanik, `atPitanik`), so Pitanik keeps the world's one live tournament that Treseta's own `nav-zajednica` reads on Karta · Uživo, with Treseta's 41 and 45 minutes |
| `e2e/helpers/repasaz.ts` | Own version: Bela's helpers with the admin's `APIRequestContext` and their own `koloTables` (a Kolo's rows with the teams' names), since Treseta's c3 `koloTables` and `Admin` differ |
| `e2e/tests/turniri/c3-playoff.spec.ts`, `c3-repasaz.racunalo.spec.ts`, `c3-ekran-playoff.racunalo.spec.ts` | Small edit: `koloTables` from `helpers/repasaz.ts` |

Merged into the files of the tables above: the playoff's and Glavna/Repasaž's tables take the tournament's Igra se do and
Kraj partije, and a no-show at a playoff table writes as many `NO_SHOW_SCORE` matches as win it (Turniri); a playoff
table's wins are counted from `winner_side` (`recountFinishedMatch`, `e2e/seed/verify.ts`); Treseta's own `c3-kolo2`
and `c7-svoj-turnir` took Bela's Završeno natjecanje and Nagrade tests; `removeTournament` and `freeTeams`
(`e2e/helpers/c3.ts`) took Bela's Švicarac + playoff delete and `among`.

### Tko miješa, ahead of the sync (20 Dec 2026)

Bela's Tko miješa in Blok (`28393295`, `c881c365`, `8bdc2ac5`, `70869594`, `e23edcdc`; Bela's DECISIONS 180 and 200)
came over by hand on 20 Dec 2026, on the user's word, before Bela deployed it and ahead of the commits before it on
Bela's `development` (Bela's statistics and playoff work stay for the sync). The next sync skips these five: they are
here with `(cherry picked from commit …)`. The migration is Bela's SQL as it is, under Bela's name,
`20261219130000_blok_dealer` (after Treseta's newest). What stays Treseta's:

| File | Treseta's edit |
|---|---|
| `prisma/schema.prisma` | `BlokHand.dealer` on Treseta's hand (Trešeta blok) |
| `_lib/blok/device.ts` | `addHand` passes the deal on after Treseta's "s ovim dosta" check (`gameState`) |
| `_ui/blok/Settings.tsx` | `DealDirPicker`, `DealDirTrack` and `DirLabel` above Treseta's zvanja |
| `_lib/__tests__/blokDealer.test.ts`, `db/blokDealer.test.ts`, `blokRequests.test.ts`, `wholeNumbers.test.ts` | Small edit: Treseta's hands (11 and a zvanje 4, 15 points; for the team serija to 31, 11 with zvanja 3 and 4, 18 points) and targets 31 and 41 (Bela: 162 and 100 to 501 and 1001); in `db/blokDealer`'s "the next Mi · Vi partija" three such hands end the partija at 41 (Bela: four to 1001) |
| `e2e/tests/blok/blok-mijesa.spec.ts` | Small edit: to 31, a custom hand of 20 and then 11 with a zvanje 4 (Bela: two hands of 162 and 100 to 501); the team serija's hand is 11 with a zvanje 4 |

### Kraj partije in Blok (21 Dec 2026)

A serija of Trešeta blok picks its Kraj partije on Nova serija, as a tournament does: S ovim dosta (the default, as
every serija before) or Na prolaz (Game rules: the side with more points once one is at the target, one more hand at a
level score, Kaput in Ručno's place, no custom hand and no "s ovim dosta"). Nova serija's settings were made lower for it
and got an (i) across from their titles (the user 20.12., canvas "Nova partija (Kraj partije)"). Bela has neither; the
user will decide later whether Bela's Koja su zvanja becomes such an (i) too. Treseta only:

| File | Treseta's |
|---|---|
| `prisma/schema.prisma`, migration `20261221090000_blok_match_end` | `BlokSeries.match_end` (`MatchEnd`, default `S_OVIM_DOSTA`) |
| `_lib/blok/rules.ts`, `_lib/blok/entry.ts` | `gameState`, `gameWinner`, `dostaSides`, `blokHandError`, `entryToSave` and `askDosta` take the serija's `MatchEnd` (default "s ovim dosta"): `matchState`'s "na prolaz", `levelAtTarget`, `NO_CUSTOM_NA_PROLAZ`; `setKaput` (11 : 0 to the picked side, its zvanja kept) |
| `_lib/blok/device.ts`, `_interfaces/blok.ts`, `_lib/blok/view.ts` | A guest's Mi · Vi keeps `matchEnd` (a copy from before reads back as "s ovim dosta"); the requests take an optional `matchEnd`; `BlokSeriesView.matchEnd`; `settingsLabel` adds "· na prolaz", `newSeriesHref` `&kraj=prolaz` |
| `_lib/service/blok/core.ts`, `games.ts`, `series.ts`, `api/blok/mi-vi/route.ts`, `_fetchers/blok.ts`, `_ui/blok/data.ts` | `match_end` read with the serija, checked with every hand and Završi partiju, set by Kreni (Mi · Vi, a team serija) and by a guest's Mi · Vi brought to the account |
| `_ui/blok/Settings.tsx`, `blok/mi-vi/nova/page.tsx`, `blok/ekipe/page.tsx` | `SettingTitle` (12 px, with an (i) on the right), `ZvanjaSetting` (Koja su zvanja as the (i); Bela: `ZvanjaPicker` with the link under it), `MatchEndSetting` and `MatchEndSheet` under Zvanja (`?kraj=prolaz`), the settings 44 px (Bela: 52) and `VersusCard` with 48 px circles (Bela: 64); `DealDirTrack` takes a `size` |
| `_ui/blok/HandEntry.tsx`, `ongoing-match/ui/WizardParts.tsx`, `_ui/blok/Scorepad.tsx` | Kaput in Ručno's place in a serija na prolaz (`PointsKeypad`'s `onKaput`); the scorepad's "Izjednačeno · još jedna igra" and its label with "· na prolaz" |
| `e2e/seed/scenarios/blok.ts` | 29 blok players (Bela: 24), five for `blok-kraj-partije` |
| `_lib/__tests__/wholeNumbers.test.ts` | Small edit: its `BlokSeriesView` has `matchEnd: "S_OVIM_DOSTA"` (Bela's has none) |

Tested by `blokRules`, `blokEntry`, `blokDevice`, `blokView`, `blokRequests` (Kraj partije's tests are Treseta's
own; `wholeNumbers` only carries the field), `db/blok.test.ts` › a serija "na prolaz" keeps its Kraj partije …, and `e2e/tests/blok/blok-kraj-partije.spec.ts`
(Treseta only).

### A league night without its place, ahead of the sync (21 Dec 2026)

Bela's `170ee09a` (Bela's DECISIONS 223: a coming league night is in Natjecanja · Sljedeće and Početna's Sljedeća
natjecanja once it has its date and time; its place isn't needed) came over by hand on 21 Dec 2026, on the user's
word, so it could deploy that day (IV. Trešeta Liga has no place set, so none of its nights showed). It is here as
`c013e5d5` with `(cherry picked from commit 170ee09a)`, the same as Bela's but for `DECISIONS.md`, which isn't copied;
the next sync skips it. Nothing stays Treseta's.

### The team's name on Početna's blue card, ahead of the sync (21 Dec 2026)

Bela's `eb435ab7` (the team's name on Početna's blue card, league and tournament, opens the team's page; a tap on it
no longer opens the tournament) came over by hand on 21 Dec 2026, on the user's word, so it could deploy that day
with Bela. It is here as `766d0bec` with `(cherry picked from commit eb435ab7)`, the same as Bela's but for
`CHANGELOG.md`, which isn't copied. It also brought `src/app/_ui/teams/TeamNameLink.tsx` as it is in Bela (from Bela's
`3fe9563b`, not synced yet), since the card uses it; when the sync reaches `3fe9563b` the file is already the same.
The next sync skips `eb435ab7`. Nothing stays Treseta's.

### An empty Sljedeća natjecanja, ahead of the sync (21 Dec 2026)

Bela's `3bc3fab0` (Bela's DECISIONS 225: with nothing to list, Početna's Sljedeća natjecanja keeps its title and Sva
over a card with the trophy, "Nema nadolazećih natjecanja" · "Ni jednog na koje nisi prijavljen.") came over by hand
on 21 Dec 2026, on the user's word. It is here as `6b6cdab0` with `(cherry picked from commit 3bc3fab0)`, the same as
Bela's but for `DECISIONS.md`, which isn't copied, and `e2e/FLOWS.md`, whose new line is in Treseta's wording (a
`tests/` path); the next sync skips it. Nothing stays Treseta's.
### Turniri

Treseta has Bela's one-day tournaments since 10 Nov 2026, which reverses the decision of 26 Oct 2026. The whole of
them came over — the Kolos and their pairing, the sign-ups and the waiting list, Potvrda dolaska, Nedolazak za stol,
the day's clock, the standings, the sign-up bans, the organizer role and Vrijeme partije — so `turniri/**`,
`api/tournaments/**`, `api/admin/tournaments/**`, `_ui/tournaments/**`, `_lib/tournaments.ts`, `_lib/tournamentDay.ts`,
`_lib/service/tournament/**`, `_lib/bans.ts`, `_lib/auth/**` and the rest are shared files now: a Bela change to them
comes over as usual, and the sync no longer stops at a tournament commit. Nothing runs on a timer in either app
(Bela's DECISIONS #69 and #70): whatever the day owes happens when someone reads the tournament (`syncTournament`),
and `/api/cron/tick`, the backup for the minutes nobody has the app open, is switched off in both — without
`CRON_SECRET` every request gets 401, and no scheduler calls it.

What stays Treseta's in them is the game, not the tournament:

| What | Treseta | Bela |
|---|---|---|
| A match | to 41 with "s ovim dosta" (`MATCH_THRESHOLD`), a tournament to 41 or 51 (Igra se do: `Tournament.score_threshold` and `Round.score_threshold`, which `createOngoingMatch` puts on the match, whatever the phone sends), and the form's grey note on how long a match takes (`gameLengthNote`); and Kraj partije, "s ovim dosta" or "na prolaz" (`match_end`, see Game rules); Pravila igre reads `41 · zvanja · s ovim dosta`, `51 · …`, `· bez zvanja` or `· na prolaz` | to 1001, with or without zvanja |
| Zvanja | 3 and 4, a click a zvanje, per team per hand (`Result`/`OngoingResult` counts); Bela's switch, form field and labels, where "bez zvanja" means none at all | 20 to 200 in announcement tables; "bez zvanja" still lets bela (20) through |
| Nedolazak za stol | the answering team wins every match as a Slobodna runda is won: `NO_SHOW_SCORE = [BYE_MATCH_POINTS, 0]` (5 : 0) at threshold 41, written with `Match.winner_side` | 1001 : 700 |
| Vrijeme partije | 45 minutes by default (`GAME_MINUTES_DEFAULT`), and five minutes more for every raise of the target, or "na prolaz" every level score at it (`TARGET_RAISE_MINUTES`, `MatchState.extensions`, `syncDeadline` in `_lib/service/match/timeLimit.ts`), which Bela has no rule for | 35 minutes, no raises |
| `TeamScore` | league only: no `tournament_id` and no either-or CHECK, since a tournament's standings are counted from its tables | the column and the CHECK |
| A team's chip in a tournament | Treseta's `TeamLabel` with no conference (a tournament has none) | `TeamChipBadge` |
| `_ui/sp/brand.ts` | `BRAND` from `_lib/brand.ts` (see Branding) | "Belatronika" |

Those rules live in these files, each Bela's with a small Treseta edit, so a Bela change to one is merged around the
edit:

| File | Treseta's edit |
|---|---|
| `_lib/tournamentDay.ts`, `_lib/service/tournament/attendance.ts`, `_bootstrap/TournamentAttention.tsx`, `_ui/tournaments/DayParts.tsx`, `_lib/tableLock.ts` | Nedolazak za stol: `NO_SHOW_SCORE = [BYE_MATCH_POINTS, 0]`, every match of the table written at `MATCH_THRESHOLD` with `winner_side`, and the texts reading the score (Bela: `1001 : 700`; `unlockEffects` too) |
| `_lib/service/admin/unlock.ts` | Otključaj partiju on Treseta's hands: a resumed match takes its `Result` rows (points, zvanja, custom, `dosta_side`) as `OngoingResult` rows, a Nedolazak's written matches are the ones without hands, and the table's wins are counted from `winner_side` (Bela: `belaResults` and `finishedMatchWinner`). A resumed match whose hands raised the target gets the tournament's minutes from the unlock all the same: `resumeMatch` moves `started_at` back five minutes per raise, so `syncDeadline` keeps that deadline at the next hand and only a raise after the unlock adds five (Bela has no raises) |
| `_lib/gameTime.ts`, `_lib/service/match/timeLimit.ts` | Vrijeme partije: `GAME_MINUTES_DEFAULT = 45` and `TARGET_RAISE_MINUTES = 5` for every raise of the target or "na prolaz" level score (`MatchState.extensions`, `matchDeadline`, `syncDeadline`), which Bela has no rule for; `gameMinutesOf` reads its tournament's minutes, then its league's (since Bela's DECISIONS 102 a table's own `game_minutes` isn't read). `db/timeLimit.test.ts` is Treseta's own: the deadline with each raise, a tournament's table on its tournament's minutes and not a table's own |
| `_interfaces/tournament.ts`, `_ui/tournaments/TournamentForm.tsx`, `_ui/tournaments/TournamentParts.tsx`, `_ui/tournaments/PlayerParts.tsx`, `_lib/tournaments.ts` | Zvanja as Bela's (`declarations`, the Zvanja choice, the "bez zvanja" chip and labels), but `rulesLabel(declarations)` reads `41 · zvanja · s ovim dosta` (Bela: `1001 · zvanja`), and `declarations` in the request defaults to true. The form's Vrijeme partije starts at `GAME_MINUTES_DEFAULT` (Bela: 35) |
| `_lib/service/tournament/kola.ts`, `_lib/service/tournament/tournaments.ts`, `_lib/service/tournament/views.ts`, `_lib/service/tournament/attendance.ts`, `_lib/service/admin/tables.ts`, `_lib/service/ongoingMatch/create.ts`, `_lib/service/round/finish.ts` (`lockRound`), `_lib/service/round/insertPairRounds.ts` (`createByeMatches`), `ongoing-match/ui/MatchEnd.tsx` (`TargetFlag`'s `base`), and the five files above | Igra se do and Kraj partije, Treseta's own: `score_threshold` (41 or 51) on the tournament, copied to a Kolo's tables like `declarations`, put on a match by `createOngoingMatch` from the table, and on a bye's and a no-show's matches; `match_end` the same way (tournament → Kolo's tables, `tables.ts` for a new table, drafts on a change), but read from the table; the form's Igra se do and Kraj partije choices and their grey notes (`gameLengthNote`, `matchEndNote`), "· do 51" and "· na prolaz" in the lists, `rulesLabel(declarations, threshold, matchEnd)` |
| `_ui/tournaments/SignUpSheet.tsx` | The invitation names `BRAND` (Bela: "Belatronika"); its link is Registracija's, coming back to the tournament, as Bela's |
| `_ui/tournaments/admin/KolaDesktop.tsx` | Novo kolo's team rows carry `conferenceId: null`: a tournament has no conferences |
| `_lib/service/tournament/attendance.ts` (`restoreTable`), `_lib/service/tournament/kola.ts` (`dropTables` exported), `api/admin/tournaments/[id]/tables/[tableId]/restore/`, `_fetchers/tournament.ts` (`restoreTableAPI`), `_ui/tournaments/admin/DayAdmin.tsx` (`TableStates`' Vrati stol and its `onChanged`, passed by `KolaDesktop.tsx` and `ManageTournamentPhone.tsx`), `_lib/__tests__/db/attendance.test.ts` | **Vrati stol**, Treseta's own since 13 Nov 2026 (a production fix, not in Bela yet): the admin or the tournament's organizer brings a skipped or no-show table back in play (open, attendance `PRESENT` by the admin, the no-show's matches gone), its excluded teams back and their Kolo 1 ban lifted, and an unpublished draft dropped. Worth building in Bela too; once Bela has it, take Bela's |
| `_lib/tournaments.ts` (`koloTimes`), `_lib/gameTime.ts` (`elapsedLabel`, `durationLabel`), `_lib/service/tournament/load.ts` (`closed_at`), `_lib/service/tournament/views.ts` (`KoloView.started_at`, `ended_at`), `_interfaces/tournament.ts` (`KoloView`), `_ui/tournaments/admin/KoloTimer.tsx`, `_ui/tournaments/admin/KolaDesktop.tsx`, `_ui/tournaments/admin/ManageTournamentPhone.tsx`, `_lib/__tests__/tournaments.test.ts`, `_lib/__tests__/gameTime.test.ts` | **Vrijeme kola**, Treseta's own since 13 Nov 2026 (not in Bela yet): the admin's timer of a Kolo, from its publishing to its last table's close (the latest match end or no-show/skip). On the computer the side card Kolo N traje has the big timer (od 20:14) and Kolo je trajalo 52 min (20:14 – 21:06) once it is played, and the Kolo over the whole screen a timer chip; on the phone the navy card has it beside the tables' bar, the Kolo's screen a chip, the list of Kolos the time after the tables. Worth building in Bela too; once Bela has it, take Bela's |
| `_lib/service/admin/hands.ts` (`recountFinishedMatch`, `reopenCheck`, `reopenMatch`, `roundWins`, `noWinnerAddHandsWarning`; `addHand`/`updateHand`/`deleteHand` return `HandEditOutcome`), `_lib/__tests__/db/finishedMatchEdit.test.ts`; `_lib/ui/adminEntry.ts` (`dostaAskHand`, `handPlace`), `_ui/admin/TablePhone.tsx` and `league/[leagueId]/daily-standings/table/[roundId]/page.tsx` (`askDosta`), `_lib/__tests__/adminEntry.test.ts` | **A corrected match goes back in play**, Treseta's own since 14 Nov 2026 (Bela has neither): a finished match closed by Završi meč that an admin's change leaves without a winner is played again at its table, with the time it had left, when it is a table of tonight and nothing came after it (no later match with a hand, no next Kolo, not even a draft); a closed table opens again and the standings and ratings drop it until it closes. Otherwise it stays without a winner and the admin adds its hands. A match closed by Vrijeme partije goes to the team with more points after a change, as Bela's `finishedMatchWinner` does. Bela's Otključaj partiju is a different, manual route. After a correction that puts the match back in play, both scorepads still ask "s ovim dosta" about a corrected custom hand: they find it by its place in the match (`dostaAskHand`), since the reopened match's hands have new ids (Treseta #1, 16 Nov 2026). When Bela's hands.ts comes over, keep this |
| `_lib/service/tournament/attendance.ts` (`setTableOutcome`, `applySkip`'s `by`), `api/admin/tournaments/[id]/tables/[tableId]/outcome/`, `_fetchers/tournament.ts` (`setTableOutcomeAPI`), `_ui/tournaments/admin/DayAdmin.tsx` (Uredi ishod, `OutcomePicker`), `_lib/tableState.ts` and `_lib/service/tournament/load.ts`/`views.ts` (`attendance_by_admin`: "Dodijeljena pobjeda", "Odluka admina"), `_lib/__tests__/db/tableOutcome.test.ts` | **Uredi ishod**, Treseta's own since 13 Nov 2026 (with Vrati stol, not in Bela yet): the admin or the organizer gives a skipped or no-show table a team's win (5:0 per match as a no-show, the other team out) or makes it skipped; exclusions and Kolo 1 bans follow (a ban that was lifted comes back rather than a second one), an unpublished draft is made again. Vrati stol and Uredi ishod both send back to the waiting list the teams that came in for the excluded ones and have no published table yet, when the tournament is over its limit (`returnOverflow`, `_lib/__tests__/db/restoreOverflow.test.ts`). Worth building in Bela too; once Bela has it, take Bela's |
| `_lib/tournamentDay.ts` (`NO_SHOW_*_MS`), `_lib/service/tournament/attendance.ts` (`answerAttendance`), `_bootstrap/TournamentAttention.tsx` (`Question`), `_lib/__tests__/tournamentDay.test.ts`, `_lib/__tests__/db/attendance.test.ts` | **Nedolazak za stol: 4, 6, 10 minutes**, Treseta's own since 14 Nov 2026 (Bela: 3, 5, 8): the question comes at 4 and Da, tu su works at once (Bela: both buttons from 5), Ne, nisu došli from 6, and a table with no game and no answer is skipped at 10 minutes. Keep these when Bela's tournamentDay.ts comes over |

Bela's migrations `20261026120000_tournaments`, `20261030120000_turniri_v1`, `20261031120000_tournament_auto_publish`,
`20261107120000_organizer_role`, `20261107180000_open_signups`, `20261107190000_open_signups_check` and
`20261107200000_round_game_minutes` are Treseta's `20261110120000_tournaments`, `20261110120100_game_time` and
`20261110120200_bans_and_organizer`: the same shape by different SQL, since Treseta never had Bela's old unused
`Tournament` tables and creates them instead of altering them.

Still out, for now:

- **Sign-up bans on league nights** (Bela's `de2001c`, DECISIONS #73), as decided on 31 Oct 2026: the bans are the
  tournaments' only. Tu smo, Novo kolo, Novi stol, Uredi stolove, Dodaj ekipu, Nova liga, publishing a Skica and a new
  team don't check them (see [Tu smo without the bans](#tu-smo-without-the-bans)).

### Tu smo without the bans

Bela's league Tu smo (`de2001c`, DECISIONS #73) came on 1 Nov 2026 without its ban checks (decided 31 Oct 2026): Tu smo,
Novo kolo, Novi stol, Uredi stolove, Dodaj ekipu, Nova liga, publishing a Skica and a new team don't check bans, the
league's teams carry no `ban`, and Novo kolo has no Zabrana chip or reason (`OutReason` is `absent`, `inactive`, `off`).
Bela's head-to-head (`92df912`) reads a tournament's `rankTeams`, which `_lib/leagueOrder.ts` imports from `_lib/tournaments.ts` since the tournaments came over.

| Files | Left out, or Treseta's |
|---|---|
| `_interfaces/leagueArrival.ts`, `_lib/service/league/arrival.ts`, `_lib/service/league/schedule.ts`, `_ui/home/LeagueArrival.tsx`, `_lib/__tests__/leagueArrival.test.ts` | `MyLeagueArrival` has no `ban`, so `myTonight` takes no viewer and Početna's card has no Zabrana; no `assertMayPlay` in Tu smo or the admin's switches; the test has no `playBan*` case. `LeagueArrival.tsx` formats its times with `leagueClock` (`_lib/dates.ts`) where Bela imports the tournaments' `clockOf` from `_ui/tournaments/DayParts.tsx` |
| `_ui/round/CreateRound.tsx`, `_ui/admin/CreateRoundPhone.tsx`, `_ui/admin/LeaguePhone.tsx`, `_hooks/useLeagueTeams.ts`, `_interfaces/league.ts`, `league/[leagueId]/daily-standings/ui/RoundEditing.tsx` | A banned team's switch, chip, reason and count (`banned`, `playBanChip`, `playBanText`), Uredi stolove's ban note, Novo kolo card's `!t.ban`, and `LeagueTeam`'s / `LeagueTeamDetails`' `ban`. Novo kolo's switch rows keep the conference dot (`TeamLabel`) beside Bela's `TeamChipBadge` |
| `_lib/service/league/leagues.ts`, `_lib/service/round/publication.ts`, `_lib/service/team/create.ts`, `_lib/service/admin/tables.ts`, `api/rounds/generate-multiple/route.ts` | `assertMayPlay`, `assertPlayersMayPlay` and `teamPlayBans` (Nova liga, Dodaj ekipu, the league's teams, publishing a Skica, a new team in a league, Novi stol and Uredi stolove, Novo kolo) |
| `_lib/__tests__/adminGuards.test.ts` | Bela's other new player routes are the tournaments'; `leagues/[id]/arrival` and `leagues/[id]/arrivals` came |
| `_ui/home/LeaveParts.tsx` (Treseta only), `_ui/home/LeagueArrival.tsx`, `_ui/home/PhoneHome.tsx` | The league's part of Bela's `_ui/tournaments/DayParts.tsx`: `leaveButton` (Odlazimo, Ipak otkazujemo) and `LeaveRow` (Odlazimo under Započni igru, with `699984e`'s navy look). `LeagueArrival.tsx` and `PhoneHome.tsx` import them from here; Početna's `here` has no `!ban`. A Bela change to these two in `DayParts.tsx` is carried here |
| `_lib/service/league/arrival.ts`, `_interfaces/leagueArrival.ts`, `_lib/__tests__/leagueArrival.test.ts` | `last_round` (no Tu smo after the night's last round) and Broj kola's `nightRounds` (a night whose rounds are all finished is over) came without `ban` |
| `_lib/service/admin/tables.ts` | `lockLeague` is the advisory lock itself (Bela: through `lockCompetition`), and `deleteNightTables` settles by the league's id |

### Lokacije

Places are one shared list, Lokacije (`Location`: a name, an address and a Google Maps link), which leagues, nights
and tournaments point at (`location_id`), and a league night can be played at two places at once
(`LeagueNight.second_location_id`). The admin splits the teams between them on Podjela (`LeagueNightTeam`, place 1 or
2 per team), and each place has its own Tu smo, Novo kolo, Skica and Objavi, tables (`Round.location_slot`) and view of
Dnevni poredak, while the night's Kolo numbers, the night's table and the season stay one league's. A one-place night
writes no slot and works as before. The plan and decisions are in [LOCATIONS_PLAN.md](LOCATIONS_PLAN.md).

Bela doesn't need it (Bela's DECISIONS #95, 14 Nov 2026): Bela's league keeps one place per night, as three text fields
on the league, the night and the tournament (`location_name`, `location_address`, `location_url`), which Treseta has
dropped (`20261115120000_locations_drop_text`). So it stays Treseta's for good, and unlike Vrati stol or Uredi ishod
it isn't marked "worth building in Bela too".

A Bela change to places or to a night's rounds comes over like this:

- **A place field comes over as `location_id`.** Where Bela reads `location_name`, `location_address` or
  `location_url` of a league, a night or a tournament, Treseta reads its `Location` (`LOCATION_SELECT` and
  `locationOf` in `_lib/nights.ts`; `NightLocation` and `TournamentPlace` carry its `id`). Where Bela writes them,
  Treseta writes `location_id`, and Bela's text fields for a place (`PlaceFields`) are Treseta's `LocationPicker`. A
  new Bela field of a place (a note, a phone) is a question for Lokacije, whether it belongs to the `Location` or to
  the night: the sync stops at it.
- **Migrations:** a Bela migration on the three columns is carried over by what it means, as above, not as SQL. One
  that makes `get_league_standings_by_date` again keeps Treseta's third parameter `p_slot` and its `location_slot`
  filters (`20261114140000_locations_daily_standings`).
- **Broj kola is the whole night's** (your call, 17 Nov 2026). A night's `rounds_per_night` (Bela's DECISIONS #94) is
  one number for both places: each place plays that many Kola on the night's shared numbers. Novo kolo at a place
  counts and numbers that place's own published Kola and offers the ones still missing there (`publishedTonight` and
  `tonightRoundsDefault` take the slot); Tu smo's last round and Početna's Kraj večeri (`lastKoloOut` in `_lib/service/league/schedule.ts`) are per
  place, against the night's number; and the night is over for
  Potvrda dolaska only when every place has finished that many (`nightRounds` in `_lib/service/league/arrival.ts`; a
  place that plays fewer ends the night at 06:00). The night form (`GatheringForm.tsx`) has Broj kola beside Lokacija
  and Druga lokacija, and no Vrati na zadano (Treseta's form dropped it): a Broj kola equal to the league's is the
  league's again.
- **Bela's own Broj kola for the second place** (`LeagueNight.second_rounds_per_night`, migration
  `20261114130000_night_second_rounds`, `placeRounds` and `ownSecondRounds` in `_lib/nights.ts`, `_lib/service/round/nightKolo.ts`)
  came with Bela's copy of Lokacije (`c80fbb5`) and isn't copied: Treseta's Broj kola stays the whole night's. Where
  Bela reads it, Treseta reads the night's: `tonightOver` (`_lib/leagueArrival.ts`) and `nightMedalsUp`
  (`_lib/ui/standings.ts`) take the night's `planned_rounds` for each place, `nightsPlayedOut` and Treseta's
  `nightRounds` (`_lib/service/league/arrival.ts`) count each place with `placeKolos`, and their tests in
  `leagueArrival.test.ts` are Treseta's (each place plays the night's Broj kola, Sve once both have).
- **The shared files below** are merged around the place code, as for a small edit. Every query of a night's tables
  stays per place: a (date, round_number) group keys on `location_slot`, and a route that reads or writes a night's
  rounds takes `?slot=`. When a Bela change can't be merged that way (Bela reworks Novo kolo, Skica, publishing or a
  night's tables, and it isn't clear where the place goes), the sync stops at that commit, as for Conferences.

New files (Treseta only):

| Treseta | What it holds |
|---|---|
| `_interfaces/location.ts`, `_lib/locations.ts`, `_lib/service/location/locations.ts`, `api/locations/route.ts`, `api/locations/[id]/route.ts`, `_fetchers/locations.ts`, `_hooks/useLocations.ts` | Lokacije: a place's fields and checks (`locationIdField`, `slotField`), the list with each place's use, add, change and delete (a place in use isn't deleted: `locationRefused`), and the slots (`Slot`, `slotParam`, `slotQuery`). Podjela's pure parts (`splitByConference`, `swapSlots`, `copyText`) |
| `lokacije/page.tsx`, `_ui/locations/LocationsDesktop.tsx`, `_ui/locations/LocationsPhone.tsx`, `_ui/locations/LocationForm.tsx`, `_ui/locations/LocationFields.tsx`, `_ui/locations/LocationPicker.tsx` | The Lokacije screen (admin), and the place picker of Nova liga, Podaci, Datumi (with Druga lokacija) and the tournament form, which can add a place |
| `_interfaces/split.ts`, `_lib/service/league/split.ts`, `api/leagues/[id]/nights/[date]/split/route.ts`, `_fetchers/league/split.ts`, `_hooks/useNightSplit.ts`, `_ui/league/split/SplitDesktop.tsx`, `_ui/league/split/SplitPhone.tsx`, `_ui/league/split/SplitParts.tsx` | Podjela: the next night's split, moving a team (drag, or the menu "… idu na"), Podijeli po konferencijama, Zamijeni lokacije, Kopiraj raspored, and the warning for a team left in a Skica of its old place |
| `_hooks/useNightPlaces.ts`, `_ui/league/PlacePicker.tsx` | Tonight's places in Novo kolo and Skica: the header's Lokacija menu on the computer, the segment on the phone |
| `_hooks/useLocationFilter.ts`, `_ui/league/LocationFilter.tsx` | Dnevni poredak's Sve / place choice, kept per league for the session |
| `_lib/homeCard.ts`, `_ui/home/TonightCards.tsx` | Početna's card on a league night, which one shows (a table, Kraj večeri, a bye or the next table, the night, nothing), and the cards for waiting, Sljedeći stol, Pauza, a quiet night and Nema zakazane večeri |
| `_lib/__tests__/locations.test.ts`, `_lib/__tests__/db/split.test.ts`, `_lib/__tests__/db/arrivalPlaces.test.ts`, `_lib/__tests__/db/placeRounds.test.ts`, `_lib/__tests__/db/dailyPlaces.test.ts`, `_lib/__tests__/db/homeTonight.test.ts`, `_lib/__tests__/db/nightRoundsPlaces.test.ts` | Their tests: Podjela's helpers, the shared Kolo numbers, "Kolo 1/3", Početna's card; against Postgres the split, Tu smo per place, two places' Novo kolo, Skica and Objavi, Dnevni poredak per place, Početna's evening, and Broj kola at two places (each place's last Kolo, the night over when both have played theirs) |
| `prisma/migrations/20261114120000_locations`, `prisma/migrations/20261114140000_locations_daily_standings`, `prisma/migrations/20261115120000_locations_drop_text` (root) | The `Location` table, the new columns and keys, and the places written so far made into Lokacije (the same name is one place); Dnevni poredak per place; the text columns dropped |

Shared files with Treseta's place code, by area:

| Area | Files | Treseta's edit |
|---|---|---|
| A place on leagues, nights and tournaments | `_lib/nights.ts`, `_interfaces/league.ts`, `_interfaces/tournament.ts`, `_lib/service/league/leagues.ts`, `_lib/service/league/nights.ts`, `_lib/service/tournament/tournaments.ts`, `_lib/service/tournament/load.ts`, `_lib/service/tournament/views.ts`, `_hooks/useLeagues.ts`, `_lib/__tests__/nightTimes.test.ts`, `_lib/__tests__/tournaments.test.ts`, `_lib/__tests__/db/tournamentZvanja.test.ts` | `NightLocation` from the `Location` (`LOCATION_SELECT`, `locationOf`, `secondLocationOf`); the league, a night and a tournament take `location_id` where Bela takes the three texts, and a night `second_location_id` (`secondPlaceError`: it needs a first place and isn't the same one; removing it clears the night's Podjela); `exceptionLabel` "Dvije lokacije", `gatheringLabel` with the second place |
| The place forms | `_ui/admin/GatheringForm.tsx`, `_ui/gathering/Gathering.tsx`, `league/new/page.tsx`, `_ui/admin/NewLeaguePhone.tsx`, `league/[leagueId]/manage/LeagueDetailsView.tsx`, `league/[leagueId]/manage/DatesView.tsx`, `_ui/admin/LeaguePhone.tsx` (Datumi), `_ui/tournaments/TournamentForm.tsx` | `LocationPicker` where Bela has `PlaceFields` (and no `EMPTY_PLACE`, `PlaceDraft`, `placePayload`); a night's Druga lokacija (Dodaj drugu lokaciju, the picker with ×) and the note that Podjela places the teams; the night form has no Vrati na zadano; `GatheringLine` shows the second place and the team's own ("(vi)") |
| Početna and Raspored | `_lib/service/league/schedule.ts`, `_interfaces/burza.ts`, `_ui/home/HomeCards.tsx`, `_ui/home/PhoneHome.tsx`, `_ui/home/StartCard.tsx`, `_ui/tournaments/PlayerParts.tsx`, `api/rounds/open/route.ts`, `_fetchers/round/getOpenByPlayerId.ts`, `_hooks/useOpenTable.ts`, `_lib/roundStatus.ts` (`nightKolo`), `raspored/page.tsx` | `MyLeague.secondPlaces`, `slots` and `tonight`; Sljedeća večer's Vaša lokacija, or "X ili Y · Još niste raspoređeni."; Kraj večeri ("Odigrana su sva N kola večeras"); "Kolo 1/3" on the player's table; Početna's card chosen by `homeCard`; Raspored's two places with Vi on the team's; `NoTournamentCard` is a `QuietCard` |
| Tu smo | `_lib/leagueArrival.ts`, `_interfaces/leagueArrival.ts`, `_lib/service/league/arrival.ts`, `api/leagues/[id]/arrivals/route.ts`, `_fetchers/league/arrival.ts`, `_ui/home/LeagueArrival.tsx`, `_lib/__tests__/leagueArrival.test.ts` | On a two-place night a team Podjela hasn't placed gets Javi se adminu with Tu smo locked, and the server refuses its Tu smo with a 400 (`NO_PLACE_ERROR`, `asksAdmin`, `no_place`); the admin's arrivals and the night's last Kolo are per place (`slot`) |
| Novo kolo, Skica and Objavi | `_lib/service/round/publication.ts`, `_lib/roundStatus.ts` (`placeLastPublished`), `_lib/service/round/insertPairRounds.ts`, `_lib/service/round/createRoundDraft.ts`, `_lib/service/round/smoking.ts`, `_lib/matching/smokingTables.ts`, `_interfaces/round.ts`, `api/rounds/generate-multiple/route.ts`, `api/leagues/[id]/nights/[date]/draft/route.ts`, `api/leagues/[id]/nights/[date]/approve/route.ts`, `api/leagues/[id]/nights/[date]/publish/route.ts`, `api/leagues/[id]/create-round-draft/route.ts`, `api/leagues/[id]/smoking/route.ts`, `_fetchers/round/publication.ts`, `_fetchers/round/createRoundDraft.ts`, `_fetchers/round/createMultipleRounds.ts`, `_fetchers/league/smoking.ts`, `_hooks/useNightDraft.ts`, `_ui/round/CreateRound.tsx`, `_ui/round/SmokingTables.tsx`, `_ui/admin/CreateRoundPhone.tsx`, `_ui/admin/DraftPhone.tsx`, `league/[leagueId]/manage/DraftView.tsx`, `_lib/__tests__/smokingTables.test.ts` | Everything per place (`location_slot`, `?slot=`): the teams are the place's (`checkPlace` refuses others and a two-place night without a place), each place publishes its own Kola on the night's shared numbers (Kartaš 7, 8, 9 and Lanterna 7, 8), Novo kolo's saved setup is per place (`CreateRoundDraft.slot`), the smoking tables are remembered only on a one-place night; the place in the eyebrow, the button ("Kreiraj kolo · X · N ekipa") and Skica's notes |
| A night's tables and Kola | `_lib/service/admin/tables.ts`, `_lib/service/admin/hands.ts` (`reopenCheck`), `api/admin/leagues/[leagueId]/tables/route.ts`, `api/admin/leagues/[leagueId]/rounds/route.ts`, `_fetchers/admin/daily.ts`, `league/[leagueId]/daily-standings/ui/RoundEditing.tsx`, `league/[leagueId]/manage/RoundsView.tsx`, `_lib/ui/adminTonight.ts`, `_lib/__tests__/adminTonight.test.ts` | A table keeps its place; Novi stol adds at the round's place; the Kola list merges a published Kolo across places and keeps a Skica row per place (`kolaRows`, the place under the name, "Briše se na obje lokacije"); deleting a Kolo at one place or both; a corrected match's "next Kolo" is its place's |
| Dnevni poredak | `_lib/service/league/getStandingsByDate.ts`, `api/leagues/[id]/daily-standings/route.ts`, `_fetchers/league/getStandingsByDate.ts`, `_hooks/useStandings.ts`, `league/[leagueId]/daily-standings/page.tsx` | Sve / place (`?slot=`): a place ranks its own teams from 1; the night's tables and Kola by place; no conference filter on a two-place night; the admin's pencil only in a place's view |
| Upravljanje ligom and Večer | `league/[leagueId]/manage/page.tsx`, `_ui/admin/ManagePhone.tsx`, `_ui/admin/LeaguePhone.tsx`, `_ui/admin/AdminTonight.tsx` | The Podjela tab (grey on a one-place night, with the count of teams without a place); the place in Novo kolo's and Skica's headers; Kola before Ekipe on the computer and the phone (Bela: Ekipe first); the phone's Večer with a box per place (`PlacesCard`) |
| The app around it | `_lib/auth/permissions.ts`, `_lib/__tests__/permissions.test.ts`, `_ui/sp/DesktopShell.tsx`, `_styles/tokens.ts`, `_ui/sponsors/AdminSponsorParts.tsx` | `location.create` (admin and organizer) and `location.manage` (admin); Lokacije in the menu; `color.gold` and `tint.creamOnNavy[10]`; `SponsorEmpty` takes an `icon` (Lokacije's empty list) |

The database part (`Location`, the `location_id` columns, `LeagueNightTeam`, `Round.location_slot`,
`CreateRoundDraft.slot`) is under Database.

### Adding a difference

1. Make the change on `master`, as small as it can be: a constant in `_lib/game/scoring.ts` or a field in
   `_lib/brand.ts` beats an edited shared file.
2. Add it to the table of its kind: the Treseta path, the Bela counterpart and what stays different. A file that
   differs from Bela without a row here is reported as drift every night.
3. To keep a Bela feature out of Treseta, add its paths to Not copied before Bela commits it, and say what happens to
   its migration and to the shared files it touches (a menu entry, a link on Home).

## Sync log

The nightly sync adds a row when it brings something over or stops.

| Date | Bela commits | Result |
|---|---|---|
| 11 Oct 2026 | up to `4bf68ad` | The transition ([docs/arhiva/TRANSITION_PLAN.md](docs/arhiva/TRANSITION_PLAN.md)) |
| 13 Oct 2026 | none | Stopped before the first commit: the run started in its own worktree and couldn't write to `.claude/worktrees/bela-sync` |
| 14 Oct 2026 | `4bf68ad..e39abc1` (45) | 41 came over, 3 skipped (decision logs, Burza test data), the Frankfurt merge already here; 7 migrations, untested |
| 16 Oct 2026 | `b9afd0e..07a790f` (14) | Bela's history was rewritten (`e39abc1` is now `b9afd0e`, same tree). All 14 came over: the admin's phone screens, with Treseta's hands on TablePhone and the conference switch and dots on the phone; 2 migrations (`create_round_draft`, `night_location`) |
| 17 Oct 2026 | `07a790f..91f1537` (1) | Sponsors came over (Sponzori under Admin, a league's Sponzori tab, logos on Početna and a live round), the conference code kept around Upravljanje ligom's new tab; 1 migration (`sponsors`) |
| 19 Oct 2026 | `91f1537..b6cd20c` (15) | 13 came over, 2 skipped (Bela's bell icons): sponsor logo backgrounds, shapes and cropping, profile photos for players and teams (avatars in the standings, Rejting and a round's tables, next to the conference dots), the install sheet per browser (Treseta's branding), more rounds a night with Skica A, B, C, Uredi stolove and Slobodna runda (5:0 byes), standings places as numbers; Bela's bell not copied; 4 migrations (`sponsor_background`, `sponsor_background_two`, `profile_photos`, `draft_order`) |
| 20 Oct 2026 | `b6cd20c..da577ba` (1) | Came over as Bela has it: a tap on a player's or a team's photo opens it over the whole screen (PhotoViewer); no migration |
| 20 Oct 2026 | `da577ba..5fc3bf5` (1) | Came over as Bela has it: the admin's photo controls on the computer move onto the header avatar's badge and panel (PhotoAdmin); no migration |
| 21 Oct 2026 | `5fc3bf5..4b0be31` (1) | Came over as Bela has it (the scorepad page's scoring import kept): Tko igra ovu rundu? every time an admin opens a table's scorepad, a finished round's lineup correctable with a ratings replay; no migration |
| 25 Oct 2026 | `4b0be31..d0777b1` (13) | 12 came over, 1 skipped (Bela's root `CLAUDE.md`), `DECISIONS.md` left out: Zadnje večeri open that night's Dnevni poredak with the team highlighted (with the conference filter), the phone's standings rows as B1 (the conference dot kept in the name), pairing by average age (also inside every conference), `npm run ages:report`, scorepad hands as cards; no migration. Checks incomplete: the sandbox stopped `npm ci`'s Prisma engine download |
| 26 Oct 2026 | `d0777b1..c2969e5` (5) | Stopped at `79d735a` (the tournaments, not decided). 5 came over: the account lock after 20 failed logins (1 migration, `login_failure`), Dodaj stol takes the lowest free table number, Sljedeća večer for an inactive team, Dodaj ekipu filters the league's teams on the phone, and the lead bar's test with Treseta's 41 (the bar was already Treseta's) |
| 27 Oct 2026 | `c2969e5..c354458` (11) | The tournaments not copied: 7 skipped (parts 1–4, `DECISIONS.md`, the click-through fixes, Dodaj kolo), and from parts 5 and 6 only the rating chip on Početna, `StartCard.tsx` (with the conference dots), Skica kola's two-line names and a page's tab kept in its address; Bela's `/api/teams/[id]` 500 and the scorepad hands as rows (no lead bar, so Treseta's `LEAD_BAR_FULL` went); no migration |
| 29 Oct 2026 | `c354458..4b43d06` (2) | Both came over: Najbolje mjesto counts finished leagues only, and Obriši ekipu without its tournament check; no migration |
| 30 Oct 2026 | `4b43d06..9a16ca9` (2 of 11) | Stopped at `14f988f` (Turniri v1: Vrijeme partije for league matches changes the game rules, not decided). 2 came over: Obriši ekipu disabled with its reason (without the tournament check), and a closed table's point difference on the Kolo tab (with the conference dots); no migration |
| 30 Oct 2026 | `9a16ca9..6c84c4b` (9) | All 9 skipped (Turniri v1): decided that league matches don't get Vrijeme partije and the sign-up bans stay with the tournaments, so nothing outside tournaments was left; `DECISIONS.md` not copied; no migration |
| 31 Oct 2026 | `6c84c4b..bed3e29` (6 of 27) | Stopped at `de2001c` (league Tu smo also makes the sign-up bans keep teams from league nights, not decided). The 6 before it skipped: the cron clock backup (tournaments and Vrijeme partije), `CHANGELOG.md` twice, Kolo drafts and Automatska kola (tournaments, with migration `tournament_auto_publish`), `DECISIONS.md`; no migration |
| 1 Nov 2026 | `bed3e29..92df912` (2 of 25) | Stopped at `3b85bfa` (Gost i poziv: a guest's Početna is built on the tournaments, Turniri · Liga, PlayerFrame and TournamentsOverview, and the league's season table needs a login; not decided). 2 came over: league Tu smo without the bans (1 migration, `20261031180000_league_arrival`, Bela's SQL), and the standings' head-to-head with `rankTeams` carried into `_lib/leagueOrder.ts` |
| 10 Nov 2026 | tournament files from `d2a0b98` | **Turniri brought over by hand** (not a nightly run): the schema and 3 migrations, the organizer role, Vrijeme partije (45 min, +5 a raised target), the tournament logic, 21 routes and 31 screens. Treseta's rules kept: 41 with "s ovim dosta", a no-show scored as a bye (5 : 0), no zvanja, no `TeamScore.tournament_id`. Otključaj partiju and Gost i poziv still out |
| 11 Nov 2026 | none (Treseta's own) | **Zvanja** (docs/arhiva/ZVANJA_PLAN.md, branch `zvanja`): 3 and 4 per team per hand, Bela's Zvanja step and admin steps with Treseta's values and check, and Bela's tournament switch `declarations` brought back. The files above lose their "without zvanja" difference; Bela's `_lib/bela/declarations.ts` isn't copied |
| 7 Nov 2026 | `92df912..a0686e1` (42) | Run by hand after the nightly stop at `3b85bfa`: Gost i poziv decided not copied for now. 19 came over (6 adapted by hand): Registracija s Googleom (without `?next=`), Datumi (Uredi večer moves a night, Obriši večer i kola, Dodaj večer, the phone sheet), Okupljanje (1 migration, `20261101120000_league_gathering_time`, Bela's SQL), Nađi zamjenu until Tu smo opens, Dnevni poredak lists arrived teams, Odlazimo and Ipak otkazujemo as buttons and under Započni igru (`LeaveParts.tsx`), the round-close tests and the finished-match guard on Treseta's hands, Natrag na kolo after a reload, Igrači A–Ž / Najnoviji, the sign-up checks and limit, no Tu smo after the last round, the phone's Back closing sheets, the bold Tu smo note. 23 skipped: Gost i poziv (4), tournaments (14; the Burza test part of `726b292` came separately), Vrijeme partije, `CHANGELOG.md` (2), `CLAUDE.md`, and `699984e` (its look came with `LeaveRow`) |
| 8 Nov 2026 | `a0686e1..88425c3` (9 of 22) | Stopped at `28d19f2` (Organizator: a tournament role on a new role→capability foundation across about 80 shared files, with a migration; not decided). 4 came over: the admin's no-winner warning (Meč ostaje bez pobjednika?, Spremi / Obriši svejedno) on Treseta's `winner_side` and hands, Raspored scrolling on Android (twice; Bela's mistaken revert of the warning left out), Vidljivost slike behind the photo. 5 skipped: `CHANGELOG.md` (4) and Bela's restore `ba7fb02` (already here); no migration |
| 11 Nov 2026 | `a0686e1..88425c3` (merged) | The four commits the 8 Nov run left on `bela-sync` were rebased onto the tournaments and merged into `master`. Five conflicts, each resolved by keeping both sides: the no-winner warning keeps the organizer's `refuseUnlessMyHand` and takes Bela's `allow_no_winner`, Vidljivost slike keeps the `team.moderate` guard, and the sync state took `88425c3`. The Organizator question the run parked is answered: the tournaments brought the whole role→capability foundation on 10 Nov. Unit tests (552), `tsc`, ESLint and `next build` pass; the `db/` tests were not run, since the repo's generated Prisma client belongs to the `zvanja` branch being built in parallel |
| 12 Nov 2026 | `88425c3..e7f0047` (42) | 25 came over (13 adapted by hand), 17 skipped. Of `88425c3..d2a0b98` (copied by hand on 10 Nov) only what the copy missed: the team routes' `requireCan`, the public username (#88), Otključaj partiju on Treseta's hands, the 16 px phone fields, the install sheet's week, Burza's number for logged-in players (Prijava instead of the guest sheet), the same hand from two phones (on Treseta's hand entry); 13 skipped as already here (or empty, `6040549`), and `d2a0b98` (`CHANGELOG.md`). After it: Google not linking a password account, the night after midnight, the Kalkulator ("do 41"), the tournament card for non-players, Sakrij broj prijava (migration `20261111180000_hide_entries`), Broj kola po večeri (migration `20261112120000_night_rounds`, without bans), Novo kolo after published rounds; the scorepad card tap only as `ScorePanel`'s prop (Bela's caller). Skipped: `reports/` (2), `CHANGELOG.md` (`fc74fd9`). Migrations tested on a fresh local database only |
| 13 Nov 2026 | `e7f0047..b3443b9` (1) | Came over adapted: the double-tap guard on Upiši igru only (the team cards stay without `onPick`, no Tko je zvao); `CHANGELOG.md` not copied; no migration |
| 17 Nov 2026 | `b3443b9..0d48380` (6) | Bela's history was rewritten: `b3443b9` is now `d246ff91` (same subject and date). 4 came over, 2 skipped (`CHANGELOG.md`). Adapted: the page gate (`_lib/pageGate.ts`) with Treseta's open paths and `?next=` only for Burza; `db/standings.test.ts` on Treseta's matches to 41; `10f5167` only two open paths in `pageGate.test.ts` (here since `8eb3b56`); `0d48380` moves `mainTournament` to `_lib/tournaments.ts`. `BoardParts.tsx` is Bela's again. No migration |
| 11 Dec 2026 | `0d48380..d3aec1ff` (90 of 183 deployed) | Stopped at `8a6a8ce2` (the player redesign, not decided). 52 came over (most adapted: Treseta's hands, places, conferences, no bans, Treseta's Broj kola), 38 skipped (Bela's documents and routines, the hand-made ports from Treseta and Bela's test flow that came up empty, Bela's wordmark fix, the Σ with pad); 2 migrations (`20261123120000_join_indexes`, `20261123120100_tournament_smoking_tables`), and the Playwright tests of the Bela fixes that came (#79, #80, #83, #88, DECISIONS #99) |
| 17 Dec 2026 | Gost i poziv by hand (`3b85bfa`, `8e91edf`, `578330e`, `78caddb`) | Phase 1 of the redesign (REDESIGN_SYNC_PLAN.md): the guest's Početna, "Sjedni za stol." on Prijavi se, Burza's number and the menu's locked items, `?next=` from any page; the league's season table stays public. Playwright C3, C6, C8 and A follow it; no migration |
| 17 Dec 2026 | `d3aec1ff..411c5efb` (25) | Phase 2 of the redesign, by hand: 24 came over (most adapted: conference dots on the new Početna, no league bans, the night's Broj kola at both places, Treseta's hands in the tests), `0ef69ef0` empty (DECISIONS only); Treseta's own specs keep their English test names. 1 migration, `20261129120000_location_coords` (Bela's SQL); MapLibre added (`maplibre-gl`). Checked: npm test 823, db tests 140, a fresh database with 47 migrations, no drift, the seed; Playwright A 523, liga 60, dozvole/burza/prijava/profil 269, navigacija 34; turniri 112 of 131, the 19 red from the sync of 11 Dec (DECISIONS 103 in Treseta's own C3/C7, REDESIGN_SYNC_PLAN.md · Before Phase 3) |
| 18 Dec 2026 | `411c5efb..dbfc9eac` (4) | Phase 3 of the redesign, Trešeta blok, by hand: 3 came over adapted (rules and entry Own version, the tables with Treseta's hand and suits, the screens and specs on Treseta's hands), `5bac4bb1` empty (REDESIGN_PLAN only); before it Treseta's own C3/C7 specs took DECISIONS 103 (`a470aeda`). 1 migration, `20261130120000_treseta_blok`. Checked: npm test 871, db tests 156, eslint (src), tsc (src, e2e), next build, a fresh database with 48 migrations, no drift, the seed; Playwright blok and navigacija 39, dozvole and prijava 255, A 627; a guest's Mi · Vi clicked through on the phone. The e2e-reviewer's findings are in `897de0e2` (among them a phone copy with a "s ovim dosta" that can't stand, now dropped), but Bela's own `blok-izreka.spec.ts` setting the world's approved sayings back to waiting, which is Bela's to change. Treseta's suit pictures are still to come (SuitMark until then) |
| 18 Dec 2026 | `dbfc9eac..5d792a26` (0 of 21) | Nightly run: stopped at `b17b0cfb`, the first commit of Phase 4 of the redesign (REDESIGN_SYNC_PLAN.md, not done yet; phases 4 and 5 come by hand). Nothing came over; Bela's deploys up to `5d792a26` (17 Dec) wait behind phases 4 and 5 |
| 19 Dec 2026 | `dbfc9eac..a50ad6ac` (51) | Phase 4 of the redesign, by hand (the nightly run of 19 Dec stopped on its cherry-pick in progress): 39 came over (most adapted: Treseta's hands and suits, conference dots with FitText, no Tko je zvao), 12 skipped (`CHANGELOG.md` only, Bela's suits on Sjedni za stol., Belatronika's header, Tko je zvao, and the Upis igre layout rounds, which came as one Treseta port). Checks: npm test, ESLint, tsc, next build, db tests, a fresh database with every migration and no drift, the seed, Playwright of the phase's specs, a click-through |
| 20 Dec 2026 | `a50ad6ac..c06f2cbe` (45) | Phase 5 of the redesign, by hand: 31 came over (most adapted: no league bans, Treseta's conference dots and Samo unutar konferencija in Bela's new Novo kolo, the night's Broj kola at both places, Treseta's targets and hands in the tests), 14 skipped (`CHANGELOG.md` only, Bela's routines, `afaa9bcc`, `4f61e3bb`); five migrations as Bela's SQL. Checks: npm test, ESLint, tsc, next build, db tests, a fresh database with every migration and no drift, the seed, Playwright (1205 green; red: Bela's known #100 and blok-instalacija, not yet looked at); no click-through yet |
| 20 Dec 2026 | `c06f2cbe..edecf302` (38; 26 with changes) | Nightly run: 12 of Bela's master merges came up empty (their development side was here); 23 came over (most adapted: conference dots on the season table, Treseta's hands, places and 41 in the Švicarac + playoff tables, tests and generator), `55ddcebc` and `71e63496` empty (`CHANGELOG.md` only), `accb3a9f` skipped (Playwright on Bela's `helpers/turnir.ts`, to be ported, as are `c3-turnir-do-finala` and `c3-playoff-nedolazak`). 2 migrations as Bela's SQL (`20261217120000_knjiga_zalbi`, `20261217180000_tournament_stages`), tested on a fresh local database only. The db tests, run by hand afterwards, needed Treseta's numbers in `standings` and margins that never tie in `tournamentStages`; then 276 pass with the known todo #116 (Treseta's own tests of the stage tables' 51 and "na prolaz" and of a playoff no-show added). Playwright then run on bela-sync: the whole suite 1282 passed, 2 failed: c7-kolo-ekran's known full-screen resize in the headless browser, and nav-zajednica's Karta, which the two Švicarac + playoff tournaments at Pitanik broke; moved to Dubrava, the navigacija, C3, K, L, žalbe and profil specs pass (132), seed:verify 17/17 |
| 20 Dec 2026 | `28393295`, `c881c365`, `8bdc2ac5`, `70869594`, `e23edcdc` (5, ahead of the sync) | Tko miješa in Blok, by hand on the user's word (Tko miješa, ahead of the sync): Last synced stays `edecf302`. npm test 1192, tsc clean, test:db:local 283 pass with the known todo #116, Playwright tests/blok, b-dozvole and navigacija 307 passed, blok-mijesa --repeat-each=5 10/10 |
| 21 Dec 2026 | `170ee09a` (1, ahead of the sync) | A league night without its place, by hand on the user's word (A league night without its place, ahead of the sync): Last synced stays `edecf302`. npm test 1197, tsc clean |
| 21 Dec 2026 | `eb435ab7` (1, ahead of the sync) | The team's name on Početna's blue card, by hand on the user's word (The team's name on Početna's blue card, ahead of the sync): here as `766d0bec`. Last synced stays `edecf302` |
| 21 Dec 2026 | `3bc3fab0` (1, ahead of the sync) | An empty Sljedeća natjecanja, by hand on the user's word (An empty Sljedeća natjecanja, ahead of the sync): Last synced stays `edecf302`. npm test 1198, tsc clean, Playwright nav-pocetna 5/5 and the new test --repeat-each=5 on this checkout's build (`E2E_APP_DIR`) |
