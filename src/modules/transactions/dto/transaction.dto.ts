export type DecodedInstructionDto = {
  args: unknown;
  instructionIndex: number;
  instructionName: string;
};

export type TransactionDto = {
  blockTime: string | null;
  decodedInstructions: DecodedInstructionDto[];
  rawTransaction: unknown;
  signature: string;
  signer: string;
  slot: string;
  success: boolean;
};

export type TransactionsCursorDto = {
  signature: string;
  slot: string;
};

export type ListTransactionsDto = {
  cursor?: TransactionsCursorDto;
  instructionName?: string;
  limit: number;
  signer?: string;
};

export type TransactionsPageDto = {
  items: TransactionDto[];
  nextCursor: TransactionsCursorDto | null;
};
