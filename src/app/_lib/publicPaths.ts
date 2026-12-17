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

// Pages that work without logging in (the client's session check doesn't send these to /login): Početna (a guest's,
// "Gost i poziv" G1, G2), Prijava, Registracija, a league's season table, Burza's list and ads, and the tournaments
export function isPublicPagePath(path: string): boolean {
  return (
    path === "/" ||
    path.startsWith("/login") ||
    path.startsWith("/signup") ||
    /^\/league\/(\d+|current)\/standings\/?$/.test(path) ||
    isPublicBurzaPath(path) ||
    isPublicTournamentPath(path)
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
