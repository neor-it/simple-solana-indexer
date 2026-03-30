import { Injectable } from "@nestjs/common";
import type {
  ApiConfig,
  AppConfig,
  AppMode,
  DatabaseConfig,
  IndexerConfig,
  SolanaConfig,
} from "./config.types.js";

@Injectable()
export class AppConfigService {
  constructor(private readonly appConfig: AppConfig) {}

  getApiConfig(): ApiConfig {
    return this.appConfig.api;
  }

  getDatabaseConfig(): DatabaseConfig {
    return this.appConfig.database;
  }

  getIndexerConfig(): IndexerConfig {
    return this.appConfig.indexer;
  }

  getMode(): AppMode {
    return this.appConfig.mode;
  }

  getSolanaConfig(): SolanaConfig {
    return this.appConfig.solana;
  }

  getAll(): AppConfig {
    return this.appConfig;
  }
}
