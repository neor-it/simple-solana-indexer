import { type Provider } from "@nestjs/common";
import { Kysely } from "kysely";
import { PostgresJSDialect } from "kysely-postgres-js";
import postgres from "postgres";
import { AppConfigService } from "../../config/app-config.service.js";
import type { Database } from "../db.types.js";
import { KYSELY } from "./kysely.constants.js";

const DATABASE_MAX_CONNECTIONS = 10;

export const kyselyProvider: Provider = {
  inject: [AppConfigService],
  provide: KYSELY,
  useFactory: (configService: AppConfigService) => {
    const databaseConfig = configService.getDatabaseConfig();
    const sql = postgres(databaseConfig.url, {
      max: DATABASE_MAX_CONNECTIONS,
    });

    return new Kysely<Database>({
      dialect: new PostgresJSDialect({
        postgres: sql,
      }),
    });
  },
};
