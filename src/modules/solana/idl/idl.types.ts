import type { BorshCoder, Idl } from "@coral-xyz/anchor";
import type { IdlTypeDef } from "@coral-xyz/anchor/dist/cjs/idl.js";
import type { PublicKey } from "@solana/web3.js";
import type { SolanaIdlConfig } from "../../config/config.types.js";

export type TypeMap = Map<string, IdlTypeDef>;

export type ResolvedIdl = {
  accountDiscriminatorMap: Map<string, string>;
  coder: BorshCoder;
  discriminatorMap: Map<string, string>;
  idl: Idl;
  programId: string;
  programPublicKey: PublicKey;
  source: SolanaIdlConfig;
  typesMap: TypeMap;
};
