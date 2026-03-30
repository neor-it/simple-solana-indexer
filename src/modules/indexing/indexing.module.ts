import { Global, Module } from "@nestjs/common";
import { CheckpointService } from "./services/checkpoint.service.js";
import { DecodeService } from "./services/decode.service.js";
import { IndexingOrchestratorService } from "./services/indexing-orchestrator.service.js";
import { PersistService } from "./services/persist.service.js";
import { SignatureFetchService } from "./services/signature-fetch.service.js";
import { TransactionFetchService } from "./services/transaction-fetch.service.js";

@Global()
@Module({
  providers: [
    CheckpointService,
    SignatureFetchService,
    TransactionFetchService,
    DecodeService,
    PersistService,
    IndexingOrchestratorService,
  ],
  exports: [
    CheckpointService,
    SignatureFetchService,
    TransactionFetchService,
    DecodeService,
    PersistService,
    IndexingOrchestratorService,
  ],
})
export class IndexingModule {}
