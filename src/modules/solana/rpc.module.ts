import { Global, Module } from "@nestjs/common";
import { InstructionDecoderService } from "./decoder/instruction-decoder.service.js";
import { IdlLoaderService } from "./idl/idl-loader.service.js";
import { SolanaRpcService } from "./rpc/solana-rpc.service.js";

@Global()
@Module({
  providers: [SolanaRpcService, IdlLoaderService, InstructionDecoderService],
  exports: [SolanaRpcService, IdlLoaderService, InstructionDecoderService],
})
export class SolanaModule {}
