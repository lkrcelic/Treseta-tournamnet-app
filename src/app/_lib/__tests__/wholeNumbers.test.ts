import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {join, relative} from "node:path";
import {test} from "node:test";
import {renderToStaticMarkup} from "react-dom/server";
import type {BlokGameView} from "@/app/_interfaces/blok";
import {NO_STATS} from "@/app/_lib/blok/rules";
import {resultOf} from "@/app/_ui/blok/Result";

// A number is written whole on every screen: "1890 bodova" and "+1818", never "1 890" or "+1 818" (korisnik 7.12.: the
// space split the thousands off from the rest of the number).

// a long serija to 41 with zvanja (Treseta: a partija never reaches 1000 points, a serija does): Mi won the last
// partija and lead the serija 45 : 1 with 1890 points to 72
function finished(): BlokGameView {
  const side = (name: string) => ({name, teamId: null, photoUrl: null});
  return {
    id: 1,
    publicId: null,
    series: {
      id: 1,
      kind: "MI_VI",
      target: 41,
      declarations: true,
      matchEnd: "S_OVIM_DOSTA",
      dealDir: 1,
      publicId: null,
      sides: [side("Mi"), side("Vi")],
      viewerSide: 1,
      tally: [45, 1],
      points: [1890, 72],
      stats: [{...NO_STATS, zvanja: 120, kaput: 9}, NO_STATS],
      games: 46,
    },
    hands: [],
    score: [41, 30],
    winner: 1,
    finishedAt: "2026-12-07T22:59:00Z",
    players: [],
    stats: [{...NO_STATS, zvanja: 3, kaput: 1}, NO_STATS],
    dealer: null,
  };
}

// the line as drawn, with a | where one element ends and the next begins ("1890 bodova|+1818")
const text = (node: unknown) =>
  renderToStaticMarkup(node as React.ReactElement)
    .replace(/<style[^>]*>.*?<\/style>/g, "")
    .replace(/<[^>]+>/g, "|")
    .replace(/\|+/g, "|")
    .replace(/^\||\|$/g, "");

test("the win screen's Ukupno writes the serija's points and the lead whole", () => {
  const r = resultOf(finished(), "ukupno");
  assert.equal(text(r.sub[0]), "1890 bodova|+1818");
  assert.equal(text(r.sub[1]), "72 boda");
  // the line under each name on the image to share
  assert.deepEqual(r.subText, ["1890 bodova", "72 boda"]);
});

test("the win screen's Ova partija writes the serija's points whole", () => {
  const r = resultOf(finished(), "partija");
  // the tally in bold, then the serija's points
  assert.equal(text(r.sub[0]), "45|1890");
  assert.deepEqual(r.subText, ["45 pobjeda, 1890 bodova", "1 pobjeda, 72 boda"]);
});

// No screen may bring the grouping back: no three-digit grouping pattern and no Intl.NumberFormat. toLocaleString is
// refused outright, on a Date too: a date goes through the Zagreb helpers (longDate, zagrebDay), a number as it is.
const APP = join(__dirname, "..", "..");
const SKIP = new Set(["__tests__", "node_modules"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(e.name) ? [path] : [];
  });
}

test("no screen splits a number into groups of three digits", () => {
  const grouping = [/\(\\d\{3\}\)\+/, /\.toLocaleString\(/, /Intl\.NumberFormat/];
  const found = sourceFiles(APP).flatMap((file) => {
    const source = readFileSync(file, "utf8");
    return grouping.filter((pattern) => pattern.test(source)).map((pattern) => `${relative(APP, file)}: ${pattern}`);
  });
  assert.deepEqual(found, []);
});
