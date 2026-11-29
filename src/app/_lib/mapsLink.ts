// A place's coordinates from its Google Maps link (REDESIGN_PLAN.md package 4, answer 11: Karta takes them from the
// link the admin saves with the place). Framework free so it can be unit tested; the server follows a short share
// link (maps.app.goo.gl) to its full address first (resolveMapsLink in service/location/coords.ts).

export type Coords = {lat: number; lng: number};

// a number of degrees, not the start of a longer number ("10000" isn't 100)
const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)(?![\d.])`;

// the place's own pin first (!3d…!4d…), then a point named in the address (?q=, ll=, query=, center=, destination=,
// /search/lat,lng), then the map's centre (@lat,lng), which a place link also carries but which can be off the pin
const PATTERNS = [
  new RegExp(String.raw`!3d${NUM}!4d${NUM}`),
  new RegExp(String.raw`[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?${NUM}(?:,|%2C)\s*(?:\+|%20)?${NUM}`, "i"),
  new RegExp(String.raw`/maps/(?:search|place|dir)/(?:[^/]*/)?${NUM}(?:,|%2C)\+?${NUM}`, "i"),
  new RegExp(String.raw`@${NUM},${NUM}`),
];

// The coordinates a Maps link carries, or null (a short link, a link without them, numbers off the globe)
export function coordsFromMapsLink(url: string | null | undefined): Coords | null {
  if (!url) return null;
  let text = url.trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    // a stray % stays as it is
  }
  for (const re of PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) return {lat, lng};
  }
  return null;
}

// A short share link the server may follow to its full address: only Google's own short hosts
export function isShortMapsLink(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    return host === "maps.app.goo.gl" || host === "goo.gl" || host === "g.co";
  } catch {
    return false;
  }
}

// Google's own country domains a Maps link here may be on (a closed list: "google.<anything>" isn't Google's)
const GOOGLE_TLDS = ["com", "hr", "de", "at", "si", "rs", "ba", "me", "it", "fr", "es", "nl", "be", "ch", "hu", "pl", "cz", "sk", "ie", "co.uk"];

// Where a short link may lead: Google's Maps addresses over https only (a redirect elsewhere isn't followed)
export function isGoogleMapsHost(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:") return false;
    if (host === "maps.app.goo.gl" || host === "goo.gl" || host === "g.co") return true;
    const m = /^(?:www\.|maps\.)?google\.(.+)$/.exec(host);
    return m != null && GOOGLE_TLDS.includes(m[1]);
  } catch {
    return false;
  }
}
