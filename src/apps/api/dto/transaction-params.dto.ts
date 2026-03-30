import { z } from "zod";

export const transactionParamsSchema = z.object({
  signature: z.string().trim().min(1, "signature is required"),
});

export type TransactionParamsDto = z.infer<typeof transactionParamsSchema>;
