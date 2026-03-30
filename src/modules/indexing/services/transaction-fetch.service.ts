import { Injectable } from "@nestjs/common";
import type {
  FetchedSignature,
  FetchedTransaction,
} from "../types/indexing.types.js";
import { SolanaRpcService } from "../../solana/rpc/solana-rpc.service.js";

@Injectable()
export class TransactionFetchService {
  constructor(private readonly solanaRpcService: SolanaRpcService) {}

  async fetchByRawSignature(
    signature: string,
    abortSignal?: AbortSignal,
  ): Promise<FetchedTransaction | null> {
    const response = await this.solanaRpcService.withRetry(
      () =>
        this.solanaRpcService
          .getConnection()
          .getTransaction(signature, {
            commitment: this.solanaRpcService.getReadFinality(),
            maxSupportedTransactionVersion: 0,
          }),
      {
        abortSignal,
        operationName: "getTransaction",
      },
    );

    if (!response) {
      return null;
    }

    return {
      response,
      signature,
      slot: BigInt(response.slot),
    };
  }

  async fetchBySignature(
    signature: FetchedSignature,
    abortSignal?: AbortSignal,
  ): Promise<FetchedTransaction | null> {
    const fetchedTransaction = await this.fetchByRawSignature(
      signature.signature,
      abortSignal,
    );

    if (!fetchedTransaction) {
      return null;
    }

    return {
      ...fetchedTransaction,
      slot: signature.slot,
    };
  }
}
