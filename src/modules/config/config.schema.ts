import { resolve } from "node:path";
import { z } from "zod";
import type { AppConfig, AppMode } from "./config.types.js";

const DEFAULT_API_PORT = 3000;
const DEFAULT_INDEXER_BATCH_SIZE = 100;
const DEFAULT_SOLANA_COMMITMENT: AppConfig["solana"]["commitment"] =
  "confirmed";

const parseOptionalBigInt = (value: string | undefined, fieldName: string) => {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();

  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${fieldName} must be a non-negative integer`);
  }

  return BigInt(trimmed);
};

const optionalNonEmptyString = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim().length === 0 ? undefined : value,
  z.string().min(1).optional(),
);

const rawEnvSchema = z
  .object({
    APP_MODE: z.enum(["api", "indexer", "both"]).default("api"),
    DATABASE_URL: z.url("DATABASE_URL must be a valid URL"),
    INDEXER_SIGNATURE_FROM: optionalNonEmptyString,
    INDEXER_SIGNATURE_TO: optionalNonEmptyString,
    INDEXER_SLOT_FROM: optionalNonEmptyString,
    INDEXER_SLOT_TO: optionalNonEmptyString,
    PROGRAM_ID: optionalNonEmptyString,
    SOLANA_IDL_ACCOUNT: optionalNonEmptyString,
    SOLANA_IDL_PATH: optionalNonEmptyString,
    SOLANA_RPC_URL: z.url("SOLANA_RPC_URL must be a valid URL"),
  })
  .superRefine((env, context) => {
    const configuredIdlSources = [
      env.SOLANA_IDL_PATH,
      env.SOLANA_IDL_ACCOUNT,
    ].filter(Boolean);

    if (configuredIdlSources.length !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Configure exactly one of SOLANA_IDL_PATH or SOLANA_IDL_ACCOUNT",
        path: ["SOLANA_IDL_PATH"],
      });
    }

    if (env.APP_MODE === "api") {
      return;
    }

    const hasSignatureFrom = env.INDEXER_SIGNATURE_FROM !== undefined;
    const hasSignatureTo = env.INDEXER_SIGNATURE_TO !== undefined;
    const hasSlotFrom = env.INDEXER_SLOT_FROM !== undefined;
    const hasSlotTo = env.INDEXER_SLOT_TO !== undefined;
    const hasSignatureRange = hasSignatureFrom || hasSignatureTo;
    const hasSlotRange = hasSlotFrom || hasSlotTo;
    const configuredIndexingInputs = [hasSignatureRange, hasSlotRange].filter(
      Boolean,
    ).length;

    if (configuredIndexingInputs !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Configure exactly one indexing input: INDEXER_SIGNATURE_FROM and INDEXER_SIGNATURE_TO, or INDEXER_SLOT_FROM and INDEXER_SLOT_TO",
        path: ["INDEXER_SIGNATURE_FROM"],
      });
    }

    if (hasSignatureRange && (!hasSignatureFrom || !hasSignatureTo)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "INDEXER_SIGNATURE_FROM and INDEXER_SIGNATURE_TO must be set together",
        path: hasSignatureFrom
          ? ["INDEXER_SIGNATURE_TO"]
          : ["INDEXER_SIGNATURE_FROM"],
      });
    }

    if (hasSlotRange && (!hasSlotFrom || !hasSlotTo)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "INDEXER_SLOT_FROM and INDEXER_SLOT_TO must be set together",
        path: hasSlotFrom ? ["INDEXER_SLOT_TO"] : ["INDEXER_SLOT_FROM"],
      });
    }
  });

export const loadAppConfig = (
  source: NodeJS.ProcessEnv = process.env,
): AppConfig => {
  const envParsed = rawEnvSchema.safeParse(source);

  if (!envParsed.success) {
    throw new Error(
      `Invalid environment:\n${envParsed.error.issues
        .map((issue) => `- ${issue.path.join(".") || "env"}: ${issue.message}`)
        .join("\n")}`,
    );
  }

  const env = envParsed.data;
  const mode = env.APP_MODE as AppMode;
  const slotFrom = parseOptionalBigInt(
    env.INDEXER_SLOT_FROM,
    "INDEXER_SLOT_FROM",
  );
  const slotTo = parseOptionalBigInt(env.INDEXER_SLOT_TO, "INDEXER_SLOT_TO");

  if (slotFrom !== undefined && slotTo !== undefined && slotFrom > slotTo) {
    throw new Error(
      "INDEXER_SLOT_FROM must be less than or equal to INDEXER_SLOT_TO",
    );
  }

  return {
    api: {
      port: DEFAULT_API_PORT,
    },
    database: {
      url: env.DATABASE_URL,
    },
    indexer: {
      batchSize: DEFAULT_INDEXER_BATCH_SIZE,
      signatureFrom: env.INDEXER_SIGNATURE_FROM,
      signatureTo: env.INDEXER_SIGNATURE_TO,
      slotFrom,
      slotTo,
    },
    mode,
    solana: {
      commitment: DEFAULT_SOLANA_COMMITMENT,
      idl:
        env.SOLANA_IDL_PATH !== undefined
          ? {
              kind: "file",
              path: resolve(env.SOLANA_IDL_PATH),
            }
          : {
              kind: "account",
              publicKey: env.SOLANA_IDL_ACCOUNT!,
            },
      programId: env.PROGRAM_ID,
      rpcUrl: env.SOLANA_RPC_URL,
    },
  };
};
