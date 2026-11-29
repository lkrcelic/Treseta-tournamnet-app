import assert from "node:assert/strict";
import {after, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {createLocation, deleteLocation, mapLocations, updateLocation} from "@/app/_lib/service/location/locations";

// Karta (Zajednica, REDESIGN_PLAN.md package 4): saving a place stores the coordinates its Google Maps link carries
// (Location.lat/lng, migration 20261129120000_location_coords), a new link replaces them, no link clears them, and only
// a place in use (here by a league) with them is on Karta. Only full links here: a short link is followed over the network (unit-tested rules in
// mapsLink.test.ts). Run with `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied.

const tag = `lc${Date.now()}`;
const made: number[] = [];
const leagues: number[] = [];

after(async () => {
  await prisma.league.deleteMany({where: {league_id: {in: leagues}}});
  for (const id of made) await deleteLocation(id).catch(() => undefined);
  await prisma.$disconnect();
});

test("a place saved with a full Maps link gets its pin's coordinates and is on Karta; a new link moves it, no link takes it off", async () => {
  const place = await createLocation({name: `${tag} Pitanik`, address: "Ilica 1, Zagreb", url: "https://www.google.com/maps/place/X/@45.81,15.97,17z/data=!3d45.8131!4d15.9752"});
  made.push(place.location_id);
  assert.equal(place.on_map, true);
  let row = await prisma.location.findUniqueOrThrow({where: {location_id: place.location_id}});
  assert.deepEqual([row.lat, row.lng], [45.8131, 15.9752]);
  // nothing uses it yet: not on Karta; a league playing there puts it on
  assert.ok(!(await mapLocations()).some((m) => m.location_id === place.location_id));
  leagues.push((await prisma.league.create({data: {league_name: `${tag} liga`, location_id: place.location_id}})).league_id);
  assert.ok((await mapLocations()).some((m) => m.location_id === place.location_id && m.lat === 45.8131 && m.lng === 15.9752));

  // a save without the link (the name only) keeps them
  await updateLocation(place.location_id, {name: `${tag} Pitanik 2`});
  row = await prisma.location.findUniqueOrThrow({where: {location_id: place.location_id}});
  assert.deepEqual([row.lat, row.lng], [45.8131, 15.9752]);

  // a new link: the new place
  await updateLocation(place.location_id, {url: "https://www.google.com/maps/@45.79,16.01,15z"});
  row = await prisma.location.findUniqueOrThrow({where: {location_id: place.location_id}});
  assert.deepEqual([row.lat, row.lng], [45.79, 16.01]);

  // the link cleared: off Karta
  const cleared = await updateLocation(place.location_id, {url: ""});
  assert.equal(cleared.on_map, false);
  row = await prisma.location.findUniqueOrThrow({where: {location_id: place.location_id}});
  assert.deepEqual([row.lat, row.lng], [null, null]);
  assert.ok(!(await mapLocations()).some((m) => m.location_id === place.location_id));
});

test("a place with a link without coordinates is saved, and isn't on Karta", async () => {
  const place = await createLocation({name: `${tag} Lanterna`, address: null, url: "https://www.google.com/maps/place/Lanterna"});
  made.push(place.location_id);
  assert.equal(place.on_map, false);
  const row = await prisma.location.findUniqueOrThrow({where: {location_id: place.location_id}});
  assert.deepEqual([row.lat, row.lng], [null, null]);
});
