import {EMAIL_TAKEN, PlayerCreateValidation} from "@/app/_interfaces/player";
import {z} from "zod";
import {prisma} from "@/app/_lib/prisma";
import {USERNAME_TAKEN} from "@/app/_lib/validation/username";
import {anyCase} from "@/app/_lib/helpers/query/anyCase";

// A taken username or email at sign-up: the route answers 400 with errors as {field: message}.
export class ValidationError extends Error {
  public errors: Record<string, string>;

  constructor(errors: Record<string, string>) {
    super("Validation Error");
    this.name = "ValidationError";
    this.errors = errors;
  }
}

// Prisma only returns a single contraint violation even if there are multiple
export async function validateUniqueConstraintsPlayer(player: z.infer<typeof PlayerCreateValidation>): Promise<void> {
  const data = await prisma.player.findMany({
    where: {
      OR: [{username: anyCase(player.username)}, {email: anyCase(player.email)}],
    },
  });

  if (!data || data.length === 0) return;

  const errors: Record<string, string> = {};
  if (data.find((p) => p.username.toLowerCase() === player.username.toLowerCase()))
    errors["username"] = USERNAME_TAKEN;
  if (data.find((p) => p.email.toLowerCase() === player.email.toLowerCase())) errors["email"] = EMAIL_TAKEN;

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
}
