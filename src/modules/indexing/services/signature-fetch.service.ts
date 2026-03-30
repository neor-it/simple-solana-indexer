import { Injectable } from "@nestjs/common";
import {
  type CompiledInnerInstruction,
  MessageV0,
  type SignaturesForAddressOptions,
  type VersionedTransactionResponse,
} from "@solana/web3.js";
import { AppConfigService } from "../../config/app-config.service.js";
import { InstructionDecoderService } from "../../solana/decoder/instruction-decoder.service.js";
import { SolanaRpcService } from "../../solana/rpc/solana-rpc.service.js";
import type { FetchedSignature } from "../types/indexing.types.js";

type CompiledInstructionLike = {
  programIdIndex: number;
};

const getAccountKeys = (response: VersionedTransactionResponse): string[] => {
  const message = response.transaction.message;

  if (message instanceof MessageV0) {
    const loadedWritable = response.meta?.loadedAddresses?.writable ?? [];
    const loadedReadonly = response.meta?.loadedAddresses?.readonly ?? [];

    return [
      ...message.staticAccountKeys.map((key) => key.toBase58()),
      ...loadedWritable.map((key) => key.toBase58()),
      ...loadedReadonly.map((key) => key.toBase58()),
    ];
  }

  return message.accountKeys.map((key) => key.toBase58());
};

const hasProgramInstruction = (
  response: VersionedTransactionResponse,
  programId: string,
): boolean => {
  const accountKeys = getAccountKeys(response);
  const topLevel = response.transaction.message.compiledInstructions.some(
    (instruction) =>
      accountKeys[
        (instruction as unknown as CompiledInstructionLike).programIdIndex
      ] === programId,
  );

  if (topLevel) {
    return true;
  }

  return (
    response.meta?.innerInstructions?.some((group: CompiledInnerInstruction) =>
      group.instructions.some(
        (instruction) =>
          accountKeys[
            (instruction as unknown as CompiledInstructionLike).programIdIndex
          ] === programId,
      ),
    ) ?? false
  );
};

@Injectable()
export class SignatureFetchService {
  constructor(
    private readonly configService: AppConfigService,
    private readonly instructionDecoderService: InstructionDecoderService,
    private readonly solanaRpcService: SolanaRpcService,
  ) {}

  async getCurrentSlot(abortSignal?: AbortSignal): Promise<bigint> {
    const slot = await this.solanaRpcService.withRetry(
      () =>
        this.solanaRpcService.getConnection().getSlot({
          commitment: this.solanaRpcService.getCommitment(),
        }),
      {
        abortSignal,
        operationName: "getSlot",
      },
    );

    return BigInt(slot);
  }

  async fetchRange(params: {
    abortSignal?: AbortSignal;
    fromSlot: bigint;
    fromSlotInclusive: boolean;
    toInclusive: bigint;
  }): Promise<FetchedSignature[]> {
    const batchSize = this.configService.getIndexerConfig().batchSize;
    const programPublicKey = await this.instructionDecoderService.getProgramPublicKey();
    const signatures: FetchedSignature[] = [];
    let before: string | undefined;

    while (true) {
      const options: SignaturesForAddressOptions = {
        limit: batchSize,
      };

      if (before !== undefined) {
        options.before = before;
      }

      const page = await this.solanaRpcService.withRetry(
        () =>
          this.solanaRpcService
            .getConnection()
            .getSignaturesForAddress(
              programPublicKey,
              options,
              this.solanaRpcService.getReadFinality(),
            ),
        {
          abortSignal: params.abortSignal,
          operationName: "getSignaturesForAddress",
        },
      );

      if (page.length === 0) {
        break;
      }

      const matchingPage = page
        .map((record) => ({
          signature: record.signature,
          slot: BigInt(record.slot),
        }))
        .filter(
          (record) =>
            (params.fromSlotInclusive
              ? record.slot >= params.fromSlot
              : record.slot > params.fromSlot) &&
            record.slot <= params.toInclusive,
        );

      signatures.push(...matchingPage);

      const oldestRecord = page[page.length - 1];
      const oldestSlot = BigInt(oldestRecord.slot);

      if (
        oldestSlot < params.fromSlot ||
        (!params.fromSlotInclusive && oldestSlot === params.fromSlot)
      ) {
        break;
      }

      before = oldestRecord.signature;
    }

    return signatures.reverse();
  }

  async fetchBySignatureRange(params: {
    abortSignal?: AbortSignal;
    fromSignature: string;
    toSignature: string;
  }): Promise<FetchedSignature[]> {
    const batchSize = this.configService.getIndexerConfig().batchSize;
    const programPublicKey = await this.instructionDecoderService.getProgramPublicKey();
    const signatures: FetchedSignature[] = [];
    let before = params.toSignature;

    while (true) {
      const page = await this.solanaRpcService.withRetry(
        () =>
          this.solanaRpcService.getConnection().getSignaturesForAddress(
            programPublicKey,
            {
              before,
              limit: batchSize,
              until: params.fromSignature,
            },
            this.solanaRpcService.getReadFinality(),
          ),
        {
          abortSignal: params.abortSignal,
          operationName: "getSignaturesForAddress",
        },
      );

      if (page.length === 0) {
        break;
      }

      signatures.push(
        ...page.map((record) => ({
          signature: record.signature,
          slot: BigInt(record.slot),
        })),
      );

      if (page.length < batchSize) {
        break;
      }

      before = page[page.length - 1]?.signature;

      if (before === undefined) {
        break;
      }
    }

    const rangeSignatures = signatures.reverse();
    const boundaries = await this.fetchRangeBoundaries(params);
    const seenSignatures = new Set<string>();
    const signaturesWithBoundaries: FetchedSignature[] = [];

    for (const signature of [
      boundaries.fromSignature,
      ...rangeSignatures,
      boundaries.toSignature,
    ]) {
      if (signature === undefined || seenSignatures.has(signature.signature)) {
        continue;
      }

      seenSignatures.add(signature.signature);
      signaturesWithBoundaries.push(signature);
    }

    return signaturesWithBoundaries;
  }

  private async fetchRangeBoundaries(params: {
    abortSignal?: AbortSignal;
    fromSignature: string;
    toSignature: string;
  }): Promise<{
    fromSignature?: FetchedSignature;
    toSignature?: FetchedSignature;
  }> {
    const [fromSignature, toSignature] = await Promise.all([
      this.fetchSingleSignature(params.fromSignature, params.abortSignal),
      params.fromSignature === params.toSignature
        ? Promise.resolve(undefined)
        : this.fetchSingleSignature(params.toSignature, params.abortSignal),
    ]);

    return {
      fromSignature,
      toSignature: toSignature ?? fromSignature,
    };
  }

  private async fetchSingleSignature(
    signature: string,
    abortSignal?: AbortSignal,
  ): Promise<FetchedSignature | undefined> {
    const programId = await this.instructionDecoderService.getProgramId();
    const response = await this.solanaRpcService.withRetry(
      () =>
        this.solanaRpcService.getConnection().getTransaction(signature, {
          commitment: this.solanaRpcService.getReadFinality(),
          maxSupportedTransactionVersion: 0,
        }),
      {
        abortSignal,
        operationName: "getTransaction",
      },
    );

    if (response === null || !hasProgramInstruction(response, programId)) {
      return undefined;
    }

    return {
      signature,
      slot: BigInt(response.slot),
    };
  }
}
