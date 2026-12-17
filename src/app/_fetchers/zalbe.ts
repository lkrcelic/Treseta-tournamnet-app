import {apiFetch, responseErrorMessage} from "@/app/_fetchers/errorMessage";
import type {AdminComplaintRow, ComplaintRow, ComplaintThread} from "@/app/_interfaces/zalbe";

// Knjiga žalbi's requests (KNJIGA_ZALBI_PLAN.md). A refusal carries its status: 404 is a complaint that isn't there
// (or someone else's).

export class ZalbeError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ZalbeError";
  }
}

async function send<T>(url: string, method: string, body: unknown, fallback: string): Promise<T> {
  const response = await apiFetch(url, {
    method,
    cache: method === "GET" ? "no-store" : undefined,
    headers: body === undefined ? undefined : {"Content-Type": "application/json"},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new ZalbeError(await responseErrorMessage(response, fallback), response.status);
  return (response.status === 204 ? null : await response.json()) as T;
}

export const getMyComplaintsAPI = () => send<ComplaintRow[]>("/api/zalbe", "GET", undefined, "Žalbe se nisu učitale.");
export const createComplaintAPI = (title: string, text: string) => send<{id: number}>("/api/zalbe", "POST", {title, text}, "Žalba nije poslana.");
export const getComplaintAPI = (id: number) => send<ComplaintThread>(`/api/zalbe/${id}`, "GET", undefined, "Žalba se nije učitala.");
export const sendComplaintMessageAPI = (id: number, text: string) => send<null>(`/api/zalbe/${id}/poruke`, "POST", {text}, "Poruka nije poslana.");
export const getAdminComplaintsAPI = () => send<AdminComplaintRow[]>("/api/admin/zalbe", "GET", undefined, "Žalbe se nisu učitale.");
export const resolveComplaintAPI = (id: number) => send<null>(`/api/admin/zalbe/${id}`, "PATCH", {status: "RESOLVED"}, "Žalba nije spremljena.");
