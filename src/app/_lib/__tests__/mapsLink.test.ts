import assert from "node:assert/strict";
import {test} from "node:test";
import {coordsFromMapsLink, isGoogleMapsHost, isShortMapsLink} from "@/app/_lib/mapsLink";

// Karta's coordinates come from the place's Google Maps link (REDESIGN_PLAN.md package 4, answer 11)

test("a place link gives its pin (!3d…!4d…), not the map's centre (@…)", () => {
  const url = "https://www.google.com/maps/place/Caffe+bar+Pitanik/@45.8130000,15.9700000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d45.8131471!4d15.9772232!16s";
  assert.deepEqual(coordsFromMapsLink(url), {lat: 45.8131471, lng: 15.9772232});
});

test("a link with only the map's centre, a search, a query or a pin by numbers gives those numbers", () => {
  assert.deepEqual(coordsFromMapsLink("https://www.google.com/maps/@45.8150108,15.9819189,15z"), {lat: 45.8150108, lng: 15.9819189});
  assert.deepEqual(coordsFromMapsLink("https://www.google.com/maps/search/45.80123,+15.95678"), {lat: 45.80123, lng: 15.95678});
  assert.deepEqual(coordsFromMapsLink("https://maps.google.com/?q=45.79,15.97"), {lat: 45.79, lng: 15.97});
  assert.deepEqual(coordsFromMapsLink("https://www.google.com/maps?ll=45.81%2C15.98&z=14"), {lat: 45.81, lng: 15.98});
  // negative numbers (west and south)
  assert.deepEqual(coordsFromMapsLink("https://www.google.com/maps/@-33.8688,151.2093,12z"), {lat: -33.8688, lng: 151.2093});
});

test("a short share link, a link without numbers, nothing, or numbers off the globe give no coordinates", () => {
  assert.equal(coordsFromMapsLink("https://maps.app.goo.gl/AbCdEf123"), null);
  assert.equal(coordsFromMapsLink("https://www.google.com/maps/place/Caffe+bar+Pitanik"), null);
  assert.equal(coordsFromMapsLink(null), null);
  assert.equal(coordsFromMapsLink(""), null);
  assert.equal(coordsFromMapsLink("https://www.google.com/maps/@95.1,15.9,12z"), null);
  assert.equal(coordsFromMapsLink("https://www.google.com/maps/@0,0,2z"), null);
  // a number that runs on isn't cut into degrees ("10000" isn't 100)
  assert.equal(coordsFromMapsLink("https://maps.google.com/?q=5,+10000+Zagreb"), null);
});

test("only Google's short hosts are followed, and only to Google's Maps addresses over https", () => {
  assert.equal(isShortMapsLink("https://maps.app.goo.gl/AbC"), true);
  assert.equal(isShortMapsLink("https://goo.gl/maps/AbC"), true);
  assert.equal(isShortMapsLink("https://www.google.com/maps/@45,15,12z"), false);
  assert.equal(isShortMapsLink("https://evil.example/maps"), false);
  assert.equal(isShortMapsLink("not a link"), false);
  assert.equal(isGoogleMapsHost("https://www.google.com/maps/place/X"), true);
  assert.equal(isGoogleMapsHost("https://www.google.hr/maps/place/X"), true);
  assert.equal(isGoogleMapsHost("https://maps.google.com/?q=1,2"), true);
  assert.equal(isGoogleMapsHost("http://www.google.com/maps"), false);
  assert.equal(isGoogleMapsHost("https://google.com.evil.example/maps"), false);
  assert.equal(isGoogleMapsHost("https://127.0.0.1/maps"), false);
  // "google." with anything after it isn't Google's: only its own country domains
  assert.equal(isGoogleMapsHost("https://google.ab.io/maps"), false);
  assert.equal(isGoogleMapsHost("https://maps.google.xy.io/x"), false);
  assert.equal(isGoogleMapsHost("https://www.google.co.uk/maps/place/X"), true);
});
