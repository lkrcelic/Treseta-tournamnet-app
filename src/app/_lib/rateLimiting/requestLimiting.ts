import {NextRequest} from "next/server";

export const MAX_REQUESTS = 1000;
export const TIME_WINDOW = 1 * 60 * 1000; // minute * seconds * miliseconds

// The window starts at a client's first request and does not move with later ones,
// so steady traffic under the limit never adds up to a block (#4)
const rateLimitStore = new Map<string, {count: number; windowStart: number}>();

type RequestLike = {ip?: string; headers: {get(name: string): string | null}};

// Without an address (next dev/start with no proxy) every client shares "anonymous";
// on Vercel request.ip is always set
export function apiRequestKey(request: RequestLike): string {
  return request.ip || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "anonymous";
}

// Counts one request of `key` at `now`; false when the client has used up its window
export function countApiRequest(key: string, now: number = Date.now()): boolean {
  if (rateLimitStore.size >= 1000) {
    // drop finished windows so the in-memory store doesn't grow forever
    rateLimitStore.forEach((entry, storedKey) => {
      if (now - entry.windowStart > TIME_WINDOW) rateLimitStore.delete(storedKey);
    });
  }

  const entry = rateLimitStore.get(key);
  if (!entry || now - entry.windowStart > TIME_WINDOW) {
    rateLimitStore.set(key, {count: 1, windowStart: now});
    return true;
  }

  if (entry.count >= MAX_REQUESTS) return false;
  entry.count++;
  return true;
}

export function trackedApiClients(): number {
  return rateLimitStore.size;
}

export async function isApiLimited(request: NextRequest): Promise<boolean> {
  return !countApiRequest(apiRequestKey(request));
}
