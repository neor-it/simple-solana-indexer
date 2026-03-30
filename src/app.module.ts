import { Module } from "@nestjs/common";
import { ApiModule } from "./apps/api/api.module.js";
import { ConfigModule } from "./modules/config/config.module.js";
import { IndexingModule } from "./modules/indexing/indexing.module.js";
import { LoggerModule } from "./modules/logger/logger.module.js";
import { PersistenceModule } from "./modules/persistence/persistence.module.js";
import { SolanaModule } from "./modules/solana/rpc.module.js";
import { TransactionsModule } from "./modules/transactions/transactions.module.js";

@Module({
  imports: [
    ApiModule,
    ConfigModule,
    LoggerModule,
    PersistenceModule,
    SolanaModule,
    IndexingModule,
    TransactionsModule,
  ],
})
export class AppModule {}
