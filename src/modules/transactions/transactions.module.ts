import { Global, Module } from "@nestjs/common";
import { TransactionsReadService } from "./services/transactions-read.service.js";

@Global()
@Module({
  providers: [TransactionsReadService],
  exports: [TransactionsReadService],
})
export class TransactionsModule {}
