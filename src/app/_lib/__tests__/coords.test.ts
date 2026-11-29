import assert from "node:assert/strict";
import {afterEach, mock, test} from "node:test";
import {coordsForLink} from "@/app/_lib/service/location/coords";

// A short share link is followed on the server to the full address with the coordinates (DECISIONS 113): only to
// Google's own https addresses, at most five hops; no answer, an answer without an address to go on, or an error gives
// none (the place is saved anyway). fetch is replaced here: no network.

afterEach(() => mock.restoreAll());

// each hop's answer: where it leads (a Location header), or an error
function answers(...hops: (string | Error | null)[]) {
  const asked: string[] = [];
  mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(url);
    const hop = hops.shift();
    if (hop instanceof Error) throw hop;
    return new Response(null, {status: hop ? 302 : 200, headers: hop ? {location: hop} : {}});
  });
  return asked;
}

test("a full link needs no hop; a short one is followed to the address with the coordinates", async () => {
  const none = answers();
  assert.deepEqual(await coordsForLink("https://www.google.com/maps/@45.81,15.97,15z"), {lat: 45.81, lng: 15.97});
  assert.equal(none.length, 0);
  const asked = answers("https://www.google.com/maps/place/Pitanik/data=!3d45.8131!4d15.9752");
  assert.deepEqual(await coordsForLink("https://maps.app.goo.gl/AbC"), {lat: 45.8131, lng: 15.9752});
  assert.deepEqual(asked, ["https://maps.app.goo.gl/AbC"]);
});

test("a hop off Google's addresses, too many hops, no address to go on, or an error give no coordinates", async () => {
  answers("https://google.ab.io/maps/@45.8,15.9,12z");
  assert.equal(await coordsForLink("https://maps.app.goo.gl/AbC"), null);
  const many = answers(...Array.from({length: 7}, (_, i) => `https://goo.gl/maps/${i}`));
  assert.equal(await coordsForLink("https://maps.app.goo.gl/AbC"), null);
  assert.equal(many.length, 5);
  answers(null);
  assert.equal(await coordsForLink("https://maps.app.goo.gl/AbC"), null);
  answers(new Error("offline"));
  assert.equal(await coordsForLink("https://maps.app.goo.gl/AbC"), null);
  // a link of another site isn't followed at all
  const other = answers("https://www.google.com/maps/@45.8,15.9,12z");
  assert.equal(await coordsForLink("https://evil.example/x"), null);
  assert.equal(other.length, 0);
});
