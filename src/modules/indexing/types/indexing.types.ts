import type { VersionedTransactionResponse } from "@solana/web3.js";
import type { DecodedInstruction } from "../../solana/decoder/instruction-decoder.service.js";

export type FetchedSignature = {
  signature: string;
  slot: bigint;
};

export type FetchedTransaction = {
  response: VersionedTransactionResponse;
  signature: string;
  slot: bigint;
};

export type DecodedTransaction = {
  blockTime: Date | null;
  decodedInstructions: DecodedInstruction[];
  rawTransaction: VersionedTransactionResponse;
  signature: string;
  signer: string;
  slot: bigint;
  success: boolean;
};

export type PersistTransactionPayload = {
  instructions: Array<{
    args: unknown;
    instructionIndex: number;
    instructionName: string;
    txSignature: string;
  }>;
  transaction: {
    blockTime: Date | null;
    rawTransaction: unknown;
    signature: string;
    signer: string;
    slot: string;
    success: boolean;
  };
};

export type CheckpointPayload = {
  lastProcessedSlot: bigint;
  programId: string;
};

export type IndexingRange = {
  currentSlot?: bigint;
  fromSlot: bigint;
  fromSlotInclusive: boolean;
};

export type IndexingRunSummary = {
  fetchedSignatureCount: number;
  fromSignature?: string;
  fromSlot?: bigint;
  lastProcessedSlot?: bigint;
  persistedTransactionCount: number;
  skippedMissingTransactionCount: number;
  toSignature?: string;
  toSlot?: bigint;
};
