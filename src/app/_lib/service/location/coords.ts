import {coordsFromMapsLink, isGoogleMapsHost, isShortMapsLink, type Coords} from "@/app/_lib/mapsLink";

// A place's coordinates for Karta (REDESIGN_PLAN.md package 4, answer 11), read when the place is saved: from its
// Google Maps link, or, for a short share link (maps.app.goo.gl), from the full address it leads to. Only Google's
// own addresses are followed, at most five hops, four seconds each; anything else, or no answer, gives null (the
// place is saved anyway and isn't on Karta, which its admin screen says).
export async function coordsForLink(url: string | null | undefined): Promise<Coords | null> {
  const direct = coordsFromMapsLink(url);
  if (direct || !url || !isShortMapsLink(url)) return direct;
  try {
    let next = url.trim();
    for (let hop = 0; hop < 5; hop++) {
      const res = await fetch(next, {redirect: "manual", signal: AbortSignal.timeout(4000), headers: {"User-Agent": "Mozilla/5.0 (Belatronika)"}});
      // only the address it leads to is read, not the page
      await res.body?.cancel().catch(() => undefined);
      const to = res.headers.get("location");
      if (!to) return null;
      next = new URL(to, next).toString();
      if (!isGoogleMapsHost(next)) return null;
      const found = coordsFromMapsLink(next);
      if (found) return found;
    }
  } catch (error) {
    console.warn("coordsForLink:", error instanceof Error ? error.message : error);
  }
  return null;
}
