import { Injectable } from "@nestjs/common";
import { Connection, type Commitment, type Finality } from "@solana/web3.js";
import { AppConfigService } from "../../config/app-config.service.js";
import { AppLogger } from "../../logger/app-logger.service.js";
import type { RpcRetryOptions, SolanaRpcContext } from "./rpc.types.js";

const RETRY_BASE_DELAY_MS = 250;
const RETRY_MAX_ATTEMPTS = 5;
const RETRY_MAX_DELAY_MS = 4_000;

const isAbortError = (error: unknown) =>
  error instanceof Error &&
  (error.name === "AbortError" || error.message === "This operation was aborted");

const throwIfAborted = (abortSignal?: AbortSignal) => {
  if (abortSignal?.aborted) {
    throw abortSignal.reason ?? new Error("Operation aborted");
  }
};

const sleep = (ms: number, abortSignal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (abortSignal?.aborted) {
      reject(abortSignal.reason ?? new Error("Operation aborted"));
      return;
    }

    let onAbort: (() => void) | undefined;
    const timer = setTimeout(() => {
      if (onAbort) {
        abortSignal?.removeEventListener("abort", onAbort);
      }

      resolve();
    }, ms);

    onAbort = () => {
      clearTimeout(timer);
      abortSignal?.removeEventListener("abort", onAbort as () => void);
      reject(abortSignal?.reason ?? new Error("Operation aborted"));
    };

    abortSignal?.addEventListener("abort", onAbort, { once: true });
  });

@Injectable()
export class SolanaRpcService {
  private readonly connection: Connection;
  private readonly commitment: Commitment;

  constructor(
    private readonly configService: AppConfigService,
    private readonly logger: AppLogger,
  ) {
    const config = this.configService.getSolanaConfig();
    this.commitment = config.commitment;
    this.connection = new Connection(config.rpcUrl, {
      commitment: config.commitment,
    });
  }

  getContext(): SolanaRpcContext {
    return {
      commitment: this.commitment,
      connection: this.connection,
      rpcUrl: this.configService.getSolanaConfig().rpcUrl,
    };
  }

  getConnection(): Connection {
    return this.connection;
  }

  getCommitment(): Commitment {
    return this.commitment;
  }

  getReadFinality(): Finality {
    if (this.commitment === "finalized") {
      return "finalized";
    }

    return "confirmed";
  }

  async withRetry<T>(
    operation: () => Promise<T>,
    options?: RpcRetryOptions,
  ): Promise<T> {
    const abortSignal = options?.abortSignal;
    const maxAttempts = options?.maxAttempts ?? RETRY_MAX_ATTEMPTS;
    const operationName = options?.operationName ?? "solana-rpc-call";
    let attempt = 0;

    while (true) {
      throwIfAborted(abortSignal);

      try {
        return await operation();
      } catch (error) {
        if (isAbortError(error) || abortSignal?.aborted) {
          throw error;
        }

        attempt += 1;

        if (attempt >= maxAttempts) {
          throw error;
        }

        const delayMs = Math.min(
          RETRY_BASE_DELAY_MS * 2 ** (attempt - 1),
          RETRY_MAX_DELAY_MS,
        );

        const retryContext = {
          attempt,
          delayMs,
          error,
          operationName,
        };

        options?.onRetry?.(retryContext);
        this.logger.warn(retryContext, "Retrying Solana RPC call");

        await sleep(delayMs, abortSignal);
      }
    }
  }
}
