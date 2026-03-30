import type { Commitment, Connection, Finality } from "@solana/web3.js";

export type RpcRetryContext = {
  attempt: number;
  delayMs: number;
  error: unknown;
  operationName: string;
};

export type RpcRetryOptions = {
  abortSignal?: AbortSignal;
  maxAttempts?: number;
  onRetry?: (context: RpcRetryContext) => void;
  operationName?: string;
};

export type SolanaRpcContext = {
  commitment: Commitment;
  connection: Connection;
  rpcUrl: string;
};

export type RpcReadFinality = Finality;
