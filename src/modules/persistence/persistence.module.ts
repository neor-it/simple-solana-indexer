import { Global, Module } from "@nestjs/common";
import { MigratorService } from "./migrations/migrator.service.js";
import { DatabaseService } from "./kysely/database.service.js";
import { kyselyProvider } from "./kysely/kysely.provider.js";
import { CheckpointsRepository } from "./repositories/checkpoints.repository.js";
import { DecodedInstructionsRepository } from "./repositories/decoded-instructions.repository.js";
import { TransactionsRepository } from "./repositories/transactions.repository.js";

@Global()
@Module({
  providers: [
    kyselyProvider,
    DatabaseService,
    MigratorService,
    TransactionsRepository,
    DecodedInstructionsRepository,
    CheckpointsRepository,
  ],
  exports: [
    DatabaseService,
    TransactionsRepository,
    DecodedInstructionsRepository,
    CheckpointsRepository,
  ],
})
export class PersistenceModule {}
