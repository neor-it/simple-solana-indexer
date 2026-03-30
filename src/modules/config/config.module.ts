import { Global, Module } from "@nestjs/common";
import { ConfigModule as NestConfigModule } from "@nestjs/config";
import { AppConfigService } from "./app-config.service.js";
import { loadAppConfig } from "./config.schema.js";

export const APP_CONFIG = Symbol("APP_CONFIG");

@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      cache: true,
      expandVariables: true,
      isGlobal: true,
      load: [() => loadAppConfig()],
    }),
  ],
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: () => loadAppConfig(),
    },
    {
      inject: [APP_CONFIG],
      provide: AppConfigService,
      useFactory: (appConfig: ReturnType<typeof loadAppConfig>) =>
        new AppConfigService(appConfig),
    },
  ],
  exports: [APP_CONFIG, AppConfigService],
})
export class ConfigModule {}
