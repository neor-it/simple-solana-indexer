import { Kysely, sql } from "kysely";
import type { Database } from "../db.types.js";

export const up = async (db: Kysely<Database>) => {
  await db.schema
    .createTable("transactions")
    .ifNotExists()
    .addColumn("signature", "text", (column) => column.primaryKey())
    .addColumn("slot", "bigint", (column) => column.notNull())
    .addColumn("signer", "varchar(44)", (column) => column.notNull())
    .addColumn("success", "boolean", (column) => column.notNull())
    .addColumn("blockTime", "timestamptz")
    .addColumn("rawTransaction", "jsonb", (column) => column.notNull())
    .execute();

  await db.schema
    .createTable("decodedInstructions")
    .ifNotExists()
    .addColumn("id", "bigserial", (column) => column.primaryKey())
    .addColumn("txSignature", "text", (column) =>
      column
        .notNull()
        .references("transactions.signature")
        .onDelete("cascade"),
    )
    .addColumn("instructionName", "text", (column) => column.notNull())
    .addColumn("instructionIndex", "integer", (column) => column.notNull())
    .addColumn("args", "jsonb", (column) => column.notNull())
    .execute();

  await db.schema
    .createIndex("decoded_instructions_tx_signature_instruction_index_idx")
    .ifNotExists()
    .on("decodedInstructions")
    .columns(["txSignature", "instructionIndex"])
    .unique()
    .execute();

  await db.schema
    .createIndex("decoded_instructions_instruction_name_idx")
    .ifNotExists()
    .on("decodedInstructions")
    .column("instructionName")
    .execute();

  await db.schema
    .createTable("checkpoints")
    .ifNotExists()
    .addColumn("programId", "varchar(44)", (column) => column.primaryKey())
    .addColumn("lastProcessedSlot", "bigint", (column) => column.notNull())
    .addColumn("updatedAt", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();
};

export const down = async (db: Kysely<Database>) => {
  await db.schema.dropTable("checkpoints").ifExists().execute();
  await db.schema.dropTable("decodedInstructions").ifExists().execute();
  await db.schema.dropTable("transactions").ifExists().execute();
};
