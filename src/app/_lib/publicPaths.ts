// Pages that work without logging in, shared by the middleware and the client's session check

// Burza igrača's list and a single ad (/burza, /burza/12); publishing an ad (/burza/novi/...) needs a login
export function isPublicBurzaPath(path: string): boolean {
  return /^\/burza(\/\d+)?\/?$/.test(path);
}

// The tournaments: the list, the ones being played, coming up and finished, a tournament's page, its standings and its
// teams (/turniri, /turniri/uzivo, /turniri/nadolazeci, /turniri/zavrseni, /turniri/7, /turniri/7/poredak,
// /turniri/7/ekipe); signing up, a table and the admin's pages need a login
export function isPublicTournamentPath(path: string): boolean {
  return /^\/turniri(\/uzivo|\/nadolazeci|\/zavrseni|\/\d+(\/poredak|\/ekipe)?)?\/?$/.test(path);
}

// The player's tabs on the phone besides Početna (REDESIGN_PLAN.md, package 1): Natjecanja, Blok and Zajednica, each
// on its own (/natjecanja, /blok, /zajednica), and Zajednica's Karta (/zajednica/karta, package 4). A guest has the
// same bottom bar ("1a-gost"), so they open without a login; what a page under them needs (a league, publishing an
// ad) still asks for one
export function isPublicTabPath(path: string): boolean {
  return /^\/(natjecanja|blok|zajednica|zajednica\/karta)\/?$/.test(path);
}

// A league's Ukupni poredak (/league/3/standings, /league/current/standings): open to read without an account, so the link Pozovi društvo shares
// from a league's card shows a friend the league (the user, 30.11.); its other pages need a login
export function isPublicLeaguePath(path: string): boolean {
  return /^\/league\/(\d+|current)\/standings\/?$/.test(path);
}

// Trešeta blok's pages a guest uses (REDESIGN_PLAN.md package 5): Nova partija, Mi · Vi (kept on the phone, answer 8) with
// its settings, hand entry and Tko miješa, and the public result of a partija or a serija (answer 9: /blok/r/<id>, /blok/u/<id>,
// on the computer too). Ekipe iz aplikacije, a team partija, Povijest and Nova izreka need a login.
export function isPublicBlokPath(path: string): boolean {
  return /^\/blok\/(nova|mi-vi|mi-vi\/nova|mi-vi\/igra|mi-vi\/mijesa|mi-vi\/rezultat|[ru]\/[\w-]{1,64})\/?$/.test(path);
}

// Pages that work without logging in (the client's session check doesn't send these to /login): Početna (a guest's,
// "Gost i poziv" G1, G2), Prijava, Registracija, the player's tabs, Trešeta blok's guest pages, Burza's list and ads, the
// tournaments and a league's Ukupni poredak. The league's other pages, Rejting and the rest show locked to a guest and
// need a login.
export function isPublicPagePath(path: string): boolean {
  return (
    path === "/" ||
    path.startsWith("/login") ||
    path.startsWith("/signup") ||
    isPublicTabPath(path) ||
    isPublicBlokPath(path) ||
    isPublicBurzaPath(path) ||
    isPublicTournamentPath(path) ||
    isPublicLeaguePath(path)
  );
}

// Prijava or Registracija that comes back to next after logging in ("/login?next=%2Fratings"); "/" needs no next
export function authHref(page: "/login" | "/signup", next: string | null | undefined): string {
  const back = safeNextPath(next);
  return back && back !== "/" ? `${page}?next=${encodeURIComponent(back)}` : page;
}

// two made-up origins: a path stays on whichever one it is read against, while an address of another site, even one of
// these two, leaves at least one of them
const READ_AGAINST = ["https://a.invalid", "https://b.invalid"];

// Where to go after logging in: only a page of this app ("/burza/novi/zamjena"), never another site. The path is read
// the way the browser will read it: it drops tabs and line breaks and reads "\" as "/", so "//evil.example",
// "/\evil.example" and "/<tab>/evil.example" all go to another site.
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/")) return null;
  try {
    return READ_AGAINST.every((origin) => new URL(next, origin).origin === origin) ? next : null;
  } catch {
    return null;
  }
}
