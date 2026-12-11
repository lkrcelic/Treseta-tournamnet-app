import {z} from "zod";

export const MAX_ROUNDS = 5;
export const MAX_WINDOW = 200;
// What an admin has set up on Novo kolo for a league tonight (saved for them on the server). Who plays isn't in it: a
// Kolo is made of the teams that are here (DECISIONS 146). A page loaded before DECISIONS 151 still sends sitting_out;
// z.object drops it.
export const CreateRoundDraftValidation = z.object({
  rounds: z.number().int().min(1).max(MAX_ROUNDS),
  // the pairing needs an even window
  window_size: z.number().int().min(2).max(MAX_WINDOW).refine((n) => n % 2 === 0, "Prozor mora biti paran broj."),
  smoking_on: z.boolean(),
  smoking_tables: z.array(z.number().int().positive().max(MAX_WINDOW)).max(MAX_WINDOW),
});

// spelled out: without strictNullChecks z.infer makes every field optional
export type CreateRoundDraft = {rounds: number; window_size: number; smoking_on: boolean; smoking_tables: number[]};
