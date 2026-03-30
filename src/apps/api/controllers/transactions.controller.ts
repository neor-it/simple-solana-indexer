import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from "@nestjs/common";
import { TransactionsReadService } from "../../../modules/transactions/services/transactions-read.service.js";
import {
  listTransactionsRequestSchema,
  toListTransactionsParams,
  type ListTransactionsRequestDto,
} from "../dto/list-transactions-request.dto.js";
import {
  transactionParamsSchema,
  type TransactionParamsDto,
} from "../dto/transaction-params.dto.js";
import { ZodValidationPipe } from "../pipes/zod-validation.pipe.js";

@Controller("transactions")
export class TransactionsController {
  constructor(
    private readonly transactionsReadService: TransactionsReadService,
  ) {}

  @Get(":signature")
  async getBySignature(
    @Param(new ZodValidationPipe(transactionParamsSchema))
    params: TransactionParamsDto,
  ) {
    const transaction = await this.transactionsReadService.getBySignature(
      params.signature,
    );

    if (transaction === null) {
      throw new NotFoundException("Transaction not found");
    }

    return transaction;
  }

  @Get()
  async list(
    @Query(new ZodValidationPipe(listTransactionsRequestSchema))
    query: ListTransactionsRequestDto,
  ) {
    return this.transactionsReadService.list(toListTransactionsParams(query));
  }
}
