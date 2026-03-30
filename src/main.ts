import "reflect-metadata";

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { AppConfigService } from "./modules/config/app-config.service.js";
import { type AppMode } from "./modules/config/config.types.js";
import { IndexingOrchestratorService } from "./modules/indexing/services/indexing-orchestrator.service.js";
import { AppLogger } from "./modules/logger/app-logger.service.js";

const API_HOST = "0.0.0.0";

const resolveMode = (argv: string[]): AppMode => {
  const requestedMode = argv[2] ?? process.env.APP_MODE;

  if (
    requestedMode === undefined ||
    requestedMode === "api" ||
    requestedMode === "indexer" ||
    requestedMode === "both"
  ) {
    return requestedMode ?? "api";
  }

  throw new Error(`Unsupported app mode: ${requestedMode}`);
};

const waitForTerminationSignal = () =>
  new Promise<"SIGINT" | "SIGTERM">((resolve) => {
    const onSigint = () => {
      process.off("SIGTERM", onSigterm);
      resolve("SIGINT");
    };
    const onSigterm = () => {
      process.off("SIGINT", onSigint);
      resolve("SIGTERM");
    };

    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
  });

const registerSignalHandlers = (close: (signal: string) => Promise<void>) => {
  let shuttingDown = false;

  const shutdown = async (signal: string) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    await close(signal).catch((error: unknown) => {
      const logger = new Logger("Bootstrap");
      logger.error(
        error instanceof Error ? error.message : String(error),
        undefined,
        `Shutdown(${signal})`,
      );
    });
  };

  const onSigint = () => void shutdown("SIGINT");
  const onSigterm = () => void shutdown("SIGTERM");

  process.once("SIGINT", onSigint);
  process.once("SIGTERM", onSigterm);

  return () => {
    process.off("SIGINT", onSigint);
    process.off("SIGTERM", onSigterm);
  };
};

const bootstrap = async () => {
  const mode = resolveMode(process.argv);
  process.env.APP_MODE = mode;

  if (mode === "api") {
    const app = await NestFactory.create(AppModule, {
      bufferLogs: true,
    });
    const logger = app.get(AppLogger);
    app.useLogger(logger);
    app.enableShutdownHooks();

    const config = app.get(AppConfigService);
    const apiConfig = config.getApiConfig();

    logger.log(
        {
          host: API_HOST,
          mode,
          port: apiConfig.port,
        },
        "Starting API server",
      );

    await app.listen(apiConfig.port, API_HOST);
    return;
  }

  if (mode === "indexer") {
    const app = await NestFactory.createApplicationContext(AppModule, {
      bufferLogs: true,
    });
    const logger = app.get(AppLogger);
    app.useLogger(logger);

    try {
      const config = app.get(AppConfigService);
      const indexerConfig = config.getIndexerConfig();
      const orchestrator = app.get(IndexingOrchestratorService);
      const summary = await orchestrator.run({
        signatureFrom: indexerConfig.signatureFrom,
        signatureTo: indexerConfig.signatureTo,
        slotFrom: indexerConfig.slotFrom,
        slotTo: indexerConfig.slotTo,
      });

      logger.log(
        {
          fetchedSignatureCount: summary.fetchedSignatureCount,
          persistedTransactionCount: summary.persistedTransactionCount,
          toSlot: summary.toSlot?.toString(),
        },
        "Indexer run finished",
      );
    } finally {
      await app.close();
    }

    return;
  }

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });
  const logger = app.get(AppLogger);
  app.useLogger(logger);
  app.enableShutdownHooks();

  const config = app.get(AppConfigService);
  const apiConfig = config.getApiConfig();
  const indexerConfig = config.getIndexerConfig();
  const orchestrator = app.get(IndexingOrchestratorService);
  const unregisterSignalHandlers = registerSignalHandlers(async () => {
    await app.close();
  });

  logger.log(
    {
      host: API_HOST,
      mode,
      port: apiConfig.port,
    },
    "Starting API server and indexer",
  );

  try {
    await app.listen(apiConfig.port, API_HOST);

    void orchestrator
      .run({
        signatureFrom: indexerConfig.signatureFrom,
        signatureTo: indexerConfig.signatureTo,
        slotFrom: indexerConfig.slotFrom,
        slotTo: indexerConfig.slotTo,
      })
      .then(
      (summary) => {
        logger.log(
          {
            fetchedSignatureCount: summary.fetchedSignatureCount,
            persistedTransactionCount: summary.persistedTransactionCount,
            toSlot: summary.toSlot?.toString(),
          },
          "Background indexer run finished",
        );
      },
      (error: unknown) => {
        logger.error(
          {
            err: error,
          },
          "Background indexer run failed",
        );
        void app.close();
        process.exitCode = 1;
      },
    );

    await waitForTerminationSignal();
  } finally {
    unregisterSignalHandlers();
    await app.close().catch(() => undefined);
  }
};

bootstrap().catch((error: unknown) => {
  const logger = new Logger("Bootstrap");
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
