import assert from "node:assert/strict";
import {test} from "node:test";
import {kartaView, matchesSearch, placeRows, sheetAfterDrag, sheetHeights} from "@/app/_lib/ui/karta";

// Karta (REDESIGN_PLAN.md package 4, DECISIONS 113, 116): what the map shows and how the place's card moves

test("a search matches the name or the address in any case, with or without č, ć, š, ž, đ", () => {
  assert.equal(matchesSearch("Caffe bar Pitanik", "pitan"), true);
  assert.equal(matchesSearch("Klub Trešnjevka", "tresnjev"), true);
  assert.equal(matchesSearch("Đuro Đaković", "duro"), true);
  assert.equal(matchesSearch("Caffe bar Pitanik", "lanterna"), false);
  assert.equal(matchesSearch("Caffe bar Pitanik", "  "), true);
});

const row = (key: string, kind: "league" | "tournament", placeId: number, otherPlaceId: number | null = null) => ({key, kind, placeId, otherPlaceId});

test("Karta: Lige and Turniri keep the places with that kind coming or played now; a pin's colour; no place is picked until a pin is tapped, and a pick the filter or the search hides is none", () => {
  const places = [
    {location_id: 1, name: "A prazno", address: null, lat: 45.8, lng: 15.9},
    {location_id: 2, name: "Kartaš", address: "Ilica 1", lat: 45.81, lng: 15.97},
    {location_id: 3, name: "Čakovec klub", address: null, lat: 46.38, lng: 16.43},
  ];
  const active = [row("l", "league", 2), row("t", "tournament", 2), row("t3", "tournament", 3)];
  const all = kartaView(places, active, [], "sve", "", null);
  assert.deepEqual(
    all.pins.map((p) => [p.id, p.kind]),
    [
      [1, "none"],
      [2, "league"],
      [3, "tournament"],
    ]
  );
  // the map opens with no place picked (the user, 29.11.), so no card
  assert.equal(all.current, null);
  assert.equal(kartaView(places, active, [], "sve", "", 2).current?.location_id, 2);
  assert.deepEqual(kartaView(places, active, [], "lige", "", null).pins.map((p) => p.id), [2]);
  assert.deepEqual(kartaView(places, active, [], "turniri", "", null).pins.map((p) => [p.id, p.kind]), [
    [2, "tournament"],
    [3, "tournament"],
  ]);
  // a picked place the filter hides has no card
  assert.equal(kartaView(places, active, [], "lige", "", 3).current, null);
  // a search by name or address, with or without č; a pick the search hides has no card
  assert.deepEqual(kartaView(places, active, [], "sve", "cakovec", null).pins.map((p) => p.id), [3]);
  assert.deepEqual(kartaView(places, active, [], "sve", "ilica", null).pins.map((p) => p.id), [2]);
  assert.equal(kartaView(places, active, [], "sve", "ilica", 3).current, null);
  assert.deepEqual(kartaView(places, active, [], "sve", "nema", null).pins, []);
});

test("Karta: a place where something is played now (Uživo) has its colour and stays under Lige or Turniri, though nothing more is coming there", () => {
  const places = [
    {location_id: 1, name: "Turnir sada", address: null, lat: 45.8, lng: 15.9},
    {location_id: 2, name: "Liga večeras", address: null, lat: 45.81, lng: 15.97},
  ];
  const live = [row("t", "tournament", 1), row("l", "league", 2)];
  assert.deepEqual(kartaView(places, [], live, "sve", "", null).pins.map((p) => [p.id, p.kind]), [
    [1, "tournament"],
    [2, "league"],
  ]);
  assert.deepEqual(kartaView(places, [], live, "turniri", "", null).pins.map((p) => p.id), [1]);
  assert.deepEqual(kartaView(places, [], live, "lige", "", null).pins.map((p) => p.id), [2]);
  // nothing coming and nothing played: grey, and under neither
  assert.deepEqual(kartaView(places, [], [], "sve", "", null).pins.map((p) => p.kind), ["none", "none"]);
  assert.deepEqual(kartaView(places, [], [], "turniri", "", null).pins, []);
});

test("Karta: a league night at two places is on both, unless the viewer's team is placed at one", () => {
  const places = [
    {location_id: 1, name: "Prvo", address: null, lat: 45.8, lng: 15.9},
    {location_id: 2, name: "Drugo", address: null, lat: 45.81, lng: 15.97},
  ];
  assert.deepEqual(kartaView(places, [row("l", "league", 1, 2)], [], "lige", "", null).pins.map((p) => p.id), [1, 2]);
  assert.deepEqual(kartaView(places, [row("l", "league", 2)], [], "lige", "", null).pins.map((p) => p.id), [2]);
});

test("Karta: a place's card has the tab's rows at that place, every league night on its own and every tournament, under Lige and Turniri only that kind", () => {
  const rows = [row("l3-12-02", "league", 2), row("l3-12-09", "league", 2), row("t1", "tournament", 2), row("t9", "tournament", 9), row("l4-12-05", "league", 9, 2)];
  // every night of a league, in the order Natjecanja gives them (each gathering has its own date: the user, 29.11.)
  assert.deepEqual(placeRows(rows, 2, "sve").map((r) => r.key), ["l3-12-02", "l3-12-09", "t1", "l4-12-05"]);
  assert.deepEqual(placeRows(rows, 2, "lige").map((r) => r.key), ["l3-12-02", "l3-12-09", "l4-12-05"]);
  assert.deepEqual(placeRows(rows, 2, "turniri").map((r) => r.key), ["t1"]);
  assert.deepEqual(placeRows(rows, 7, "sve"), []);
});

test("the place's card: half the screen at most as it opens, up to just under the controls when pulled up, as tall as its content when shorter", () => {
  // a long card on an 800 px screen with the controls ending at 140
  assert.deepEqual(sheetHeights(1200, 800, 140), {half: 400, full: 660});
  // a short one: both are its content, so it doesn't pull up
  assert.deepEqual(sheetHeights(300, 800, 140), {half: 300, full: 300});
  // in between: half stops at half the screen
  assert.deepEqual(sheetHeights(520, 800, 140), {half: 400, full: 520});
});

test("the place's card settles where the finger lets it go: closed well below its half, else the nearer of half and full", () => {
  // pulled down from half (400): a little stays half, well below closes
  assert.equal(sheetAfterDrag(360, 400, 660), "half");
  assert.equal(sheetAfterDrag(270, 400, 660), "closed");
  // pulled up past the middle of half and full: full; short of it: half
  assert.equal(sheetAfterDrag(540, 400, 660), "full");
  assert.equal(sheetAfterDrag(520, 400, 660), "half");
  // from full down past the middle: half; all the way: closed
  assert.equal(sheetAfterDrag(450, 400, 660), "half");
  assert.equal(sheetAfterDrag(0, 400, 660), "closed");
  // a card that doesn't pull up stays half or closes
  assert.equal(sheetAfterDrag(300, 300, 300), "half");
  assert.equal(sheetAfterDrag(200, 300, 300), "closed");
});
