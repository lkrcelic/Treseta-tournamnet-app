import {z} from "zod";

export const MAX_ROUNDS = 5;
export const MAX_WINDOW = 200;
const id = z.number().int().positive().max(2147483647);

// What an admin has set up on Novo kolo for a league tonight (saved for them on the server). sitting_out is no longer
// read: a Kolo is made of the teams that are here (DECISIONS 146), and the column goes in a later migration.
export const CreateRoundDraftValidation = z.object({
  rounds: z.number().int().min(1).max(MAX_ROUNDS),
  // the pairing needs an even window
  window_size: z.number().int().min(2).max(MAX_WINDOW).refine((n) => n % 2 === 0, "Prozor mora biti paran broj."),
  smoking_on: z.boolean(),
  smoking_tables: z.array(z.number().int().positive().max(MAX_WINDOW)).max(MAX_WINDOW),
  sitting_out: z.array(id).max(5000),
});

// spelled out: without strictNullChecks z.infer makes every field optional
export type CreateRoundDraft = {rounds: number; window_size: number; smoking_on: boolean; smoking_tables: number[]; sitting_out: number[]};
