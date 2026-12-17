import {z} from "zod";
import {TEXT_MAX, TEXT_MISSING, TEXT_TOO_LONG, TITLE_MAX, TITLE_MISSING, TITLE_TOO_LONG} from "@/app/_lib/zalbe/rules";

// Knjiga žalbi's requests and answers (KNJIGA_ZALBI_PLAN.md)

const text = z.string().trim().min(1, TEXT_MISSING).max(TEXT_MAX, TEXT_TOO_LONG);
export const NewComplaintRequest = z.object({title: z.string().trim().min(1, TITLE_MISSING).max(TITLE_MAX, TITLE_TOO_LONG), text});
export const ComplaintMessageRequest = z.object({text});
export const ComplaintStatusRequest = z.object({status: z.literal("RESOLVED")});

export function parseNewComplaint(raw: unknown): {title: string; text: string} {
  const {title, text} = NewComplaintRequest.parse(raw);
  return {title: title as string, text: text as string};
}
export const parseComplaintMessage = (raw: unknown) => ComplaintMessageRequest.parse(raw).text;
export const parseComplaintStatus = (raw: unknown) => ComplaintStatusRequest.parse(raw).status;

// a row of Moje žalbe and the admin's list (the admin's also has the player and how many of their messages wait)
export type ComplaintRow = {
  id: number;
  title: string;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  lastMessageAt: string;
  lastFromAdmin: boolean;
  playerReadAt: string;
  resolvedAt: string | null;
};

export type AdminComplaintRow = ComplaintRow & {player: {id: number; name: string; photoUrl: string | null}; waiting: number};

export type ComplaintMessageView = {id: number; fromAdmin: boolean; text: string; createdAt: string};

// a complaint with its messages, oldest first; mine: the viewer wrote it (the player's view), else the admin's
export type ComplaintThread = ComplaintRow & {
  mine: boolean;
  player: {id: number; name: string; photoUrl: string | null; teams: string[]};
  messages: ComplaintMessageView[];
};
