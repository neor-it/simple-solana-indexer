import { Inject, Injectable, OnApplicationShutdown } from "@nestjs/common";
import { Kysely } from "kysely";
import type { Database } from "../db.types.js";
import { KYSELY } from "./kysely.constants.js";

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  get client(): Kysely<Database> {
    return this.db;
  }

  async onApplicationShutdown() {
    await this.db.destroy();
  }
}
