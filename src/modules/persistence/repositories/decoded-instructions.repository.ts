import { Injectable } from "@nestjs/common";
import type {
  DecodedInstructionRow,
  NewDecodedInstructionRow,
} from "../db.types.js";
import { DatabaseService } from "../kysely/database.service.js";

@Injectable()
export class DecodedInstructionsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findByTransactionSignature(
    txSignature: string,
  ): Promise<DecodedInstructionRow[]> {
    return this.databaseService.client
      .selectFrom("decodedInstructions")
      .selectAll()
      .where("txSignature", "=", txSignature)
      .orderBy("instructionIndex", "asc")
      .execute();
  }

  async findByTransactionSignatures(
    txSignatures: string[],
  ): Promise<DecodedInstructionRow[]> {
    if (txSignatures.length === 0) {
      return [];
    }

    return this.databaseService.client
      .selectFrom("decodedInstructions")
      .selectAll()
      .where("txSignature", "in", txSignatures)
      .orderBy("txSignature", "asc")
      .orderBy("instructionIndex", "asc")
      .execute();
  }

  async replaceForTransaction(
    txSignature: string,
    instructions: NewDecodedInstructionRow[],
  ): Promise<void> {
    await this.databaseService.client.transaction().execute(async (trx) => {
      await trx
        .deleteFrom("decodedInstructions")
        .where("txSignature", "=", txSignature)
        .execute();

      if (instructions.length === 0) {
        return;
      }

      await trx.insertInto("decodedInstructions").values(instructions).execute();
    });
  }
}
