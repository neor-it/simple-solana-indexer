import { ConsoleLogger, Injectable, LogLevel } from "@nestjs/common";
import pino, { type Logger as PinoLogger } from "pino";
import { AppConfigService } from "../config/app-config.service.js";
import type { LogContext } from "./logger.types.js";

const SERVICE_NAME = "simple-solana-indexer";
const NODE_ENV = process.env.NODE_ENV ?? "development";

const formatMessage = (message: unknown) =>
  typeof message === "string" ? message : JSON.stringify(message);

@Injectable()
export class AppLogger extends ConsoleLogger {
  private readonly pinoLogger: PinoLogger;

  constructor(private readonly configService: AppConfigService) {
    super();
    this.pinoLogger = pino({
      base: {
        mode: configService.getMode(),
        nodeEnv: NODE_ENV,
        service: SERVICE_NAME,
      },
      level: NODE_ENV === "development" ? "debug" : "info",
    });
  }

  log(message: unknown, context?: string): void;
  log(context: LogContext, message: string): void;
  log(messageOrContext: unknown, contextOrMessage?: string): void {
    this.write("info", messageOrContext, contextOrMessage);
  }

  error(message: unknown, trace?: string, context?: string): void;
  error(context: LogContext, message: string): void;
  error(
    messageOrContext: unknown,
    traceOrMessage?: string,
    context?: string,
  ): void {
    if (
      typeof messageOrContext === "object" &&
      messageOrContext !== null &&
      traceOrMessage !== undefined &&
      context === undefined
    ) {
      this.pinoLogger.error(messageOrContext, traceOrMessage);
      return;
    }

    this.pinoLogger.error(
      {
        context,
        trace: traceOrMessage,
      },
      formatMessage(messageOrContext),
    );
  }

  warn(message: unknown, context?: string): void;
  warn(context: LogContext, message: string): void;
  warn(messageOrContext: unknown, contextOrMessage?: string): void {
    this.write("warn", messageOrContext, contextOrMessage);
  }

  debug(message: unknown, context?: string): void;
  debug(context: LogContext, message: string): void;
  debug(messageOrContext: unknown, contextOrMessage?: string): void {
    this.write("debug", messageOrContext, contextOrMessage);
  }

  verbose(message: unknown, context?: string): void;
  verbose(context: LogContext, message: string): void;
  verbose(messageOrContext: unknown, contextOrMessage?: string): void {
    this.write("trace", messageOrContext, contextOrMessage);
  }

  fatal(message: unknown, context?: string): void;
  fatal(context: LogContext, message: string): void;
  fatal(messageOrContext: unknown, contextOrMessage?: string): void {
    this.write("fatal", messageOrContext, contextOrMessage);
  }

  setLogLevels(levels: LogLevel[]): void {
    super.setLogLevels(levels);
  }

  private write(
    level: "debug" | "fatal" | "info" | "trace" | "warn",
    messageOrContext: unknown,
    contextOrMessage?: string,
  ) {
    if (
      typeof messageOrContext === "object" &&
      messageOrContext !== null &&
      typeof contextOrMessage === "string"
    ) {
      this.pinoLogger[level](messageOrContext, contextOrMessage);
      return;
    }

    this.pinoLogger[level](
      typeof contextOrMessage === "string" ? { context: contextOrMessage } : {},
      formatMessage(messageOrContext),
    );
  }
}
