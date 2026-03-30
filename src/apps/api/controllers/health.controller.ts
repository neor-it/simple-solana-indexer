import { Controller, Get } from "@nestjs/common";
import { TransactionsRepository } from "../../../modules/persistence/repositories/transactions.repository.js";

@Controller()
export class HealthController {
  constructor(
    private readonly transactionsRepository: TransactionsRepository,
  ) {}

  @Get()
  root() {
    return {
      name: "simple-solana-indexer",
      ok: true,
    };
  }

  @Get("health")
  async health() {
    await this.transactionsRepository.healthcheck();

    return {
      status: "ok",
    };
  }
}
