import { Injectable } from "@nestjs/common";
import type { Transaction } from "kysely";
import { DatabaseService } from "../../persistence/kysely/database.service.js";
import type { Database } from "../../persistence/db.types.js";
import type {
  CheckpointPayload,
  DecodedTransaction,
  PersistTransactionPayload,
} from "../types/indexing.types.js";

@Injectable()
export class PersistService {
  constructor(private readonly databaseService: DatabaseService) {}

  async persist(
    transaction: DecodedTransaction,
    checkpoint: CheckpointPayload,
  ): Promise<void> {
    const payload = this.mapPayload(transaction);

    await this.databaseService.client.transaction().execute(async (trx) => {
      await this.upsertTransaction(trx, payload);
      await this.replaceInstructions(trx, payload);
      await this.upsertCheckpoint(trx, checkpoint);
    });
  }

  private mapPayload(
    transaction: DecodedTransaction,
  ): PersistTransactionPayload {
    return {
      instructions: transaction.decodedInstructions.map((instruction) => ({
        args: instruction.args,
        instructionIndex: instruction.instructionIndex,
        instructionName: instruction.instructionName,
        txSignature: transaction.signature,
      })),
      transaction: {
        blockTime: transaction.blockTime,
        rawTransaction: transaction.rawTransaction,
        signature: transaction.signature,
        signer: transaction.signer,
        slot: transaction.slot.toString(),
        success: transaction.success,
      },
    };
  }

  private async upsertTransaction(
    trx: Transaction<Database>,
    payload: PersistTransactionPayload,
  ) {
    await trx
      .insertInto("transactions")
      .values(payload.transaction)
      .onConflict((conflict) =>
        conflict.column("signature").doUpdateSet({
          blockTime: payload.transaction.blockTime,
          rawTransaction: payload.transaction.rawTransaction,
          signer: payload.transaction.signer,
          slot: payload.transaction.slot,
          success: payload.transaction.success,
        }),
      )
      .execute();
  }

  private async replaceInstructions(
    trx: Transaction<Database>,
    payload: PersistTransactionPayload,
  ) {
    await trx
      .deleteFrom("decodedInstructions")
      .where("txSignature", "=", payload.transaction.signature)
      .execute();

    if (payload.instructions.length === 0) {
      return;
    }

    await trx
      .insertInto("decodedInstructions")
      .values(payload.instructions)
      .execute();
  }

  private async upsertCheckpoint(
    trx: Transaction<Database>,
    checkpoint: CheckpointPayload,
  ) {
    await trx
      .insertInto("checkpoints")
      .values({
        lastProcessedSlot: checkpoint.lastProcessedSlot.toString(),
        programId: checkpoint.programId,
        updatedAt: new Date(),
      })
      .onConflict((conflict) =>
        conflict.column("programId").doUpdateSet({
          lastProcessedSlot: checkpoint.lastProcessedSlot.toString(),
          updatedAt: new Date(),
        }),
      )
      .execute();
  }
}
