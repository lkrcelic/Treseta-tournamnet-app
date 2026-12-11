import assert from "node:assert/strict";
import {test} from "node:test";
import {arrivalAction, arrivalStatus, teamTag} from "@/app/_lib/ui/teamTag";

// The tag beside a team's name on the admin's lists: Zabrana, else Neaktivna; a ban wins when both hold (DECISIONS
// 145). Every night asks for the arrival (DECISIONS 146): Dolazak says it, and one button walks it on.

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

test("Dolazak: Tu with the time it came, Otišla with the time it left, else Nije potvrdila", () => {
  assert.deepEqual([arrivalStatus(came).state, arrivalStatus(came).label], ["here", "Tu · 19:42"]);
  assert.deepEqual([arrivalStatus(left).state, arrivalStatus(left).label], ["left", "Otišla · 22:10"]);
  assert.deepEqual([arrivalStatus(undefined).state, arrivalStatus(undefined).label], ["none", "Nije potvrdila"]);
  // the admin's Vrati ekipu after Otišli: here again, at the time it came first
  assert.equal(arrivalStatus({...left, here: true, left_at: null, by_admin: true}).label, "Tu · 19:42");
});

test("Akcija walks the arrival on: Potvrdi dolazak, then Otišli, then Vrati ekipu", () => {
  assert.deepEqual(arrivalAction("none"), {label: "Potvrdi dolazak", title: arrivalAction("none").title, here: true});
  assert.deepEqual([arrivalAction("here").label, arrivalAction("here").here], ["Otišli", false]);
  assert.deepEqual([arrivalAction("left").label, arrivalAction("left").here], ["Vrati ekipu", true]);
});
