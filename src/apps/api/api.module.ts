import { Module } from "@nestjs/common";
import { HealthController } from "./controllers/health.controller.js";
import { TransactionsController } from "./controllers/transactions.controller.js";

@Module({
  controllers: [HealthController, TransactionsController],
})
export class ApiModule {}
