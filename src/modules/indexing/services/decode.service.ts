import { Injectable } from "@nestjs/common";
import type {
  DecodedTransaction,
  FetchedTransaction,
} from "../types/indexing.types.js";
import { InstructionDecoderService } from "../../solana/decoder/instruction-decoder.service.js";

@Injectable()
export class DecodeService {
  constructor(
    private readonly instructionDecoderService: InstructionDecoderService,
  ) {}

  async decode(transaction: FetchedTransaction): Promise<DecodedTransaction> {
    const decodedInstructions = await this.instructionDecoderService.decodeTransaction(
      transaction.response,
    );

    return {
      blockTime:
        transaction.response.blockTime != null
          ? new Date(transaction.response.blockTime * 1000)
          : null,
      decodedInstructions,
      rawTransaction: transaction.response,
      signature: transaction.signature,
      signer: this.instructionDecoderService.getSigner(transaction.response),
      slot: transaction.slot,
      success: transaction.response.meta?.err == null,
    };
  }
}
