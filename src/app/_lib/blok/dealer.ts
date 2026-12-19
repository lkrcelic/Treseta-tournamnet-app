// Tko miješa (dizajn B): who deals each hand of a Blok partija. Pure: the server, a guest's phone and the screens use
// the same rules.
//
// The four seats are kept as the first side's phone sees the table: 0 Ja (side 1), 1 Lijevi protivnik (side 2),
// 2 Partner (side 1), 3 Desni protivnik (side 2). A viewer on side 2 sees them turned by one seat, so their own team
// is always Ja and Partner (the user, 19.12.: in Ekipe too the seats are Ja · Lijevi · Partner · Desni, seen from the
// phone).
//
// The deal goes round the table: "udesno" (1) from Ja to Desni, Partner, Lijevi; "ulijevo" (-1) the other way. The
// first partija of a serija starts with a random dealer; every next one with the winning team's player who comes next
// in the round after the last hand's dealer (the user, 19.12.).

import type {Side} from "@/app/_lib/game/scoring";

export type Seat = 0 | 1 | 2 | 3;
export type DealDir = 1 | -1;

export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const DEFAULT_DEAL_DIR: DealDir = 1;

export const isSeat = (n: unknown): n is Seat => n === 0 || n === 1 || n === 2 || n === 3;
export const isDealDir = (n: unknown): n is DealDir => n === 1 || n === -1;

// the side a seat plays for
export const seatSide = (s: Seat): Side => (s % 2 === 0 ? 1 : 2);

// who deals after this seat
export const nextDealer = (s: Seat, dir: DealDir): Seat => ((dir === 1 ? s + 3 : s + 1) % 4) as Seat;

export const randomSeat = (random: () => number = Math.random): Seat => Math.min(3, Math.floor(random() * 4)) as Seat;

// The first dealer of a new partija. After a finished partija: going on from its last hand's dealer, the first player of
// the winning side the round comes to. Without one (a new serija, or a partija saved before Tko miješa): random.
export function firstDealer(previous: {lastDealer: Seat | null; winner: Side | null} | null, dir: DealDir, random: () => number = Math.random): Seat {
  if (!previous || previous.lastDealer == null || previous.winner == null) return randomSeat(random);
  const next = nextDealer(previous.lastDealer, dir);
  return seatSide(next) === previous.winner ? next : nextDealer(next, dir);
}

// A seat as this viewer's phone shows it, and back
export const viewerSeat = (s: Seat, viewerSide: Side): Seat => (viewerSide === 1 ? s : (((s + 3) % 4) as Seat));
export const tableSeat = (v: Seat, viewerSide: Side): Seat => (viewerSide === 1 ? v : (((v + 1) % 4) as Seat));

// the seats' names as the viewer sees them
export const SEAT_NAMES: Record<Seat, string> = {0: "Ja", 1: "Lijevi protivnik", 2: "Partner", 3: "Desni protivnik"};
export const SEAT_SHORT: Record<Seat, string> = {0: "Ja", 1: "Lijevi", 2: "Partner", 3: "Desni"};

// "Ja → Desni → Partner → Lijevi": the round from Ja, in the viewer's own seats
export function dealOrder(dir: DealDir): string {
  const order: string[] = [];
  let s: Seat = 0;
  for (let i = 0; i < 4; i++) {
    order.push(SEAT_SHORT[s]);
    s = nextDealer(s, dir);
  }
  return order.join(" → ");
}

export const dealDirLabel = (dir: DealDir) => (dir === 1 ? "Udesno" : "Ulijevo");
