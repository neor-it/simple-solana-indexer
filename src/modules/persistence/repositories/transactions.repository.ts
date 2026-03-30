import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import type { NewTransactionRow, TransactionRow } from "../db.types.js";
import { DatabaseService } from "../kysely/database.service.js";

export type ListTransactionsParams = {
  cursor?: {
    signature: string;
    slot: string;
  };
  instructionName?: string;
  limit: number;
  signer?: string;
};

@Injectable()
export class TransactionsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findBySignature(signature: string): Promise<TransactionRow | undefined> {
    return this.databaseService.client
      .selectFrom("transactions")
      .selectAll()
      .where("signature", "=", signature)
      .executeTakeFirst();
  }

  async listRecent(limit: number): Promise<TransactionRow[]> {
    return this.databaseService.client
      .selectFrom("transactions")
      .selectAll()
      .orderBy(sql`cast(${sql.ref("slot")} as numeric)`, "desc")
      .orderBy("signature", "desc")
      .limit(limit)
      .execute();
  }

  async list(params: ListTransactionsParams): Promise<TransactionRow[]> {
    return this.databaseService.client
      .selectFrom("transactions")
      .selectAll()
      .where(({ and, exists, eb }) => {
        const conditions = [];

        if (params.signer !== undefined) {
          conditions.push(eb("signer", "=", params.signer));
        }

        if (params.instructionName !== undefined) {
          conditions.push(
            exists(
              this.databaseService.client
                .selectFrom("decodedInstructions")
                .select(sql`1`.as("one"))
                .whereRef(
                  "decodedInstructions.txSignature",
                  "=",
                  eb.ref("transactions.signature"),
                )
                .where("decodedInstructions.instructionName", "=", params.instructionName),
            ),
          );
        }

        if (params.cursor !== undefined) {
          conditions.push(
            sql<boolean>`(
              cast(${sql.ref("transactions.slot")} as numeric) < cast(${params.cursor.slot} as numeric)
              or (
                cast(${sql.ref("transactions.slot")} as numeric) = cast(${params.cursor.slot} as numeric)
                and ${sql.ref("transactions.signature")} < ${params.cursor.signature}
              )
            )`,
          );
        }

        return conditions.length > 0 ? and(conditions) : eb.val(true);
      })
      .orderBy(sql`cast(${sql.ref("transactions.slot")} as numeric)`, "desc")
      .orderBy("signature", "desc")
      .limit(params.limit)
      .execute();
  }

  async upsert(transaction: NewTransactionRow): Promise<void> {
    await this.databaseService.client
      .insertInto("transactions")
      .values(transaction)
      .onConflict((conflict) =>
        conflict.column("signature").doUpdateSet({
          blockTime: transaction.blockTime ?? null,
          rawTransaction: transaction.rawTransaction,
          signer: transaction.signer,
          slot: transaction.slot,
          success: transaction.success,
        }),
      )
      .execute();
  }

  async healthcheck(): Promise<void> {
    await sql`select 1`.execute(this.databaseService.client);
  }
}
