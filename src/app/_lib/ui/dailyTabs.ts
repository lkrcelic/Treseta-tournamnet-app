// The tabs of a league's Dnevni poredak: Ukupni poredak first, always there (anyone, also a player who isn't in the
// league, reads the season table from a night it opened), then the night's table (Tablica okupljanja) and one tab a
// Kolo. Framework free so it can be unit tested; the daily-standings page draws it.

// the season table's tab; the night's table is 0 and a Kolo's tab is its number
export const OVERALL_TAB = -1;

export type DailyTab = {key: number; label: string; live?: boolean};

export function dailyTabs(roundNumbers: number[], live: (n: number) => boolean): DailyTab[] {
  return [
    {key: OVERALL_TAB, label: "Ukupni poredak"},
    {key: 0, label: "Tablica okupljanja"},
    ...roundNumbers.map((n) => ({key: n, label: `Kolo ${n}`, live: live(n)})),
  ];
}

// the tab in the address: ?tab=ukupni for the season table, ?round=N for a Kolo, otherwise the night's table
export function dailyTabFromQuery(query: {tab: string | null; round: string | null}): number {
  if (query.tab === "ukupni") return OVERALL_TAB;
  const n = Number(query.round);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

// what goes into the address for a tab, after ?date= ("" for the night's table)
export function dailyTabQuery(tab: number): string {
  if (tab === OVERALL_TAB) return "&tab=ukupni";
  return tab > 0 ? `&round=${tab}` : "";
}

// the name a page opened from a tab shows on its back pill
export function dailyTabBackLabel(tab: number): string {
  if (tab === OVERALL_TAB) return "Ukupni poredak";
  return tab > 0 ? `Kolo ${tab}` : "Dnevni poredak";
}

// The computer opens on the Kolo being played, unless the address names a tab (Ukupni poredak or a Kolo, e.g. back from
// a table's scorepad) or a team to show on the night's table: then that stays open
export function dailyTabFixed(tab: number, highlightTeamId: number | null): boolean {
  return tab !== 0 || highlightTeamId != null;
}

// The tab another date opens on (the date arrows): Ukupni poredak stays, showing the season table as it was after that
// night; a Kolo's tab goes back to the night's table, as that night's Kolos are others
export function dailyTabOnDate(tab: number): number {
  return tab === OVERALL_TAB ? OVERALL_TAB : 0;
}
