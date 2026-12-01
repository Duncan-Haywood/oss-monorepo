// The schema a customer's accept or decline is validated against (worker: routes/public.ts). Kept
// apart from customer-link.ts so the customer's page, which imports that file for the acceptance
// arithmetic, does not download zod.
import { z } from "zod";
import { MAX_RESPONSE_NOTE } from "./customer-link";

const name = z.string().trim().min(1, "Type your name").max(120);
const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .transform((s) => s || null)
  .pipe(z.email("That email address does not look right").nullable())
  .nullable()
  .default(null);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s || null)
    .nullable()
    .default(null);

export const customerResponseSchema = z.discriminatedUnion("decision", [
  z
    .object({
      decision: z.literal("accept"),
      name,
      email: optionalEmail,
      poNumber: optionalText(80),
      /** The lines ordered and the break of each; lines left out are not ordered. */
      choices: z
        .array(
          z
            .object({
              lineId: z.string().min(1).max(64),
              quantity: z.number().int().min(1).max(10_000_000),
            })
            .strict(),
        )
        .min(1, "Pick a quantity for at least one part")
        .max(200),
      note: optionalText(MAX_RESPONSE_NOTE),
    })
    .strict(),
  z
    .object({
      decision: z.literal("decline"),
      name,
      email: optionalEmail,
      note: optionalText(MAX_RESPONSE_NOTE),
    })
    .strict(),
]);
export type CustomerResponseInput = z.infer<typeof customerResponseSchema>;
