import { Injectable } from "@nestjs/common";
import type { DecodedInstructionRow, TransactionRow } from "../../persistence/db.types.js";
import { DecodedInstructionsRepository } from "../../persistence/repositories/decoded-instructions.repository.js";
import {
  TransactionsRepository,
  type ListTransactionsParams,
} from "../../persistence/repositories/transactions.repository.js";
import type {
  DecodedInstructionDto,
  ListTransactionsDto,
  TransactionDto,
  TransactionsPageDto,
} from "../dto/transaction.dto.js";

@Injectable()
export class TransactionsReadService {
  constructor(
    private readonly decodedInstructionsRepository: DecodedInstructionsRepository,
    private readonly transactionsRepository: TransactionsRepository,
  ) {}

  async getBySignature(signature: string): Promise<TransactionDto | null> {
    const transaction = await this.transactionsRepository.findBySignature(signature);

    if (transaction === undefined) {
      return null;
    }

    const instructions =
      await this.decodedInstructionsRepository.findByTransactionSignature(signature);

    return this.mapTransaction(transaction, instructions);
  }

  async list(params: ListTransactionsDto): Promise<TransactionsPageDto> {
    const rows = await this.transactionsRepository.list({
      ...params,
      limit: params.limit + 1,
    });
    const hasMore = rows.length > params.limit;
    const pageRows = hasMore ? rows.slice(0, params.limit) : rows;
    const instructionsBySignature = await this.getInstructionsBySignature(pageRows);
    const items = pageRows.map((row) =>
      this.mapTransaction(row, instructionsBySignature.get(row.signature) ?? []),
    );
    const lastRow = pageRows.at(-1);

    return {
      items,
      nextCursor:
        hasMore && lastRow !== undefined
          ? {
              signature: lastRow.signature,
              slot: lastRow.slot,
            }
          : null,
    };
  }

  private async getInstructionsBySignature(
    rows: TransactionRow[],
  ): Promise<Map<string, DecodedInstructionDto[]>> {
    const instructions = await this.decodedInstructionsRepository.findByTransactionSignatures(
      rows.map((row) => row.signature),
    );
    const instructionsBySignature = new Map<string, DecodedInstructionDto[]>();

    for (const instruction of instructions) {
      const current = instructionsBySignature.get(instruction.txSignature) ?? [];
      current.push(this.mapInstruction(instruction));
      instructionsBySignature.set(instruction.txSignature, current);
    }

    return instructionsBySignature;
  }

  private mapInstruction(instruction: DecodedInstructionRow): DecodedInstructionDto {
    return {
      args: instruction.args,
      instructionIndex: instruction.instructionIndex,
      instructionName: instruction.instructionName,
    };
  }

  private mapTransaction(
    transaction: TransactionRow,
    instructions: DecodedInstructionDto[],
  ): TransactionDto {
    return {
      blockTime: transaction.blockTime?.toISOString() ?? null,
      decodedInstructions: instructions,
      rawTransaction: transaction.rawTransaction,
      signature: transaction.signature,
      signer: transaction.signer,
      slot: transaction.slot,
      success: transaction.success,
    };
  }
}
