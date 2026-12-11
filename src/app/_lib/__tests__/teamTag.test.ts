import assert from "node:assert/strict";
import {test} from "node:test";
import {roundTeamChips, teamTag} from "@/app/_lib/ui/teamTag";

// The tag beside a team's name on the admin's lists: Zabrana, else Neaktivna; a ban wins when both hold (DECISIONS
// 145). In Novo kolo the arrival chip follows the tag, and a banned team has its tag only.

test("a banned team carries Zabrana with its last day, or trajno, in red", () => {
  assert.equal(teamTag({ban: {until: "2027-01-08", player: null}})?.label, "Zabrana · 8. 1.");
  assert.equal(teamTag({ban: {until: null, player: null}})?.label, "Zabrana · trajno");
  assert.equal(teamTag({ban: {until: null, player: null}})?.tone, "red");
});

test("an inactive league team carries Neaktivna, in grey", () => {
  const tag = teamTag({inactive: true});
  assert.equal(tag?.label, "Neaktivna");
  assert.equal(tag?.tone, "muted");
});

test("a team both banned and inactive shows only the ban", () => {
  assert.equal(teamTag({ban: {until: "2027-01-08", player: "Ana Horvat"}, inactive: true})?.label, "Zabrana · 8. 1.");
});

test("a player's ban names the player when the tag is hovered", () => {
  assert.match(teamTag({ban: {until: null, player: "Ana Horvat"}})!.title, /Ana Horvat/);
});

test("an active team without a ban carries no tag", () => {
  assert.equal(teamTag({}), null);
  assert.equal(teamTag({ban: null, inactive: false}), null);
});

// 18:42 UTC is 19:42 in Zagreb in December
const came = {here: true, arrived_at: "2026-12-11T18:42:00.000Z", by: "Ana Horvat", by_admin: false, left_at: null, left_by_admin: false};
const left = {...came, here: false, left_at: "2026-12-11T21:10:00.000Z"};

test("Novo kolo on a night with Potvrda dolaska: an inactive team shows Neaktivna and then whether it came", () => {
  const notYet = roundTeamChips({inactive: true, activePlayers: 2}, true, undefined);
  assert.equal(notYet.tag?.label, "Neaktivna");
  assert.equal(notYet.chip?.label, "Nije potvrdila");
  const here = roundTeamChips({inactive: true, activePlayers: 2}, true, came);
  assert.equal(here.tag?.label, "Neaktivna");
  assert.equal(here.chip?.label, "Tu · 19:42");
  assert.equal(here.chip?.tone, "green");
  assert.equal(roundTeamChips({inactive: false, activePlayers: 2}, true, left).chip?.label, "Otišla · 22:10");
});

test("Novo kolo: a banned team has its Zabrana only, whether or not it said Tu smo", () => {
  const chips = roundTeamChips({ban: {until: null, player: null}, inactive: true, activePlayers: 1}, true, came);
  assert.equal(chips.tag?.label, "Zabrana · trajno");
  assert.equal(chips.chip, null);
});

test("Novo kolo without Potvrda dolaska: the tag alone, and a team with one player gets 1 igrač in red beside it", () => {
  assert.deepEqual(roundTeamChips({inactive: false, activePlayers: 2}, false, undefined), {tag: null, chip: null});
  const short = roundTeamChips({inactive: true, activePlayers: 1}, false, undefined);
  assert.equal(short.tag?.label, "Neaktivna");
  assert.equal(short.chip?.label, "1 igrač");
  assert.equal(short.chip?.tone, "red");
});

test("Novo kolo on a night with Potvrda dolaska: one player is added to the arrival in red", () => {
  const chips = roundTeamChips({inactive: false, activePlayers: 1}, true, came);
  assert.equal(chips.chip?.label, "Tu · 19:42 · 1 igrač");
  assert.equal(chips.chip?.tone, "red");
});
