export type AppMode = "api" | "indexer" | "both";

export type ApiConfig = {
  port: number;
};

export type DatabaseConfig = {
  url: string;
};

export type IndexerConfig = {
  batchSize: number;
  signatureFrom?: string;
  signatureTo?: string;
  slotFrom?: bigint;
  slotTo?: bigint;
};

export type SolanaIdlConfig =
  | {
      kind: "account";
      publicKey: string;
    }
  | {
      kind: "file";
      path: string;
    };

export type SolanaConfig = {
  commitment: "confirmed" | "finalized" | "processed";
  idl: SolanaIdlConfig;
  programId?: string;
  rpcUrl: string;
};

export type AppConfig = {
  api: ApiConfig;
  database: DatabaseConfig;
  indexer: IndexerConfig;
  mode: AppMode;
  solana: SolanaConfig;
};
