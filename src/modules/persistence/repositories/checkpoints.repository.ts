import { Injectable } from "@nestjs/common";
import type { CheckpointRow } from "../db.types.js";
import { DatabaseService } from "../kysely/database.service.js";

@Injectable()
export class CheckpointsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findByProgramId(programId: string): Promise<CheckpointRow | undefined> {
    return this.databaseService.client
      .selectFrom("checkpoints")
      .selectAll()
      .where("programId", "=", programId)
      .executeTakeFirst();
  }

  async upsert(programId: string, lastProcessedSlot: string): Promise<void> {
    await this.databaseService.client
      .insertInto("checkpoints")
      .values({
        lastProcessedSlot,
        programId,
        updatedAt: new Date(),
      })
      .onConflict((conflict) =>
        conflict.column("programId").doUpdateSet({
          lastProcessedSlot,
          updatedAt: new Date(),
        }),
      )
      .execute();
  }
}
