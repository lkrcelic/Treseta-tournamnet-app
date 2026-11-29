// Karta (Zajednica, REDESIGN_PLAN.md package 4): fills the coordinates of the places saved before they were read from
// the Google Maps link. Prints what it finds; changes nothing without --write.
//   npm run locations:coords              (what it would set)
//   npm run locations:coords -- --write   (sets it)
// It reads DATABASE_URL: point it at the database meant, on purpose.
import {PrismaClient} from "@prisma/client";
import {coordsForLink} from "../src/app/_lib/service/location/coords";

async function main() {
  const write = process.argv.includes("--write");
  const prisma = new PrismaClient();
  try {
    const places = await prisma.location.findMany({where: {OR: [{lat: null}, {lng: null}]}, select: {location_id: true, name: true, url: true}, orderBy: {location_id: "asc"}});
    let found = 0;
    for (const p of places) {
      const coords = await coordsForLink(p.url);
      console.log(`${p.location_id}\t${p.name}\t${coords ? `${coords.lat}, ${coords.lng}` : p.url ? "no coordinates in the link" : "no link"}`);
      if (!coords) continue;
      found++;
      if (write) await prisma.location.update({where: {location_id: p.location_id}, data: {lat: coords.lat, lng: coords.lng}});
    }
    console.log(`${places.length} places without coordinates, ${found} found${write ? " and saved" : " (dry run: --write saves them)"}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
