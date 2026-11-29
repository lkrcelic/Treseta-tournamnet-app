import assert from "node:assert/strict";
import {test} from "node:test";
import {fitView, kartaView, matchesSearch, panned, project, tilesFor, toScreen, unproject, zoomAfterPinch} from "@/app/_lib/ui/karta";

// Karta's arithmetic (REDESIGN_PLAN.md package 4): Web Mercator in 256 px tiles

const ZAGREB = {lat: 45.8131, lng: 15.9752};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

test("a point and its place in the world go back and forth; the world's corner is 0,0 and its middle the equator at Greenwich", () => {
  assert.deepEqual(project({lat: 0, lng: 0}, 0), {x: 128, y: 128});
  const p = project(ZAGREB, 14);
  const back = unproject(p, 14);
  assert.ok(near(back.lat, ZAGREB.lat) && near(back.lng, ZAGREB.lng));
  // OpenStreetMap's tile of Zagreb at zoom 14 (its slippy-map formula)
  assert.deepEqual([Math.floor(p.x / 256), Math.floor(p.y / 256)], [8919, 5841]);
});

test("the view fits every point with room around it, at the largest whole zoom; one point is shown close, none shows Zagreb", () => {
  const a = {lat: 45.80, lng: 15.95};
  const b = {lat: 45.83, lng: 16.02};
  const {center, zoom} = fitView([a, b], 390, 600);
  for (const p of [a, b]) {
    const s = toScreen(p, center, zoom, 390, 600);
    assert.ok(s.x >= 48 && s.x <= 390 - 48 && s.y >= 48 && s.y <= 600 - 48, `${JSON.stringify(s)} inside`);
  }
  // one zoom closer they don't fit any more: allowed one more, it still picks this one
  assert.ok(zoom < 15);
  assert.equal(fitView([a, b], 390, 600, 48, zoom + 1).zoom, zoom);
  assert.deepEqual(fitView([ZAGREB], 390, 600), {center: ZAGREB, zoom: 15});
  assert.equal(fitView([], 390, 600).zoom, 12);
});

test("the tiles cover the screen, each placed where it goes; off the world's top none, sideways the world repeats", () => {
  const tiles = tilesFor(ZAGREB, 14, 390, 600);
  const c = project(ZAGREB, 14);
  for (const t of tiles) {
    assert.ok(near(t.left, t.x * 256 - (c.x - 195), 1e-6) || t.x !== Math.floor(c.x / 256), "placed by its index");
  }
  const covered = (x: number, y: number) => tiles.some((t) => x >= t.left && x < t.left + 256 && y >= t.top && y < t.top + 256);
  for (const [x, y] of [[0, 0], [389, 0], [0, 599], [389, 599], [195, 300]]) assert.ok(covered(x, y), `${x},${y} covered`);
  assert.ok(tilesFor({lat: 85, lng: 0}, 2, 390, 600).every((t) => t.y >= 0));
  assert.ok(tilesFor({lat: 0, lng: 179.9}, 1, 390, 600).every((t) => t.x >= 0 && t.x < 2));
});

test("a drag moves the centre the other way, by as much; a pinch changes the zoom by whole steps within its bounds", () => {
  const moved = panned(ZAGREB, 14, 100, 0);
  const s = toScreen(ZAGREB, moved, 14, 390, 600);
  assert.ok(near(s.x, 195 + 100, 1e-6) && near(s.y, 300, 1e-6));
  assert.equal(zoomAfterPinch(14, 2), 15);
  assert.equal(zoomAfterPinch(14, 0.5), 13);
  assert.equal(zoomAfterPinch(14, 1.2), 14);
  assert.equal(zoomAfterPinch(18, 4), 18);
  assert.equal(zoomAfterPinch(3, 0.1), 3);
});

test("a search matches the name or the address in any case, with or without č, ć, š, ž, đ", () => {
  assert.equal(matchesSearch("Caffe bar Pitanik", "pitan"), true);
  assert.equal(matchesSearch("Klub Trešnjevka", "tresnjev"), true);
  assert.equal(matchesSearch("Đuro Đaković", "duro"), true);
  assert.equal(matchesSearch("Caffe bar Pitanik", "lanterna"), false);
  assert.equal(matchesSearch("Caffe bar Pitanik", "  "), true);
});

test("Karta: Lige and Turniri keep the places with that kind coming; a pin's colour; the card opens on the first place with something coming and lists only the filter's kind", () => {
  const places = [
    {location_id: 1, name: "A prazno", address: null, lat: 45.8, lng: 15.9},
    {location_id: 2, name: "Kartaš", address: "Ilica 1", lat: 45.81, lng: 15.97},
    {location_id: 3, name: "Čakovec klub", address: null, lat: 46.38, lng: 16.43},
  ];
  const rows = [
    {key: "l", kind: "league" as const, placeId: 2, otherPlaceId: null},
    {key: "t", kind: "tournament" as const, placeId: 2, otherPlaceId: null},
    {key: "t3", kind: "tournament" as const, placeId: 3, otherPlaceId: null},
  ];
  const all = kartaView(places, rows, "sve", "", null);
  assert.deepEqual(
    all.pins.map((p) => [p.id, p.kind]),
    [
      [1, "none"],
      [2, "league"],
      [3, "tournament"],
    ]
  );
  // the first place with something coming, not the first by name
  assert.equal(all.current?.location_id, 2);
  assert.deepEqual(all.rows.map((r) => r.key), ["l", "t"]);
  const lige = kartaView(places, rows, "lige", "", null);
  assert.deepEqual(lige.pins.map((p) => p.id), [2]);
  assert.deepEqual(lige.rows.map((r) => r.key), ["l"]);
  const turniri = kartaView(places, rows, "turniri", "", null);
  assert.deepEqual(turniri.pins.map((p) => [p.id, p.kind]), [
    [2, "tournament"],
    [3, "tournament"],
  ]);
  assert.deepEqual(turniri.rows.map((r) => r.key), ["t"]);
  // a pick, and a search by name or address, with or without č
  assert.equal(kartaView(places, rows, "sve", "", 3).current?.location_id, 3);
  assert.deepEqual(kartaView(places, rows, "sve", "cakovec", null).pins.map((p) => p.id), [3]);
  assert.deepEqual(kartaView(places, rows, "sve", "ilica", null).pins.map((p) => p.id), [2]);
  assert.equal(kartaView(places, rows, "sve", "nema", null).current, null);
});

test("Karta: a league night at two places is on both, unless the viewer's team is placed at one", () => {
  const places = [
    {location_id: 1, name: "Prvo", address: null, lat: 45.8, lng: 15.9},
    {location_id: 2, name: "Drugo", address: null, lat: 45.81, lng: 15.97},
  ];
  const both = kartaView(places, [{kind: "league" as const, placeId: 1, otherPlaceId: 2}], "lige", "", null);
  assert.deepEqual(both.pins.map((p) => p.id), [1, 2]);
});
