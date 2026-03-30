import { z } from "zod";
import type { ListTransactionsDto } from "../../../modules/transactions/dto/transaction.dto.js";

const optionalTrimmedString = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim().length === 0 ? undefined : value,
  z.string().trim().min(1).optional(),
);

export const listTransactionsRequestSchema = z.object({
  cursorSignature: optionalTrimmedString,
  cursorSlot: optionalTrimmedString,
  instructionName: optionalTrimmedString,
  limit: z.coerce.number().int().min(1).max(100).default(50),
  signer: optionalTrimmedString,
}).superRefine((value, context) => {
  const hasCursorSignature = value.cursorSignature !== undefined;
  const hasCursorSlot = value.cursorSlot !== undefined;

  if (hasCursorSignature !== hasCursorSlot) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "cursorSignature and cursorSlot must be provided together",
      path: hasCursorSignature ? ["cursorSlot"] : ["cursorSignature"],
    });
  }
});

export type ListTransactionsRequestDto = z.infer<
  typeof listTransactionsRequestSchema
>;

export const toListTransactionsParams = (
  value: ListTransactionsRequestDto,
): ListTransactionsDto => ({
  cursor:
    value.cursorSignature !== undefined && value.cursorSlot !== undefined
      ? {
          signature: value.cursorSignature,
          slot: value.cursorSlot,
        }
      : undefined,
  instructionName: value.instructionName,
  limit: value.limit,
  signer: value.signer,
});
