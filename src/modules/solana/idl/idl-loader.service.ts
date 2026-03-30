import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { Injectable } from "@nestjs/common";
import { BorshCoder, type Idl } from "@coral-xyz/anchor";
import {
  decodeIdlAccount,
  type IdlTypeDef,
} from "@coral-xyz/anchor/dist/cjs/idl.js";
import { PublicKey } from "@solana/web3.js";
import { AppConfigService } from "../../config/app-config.service.js";
import type { SolanaIdlConfig } from "../../config/config.types.js";
import { SolanaRpcService } from "../rpc/solana-rpc.service.js";
import type { ResolvedIdl, TypeMap } from "./idl.types.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseIdlJson = (rawIdl: string, sourceLabel: string): Idl => {
  try {
    const parsed = JSON.parse(rawIdl) as unknown;

    if (!isRecord(parsed)) {
      throw new Error("IDL JSON must be an object");
    }

    return parsed as Idl;
  } catch (error) {
    throw new Error(`Failed to parse IDL JSON from ${sourceLabel}: ${String(error)}`);
  }
};

const buildTypesMap = (types: IdlTypeDef[] = []): TypeMap => {
  const map = new Map<string, IdlTypeDef>();

  for (const type of types) {
    map.set(type.name, type);
  }

  return map;
};

const buildInstructionDiscriminatorMap = (idl: Idl) => {
  const map = new Map<string, string>();

  for (const instruction of idl.instructions ?? []) {
    const discriminator =
      "discriminator" in instruction && Array.isArray(instruction.discriminator)
        ? Buffer.from(instruction.discriminator).toString("hex")
        : createHash("sha256")
            .update(`global:${instruction.name}`)
            .digest("hex")
            .slice(0, 16);

    map.set(discriminator, instruction.name);
  }

  return map;
};

const buildAccountDiscriminatorMap = (idl: Idl) => {
  const map = new Map<string, string>();

  for (const account of idl.accounts ?? []) {
    const hash = createHash("sha256")
      .update(`account:${account.name}`)
      .digest("hex");
    map.set(hash.slice(0, 16), account.name);
  }

  return map;
};

const parseIdlAccountBuffer = (rawAccountData: Buffer, accountAddress: string) => {
  if (rawAccountData.length < 8) {
    throw new Error(`IDL account ${accountAddress} is too small to contain an Anchor IDL`);
  }

  try {
    const idlAccount = decodeIdlAccount(rawAccountData.subarray(8));
    const inflatedIdl = inflateSync(Buffer.from(idlAccount.data));

    return parseIdlJson(inflatedIdl.toString("utf8"), `account ${accountAddress}`);
  } catch (error) {
    throw new Error(`Failed to decode IDL account ${accountAddress}: ${String(error)}`);
  }
};

const resolveProgram = (idl: Idl, configuredProgramId?: string) => {
  const programId = configuredProgramId ?? idl.address;

  if (!programId) {
    throw new Error(
      "Program ID is required. Set PROGRAM_ID or provide an IDL with an address field.",
    );
  }

  return {
    programId,
    programPublicKey: new PublicKey(programId),
  };
};

@Injectable()
export class IdlLoaderService {
  constructor(
    private readonly configService: AppConfigService,
    private readonly solanaRpcService: SolanaRpcService,
  ) {}

  async load(): Promise<ResolvedIdl> {
    const config = this.configService.getSolanaConfig();
    const idl = await this.loadFromSource(config.idl);
    const { programId, programPublicKey } = resolveProgram(idl, config.programId);

    return {
      accountDiscriminatorMap: buildAccountDiscriminatorMap(idl),
      coder: new BorshCoder(idl),
      discriminatorMap: buildInstructionDiscriminatorMap(idl),
      idl,
      programId,
      programPublicKey,
      source: config.idl,
      typesMap: buildTypesMap(idl.types ?? []),
    };
  }

  private async loadFromSource(source: SolanaIdlConfig): Promise<Idl> {
    if (source.kind === "file") {
      const absolutePath = resolve(source.path);
      const rawIdl = await readFile(absolutePath, "utf8").catch((error: unknown) => {
        throw new Error(`Failed to read IDL at ${absolutePath}: ${String(error)}`);
      });

      return parseIdlJson(rawIdl, absolutePath);
    }

    return this.solanaRpcService.withRetry(
      async () => {
        const accountInfo =
          await this.solanaRpcService.getConnection().getAccountInfo(
            new PublicKey(source.publicKey),
            {
              commitment: this.solanaRpcService.getCommitment(),
            },
          );

        if (!accountInfo) {
          throw new Error(`IDL account ${source.publicKey} was not found`);
        }

        return parseIdlAccountBuffer(accountInfo.data, source.publicKey);
      },
      {
        operationName: "getAccountInfo",
      },
    );
  }
}
