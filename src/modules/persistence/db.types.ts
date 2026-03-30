import type {
  ColumnType,
  Generated,
  Insertable,
  Selectable,
  Updateable,
} from "kysely";

export type TimestampColumn = ColumnType<Date, Date | string, Date | string>;

export interface TransactionsTable {
  blockTime: TimestampColumn | null;
  rawTransaction: unknown;
  signature: string;
  signer: string;
  slot: string;
  success: boolean;
}

export interface DecodedInstructionsTable {
  args: unknown;
  id: Generated<string>;
  instructionIndex: number;
  instructionName: string;
  txSignature: string;
}

export interface CheckpointsTable {
  lastProcessedSlot: string;
  programId: string;
  updatedAt: TimestampColumn;
}

export interface Database {
  checkpoints: CheckpointsTable;
  decodedInstructions: DecodedInstructionsTable;
  transactions: TransactionsTable;
}

export type TransactionRow = Selectable<TransactionsTable>;
export type NewTransactionRow = Insertable<TransactionsTable>;
export type TransactionUpdate = Updateable<TransactionsTable>;

export type DecodedInstructionRow = Selectable<DecodedInstructionsTable>;
export type NewDecodedInstructionRow = Insertable<DecodedInstructionsTable>;

export type CheckpointRow = Selectable<CheckpointsTable>;
export type NewCheckpointRow = Insertable<CheckpointsTable>;
export type CheckpointUpdate = Updateable<CheckpointsTable>;
