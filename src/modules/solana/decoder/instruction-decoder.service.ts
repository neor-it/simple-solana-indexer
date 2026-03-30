import { Injectable } from "@nestjs/common";
import bs58 from "bs58";
import {
  type CompiledInnerInstruction,
  MessageV0,
  PublicKey,
  type VersionedTransactionResponse,
} from "@solana/web3.js";
import { IdlLoaderService } from "../idl/idl-loader.service.js";
import type { ResolvedIdl } from "../idl/idl.types.js";

export type DecodedInstruction = {
  args: unknown;
  instructionIndex: number;
  instructionName: string;
};

type CompiledInstructionLike = {
  data: string | Uint8Array;
  programIdIndex: number;
};

const decodeInstructionData = (data: string | Uint8Array) =>
  typeof data === "string" ? Buffer.from(bs58.decode(data)) : Buffer.from(data);

const stringifyKey = (value: PublicKey | string) =>
  typeof value === "string" ? value : value.toBase58();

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

const extractProgramInstructions = (
  response: VersionedTransactionResponse,
  programId: string,
) => {
  const accountKeys = getAccountKeys(response);
  const topLevel = response.transaction.message.compiledInstructions.map(
    (instruction, instructionIndex) => ({
      instruction: instruction as unknown as CompiledInstructionLike,
      instructionIndex,
    }),
  );
  const inner =
    response.meta?.innerInstructions?.flatMap((group: CompiledInnerInstruction) =>
      group.instructions.map((instruction, innerIndex) => ({
        instruction: instruction as unknown as CompiledInstructionLike,
        instructionIndex: group.index * 1_000 + innerIndex,
      })),
    ) ?? [];

  return [...topLevel, ...inner].filter(
    ({ instruction }) => accountKeys[instruction.programIdIndex] === programId,
  );
};

@Injectable()
export class InstructionDecoderService {
  private resolvedIdlPromise?: Promise<ResolvedIdl>;

  constructor(private readonly idlLoaderService: IdlLoaderService) {}

  async getResolvedIdl(): Promise<ResolvedIdl> {
    if (!this.resolvedIdlPromise) {
      this.resolvedIdlPromise = this.idlLoaderService.load();
    }

    return this.resolvedIdlPromise;
  }

  async decodeTransaction(
    response: VersionedTransactionResponse,
  ): Promise<DecodedInstruction[]> {
    const resolvedIdl = await this.getResolvedIdl();
    const decodedInstructions: DecodedInstruction[] = [];

    for (const { instruction, instructionIndex } of extractProgramInstructions(
      response,
      resolvedIdl.programId,
    )) {
      const buffer = decodeInstructionData(instruction.data);
      const discriminator = buffer.subarray(0, 8).toString("hex");

      if (!resolvedIdl.discriminatorMap.has(discriminator)) {
        continue;
      }

      const decoded = resolvedIdl.coder.instruction.decode(buffer);

      if (!decoded) {
        continue;
      }

      decodedInstructions.push({
        args: decoded.data,
        instructionIndex,
        instructionName: decoded.name,
      });
    }

    return decodedInstructions;
  }

  async getProgramId(): Promise<string> {
    return (await this.getResolvedIdl()).programId;
  }

  async getProgramPublicKey(): Promise<PublicKey> {
    return (await this.getResolvedIdl()).programPublicKey;
  }

  async getIdlSource() {
    return (await this.getResolvedIdl()).source;
  }

  getSigner(response: VersionedTransactionResponse): string {
    const signer = response.transaction.message.staticAccountKeys[0];

    if (!signer) {
      throw new Error("Transaction has no signer");
    }

    return stringifyKey(signer);
  }
}
