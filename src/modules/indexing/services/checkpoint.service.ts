import { Injectable } from "@nestjs/common";
import { CheckpointsRepository } from "../../persistence/repositories/checkpoints.repository.js";
import type { CheckpointPayload, IndexingRange } from "../types/indexing.types.js";

@Injectable()
export class CheckpointService {
  constructor(
    private readonly checkpointsRepository: CheckpointsRepository,
  ) {}

  async getRange(params: {
    explicitCurrentSlot?: bigint;
    explicitFromSlot?: bigint;
    programId: string;
  }): Promise<IndexingRange> {
    const checkpoint = await this.checkpointsRepository.findByProgramId(
      params.programId,
    );
    const checkpointSlot =
      checkpoint !== undefined ? BigInt(checkpoint.lastProcessedSlot) : undefined;
    const hasExplicitFromSlot = params.explicitFromSlot !== undefined;

    return {
      currentSlot: params.explicitCurrentSlot,
      fromSlot: params.explicitFromSlot ?? checkpointSlot ?? 0n,
      fromSlotInclusive: hasExplicitFromSlot,
    };
  }

  async advance(payload: CheckpointPayload): Promise<void> {
    await this.checkpointsRepository.upsert(
      payload.programId,
      payload.lastProcessedSlot.toString(),
    );
  }
}
