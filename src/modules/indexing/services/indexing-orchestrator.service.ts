import { Injectable } from "@nestjs/common";
import { AppLogger } from "../../logger/app-logger.service.js";
import { InstructionDecoderService } from "../../solana/decoder/instruction-decoder.service.js";
import { CheckpointService } from "./checkpoint.service.js";
import { DecodeService } from "./decode.service.js";
import { PersistService } from "./persist.service.js";
import { SignatureFetchService } from "./signature-fetch.service.js";
import { TransactionFetchService } from "./transaction-fetch.service.js";
import type { IndexingRunSummary } from "../types/indexing.types.js";

@Injectable()
export class IndexingOrchestratorService {
  constructor(
    private readonly checkpointService: CheckpointService,
    private readonly decodeService: DecodeService,
    private readonly instructionDecoderService: InstructionDecoderService,
    private readonly logger: AppLogger,
    private readonly persistService: PersistService,
    private readonly signatureFetchService: SignatureFetchService,
    private readonly transactionFetchService: TransactionFetchService,
  ) {}

  async run(params?: {
    abortSignal?: AbortSignal;
    signatureFrom?: string;
    signatureTo?: string;
    slotFrom?: bigint;
    slotTo?: bigint;
  }): Promise<IndexingRunSummary> {
    if (params?.signatureFrom && params.signatureTo) {
      return this.runForSignatureRange({
        abortSignal: params.abortSignal,
        fromSignature: params.signatureFrom,
        toSignature: params.signatureTo,
      });
    }

    return this.runForSlotRange(params);
  }

  private async runForSignatureRange(params: {
    abortSignal?: AbortSignal;
    fromSignature: string;
    toSignature: string;
  }): Promise<IndexingRunSummary> {
    const programId = await this.instructionDecoderService.getProgramId();
    const summary: IndexingRunSummary = {
      fetchedSignatureCount: 0,
      fromSignature: params.fromSignature,
      persistedTransactionCount: 0,
      skippedMissingTransactionCount: 0,
      toSignature: params.toSignature,
    };

    const signatures = await this.signatureFetchService.fetchBySignatureRange({
      abortSignal: params.abortSignal,
      fromSignature: params.fromSignature,
      toSignature: params.toSignature,
    });
    summary.fetchedSignatureCount = signatures.length;

    this.logger.log(
      {
        fromSignature: params.fromSignature,
        programId,
        signatureCount: signatures.length,
        toSignature: params.toSignature,
      },
      "Processing signature range",
    );

    for (const signature of signatures) {
      if (params.abortSignal?.aborted) {
        break;
      }

      this.logger.log(
        {
          signature: signature.signature,
          slot: signature.slot.toString(),
        },
        "Processing signature-range item",
      );

      const fetchedTransaction = await this.transactionFetchService.fetchBySignature(
        signature,
        params.abortSignal,
      );

      if (!fetchedTransaction) {
        summary.skippedMissingTransactionCount += 1;
        this.logger.warn(
          { signature: signature.signature },
          "Transaction was not found",
        );
        continue;
      }

      const decodedTransaction = await this.decodeService.decode(
        fetchedTransaction,
      );

      await this.persistService.persist(decodedTransaction, {
        lastProcessedSlot: decodedTransaction.slot,
        programId,
      });
      summary.lastProcessedSlot = decodedTransaction.slot;
      summary.persistedTransactionCount += 1;
    }

    this.logger.log(
      {
        fetchedSignatureCount: summary.fetchedSignatureCount,
        fromSignature: summary.fromSignature,
        lastProcessedSlot: summary.lastProcessedSlot?.toString(),
        persistedTransactionCount: summary.persistedTransactionCount,
        skippedMissingTransactionCount: summary.skippedMissingTransactionCount,
        toSignature: summary.toSignature,
      },
      "Completed signature-range indexing run",
    );

    return summary;
  }

  private async runForSlotRange(params?: {
    abortSignal?: AbortSignal;
    slotFrom?: bigint;
    slotTo?: bigint;
  }): Promise<IndexingRunSummary> {
    const programId = await this.instructionDecoderService.getProgramId();
    const range = await this.checkpointService.getRange({
      explicitCurrentSlot: params?.slotTo,
      explicitFromSlot: params?.slotFrom,
      programId,
    });
    const toInclusive =
      range.currentSlot ??
      (await this.signatureFetchService.getCurrentSlot(params?.abortSignal));

    if (range.fromSlot > toInclusive) {
      throw new Error(
        `Invalid slot range: from ${range.fromSlot.toString()} is greater than to ${toInclusive.toString()}`,
      );
    }

    const summary: IndexingRunSummary = {
      fetchedSignatureCount: 0,
      fromSlot: range.fromSlot,
      persistedTransactionCount: 0,
      skippedMissingTransactionCount: 0,
      toSlot: toInclusive,
    };

    const signatures = await this.signatureFetchService.fetchRange({
      abortSignal: params?.abortSignal,
      fromSlot: range.fromSlot,
      fromSlotInclusive: range.fromSlotInclusive,
      toInclusive,
    });
    summary.fetchedSignatureCount = signatures.length;

    this.logger.log(
      {
        fromSlot: range.fromSlot.toString(),
        programId,
        signatureCount: signatures.length,
        toSlot: toInclusive.toString(),
      },
      "Processing slot backfill range",
    );

    for (const signature of signatures) {
      if (params?.abortSignal?.aborted) {
        break;
      }

      this.logger.log(
        {
          signature: signature.signature,
          slot: signature.slot.toString(),
        },
        "Processing backfill signature",
      );

      const fetchedTransaction = await this.transactionFetchService.fetchBySignature(
        signature,
        params?.abortSignal,
      );

      if (!fetchedTransaction) {
        summary.skippedMissingTransactionCount += 1;
        this.logger.warn(
          { signature: signature.signature },
          "Transaction was not found",
        );
        continue;
      }

      const decodedTransaction = await this.decodeService.decode(
        fetchedTransaction,
      );

      await this.persistService.persist(decodedTransaction, {
        lastProcessedSlot: decodedTransaction.slot,
        programId,
      });
      summary.lastProcessedSlot = decodedTransaction.slot;
      summary.persistedTransactionCount += 1;
    }

    this.logger.log(
      {
        fetchedSignatureCount: summary.fetchedSignatureCount,
        fromSlot: range.fromSlot.toString(),
        lastProcessedSlot: summary.lastProcessedSlot?.toString(),
        persistedTransactionCount: summary.persistedTransactionCount,
        skippedMissingTransactionCount: summary.skippedMissingTransactionCount,
        toSlot: toInclusive.toString(),
      },
      "Completed indexing run",
    );

    return summary;
  }

  async runBackfill(params?: {
    abortSignal?: AbortSignal;
    signatureFrom?: string;
    signatureTo?: string;
    slotFrom?: bigint;
    slotTo?: bigint;
  }): Promise<IndexingRunSummary> {
    return this.run(params);
  }
}
