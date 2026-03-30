import { Injectable, OnApplicationBootstrap } from "@nestjs/common";
import { type Migration, Migrator } from "kysely";
import { AppLogger } from "../../logger/app-logger.service.js";
import { DatabaseService } from "../kysely/database.service.js";
import { down as initialDown, up as initialUp } from "./001_initial.js";

const migrations: Record<string, Migration> = {
  "001_initial": {
    down: initialDown,
    up: initialUp,
  },
};

@Injectable()
export class MigratorService implements OnApplicationBootstrap {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly logger: AppLogger,
  ) {}

  async onApplicationBootstrap() {
    const migrator = new Migrator({
      db: this.databaseService.client,
      provider: {
        getMigrations: async () => migrations,
      },
    });

    const { error, results } = await migrator.migrateToLatest();

    if (results === undefined) {
      this.logger.log("No database migrations to apply");
      return;
    }

    for (const result of results) {
      this.logger.log(
        {
          migrationName: result.migrationName,
          status: result.status,
        },
        "Database migration result",
      );
    }

    if (error) {
      this.logger.error(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }
}
