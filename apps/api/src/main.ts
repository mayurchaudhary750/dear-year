import 'reflect-metadata';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { EnvelopeInterceptor } from './common/envelope.interceptor';
import { loadAndValidateEnv } from './common/env.schema';
import { requestIdMiddleware } from './common/request-context';
import { httpAccessLogMiddleware, StructuredJsonLogger } from './common/structured-logger';

async function bootstrap() {
  const env = loadAndValidateEnv();
  const logger = new StructuredJsonLogger();
  const app = await NestFactory.create(AppModule, { logger });

  const expressApp = app.getHttpAdapter().getInstance() as { set: (k: string, v: unknown) => void };
  if (env.TRUST_PROXY === 'true') {
    expressApp.set('trust proxy', 1);
  } else if (/^\d+$/.test(env.TRUST_PROXY) && Number(env.TRUST_PROXY) > 0) {
    expressApp.set('trust proxy', Number(env.TRUST_PROXY));
  }

  app.use(requestIdMiddleware);
  app.use(httpAccessLogMiddleware);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(new EnvelopeInterceptor());
  app.enableShutdownHooks();

  if (env.NODE_ENV !== 'production' || env.ENABLE_SWAGGER) {
    const config = new DocumentBuilder()
      .setTitle('DearYear API')
      .setDescription('Personal Life OS REST API (v1)')
      .setVersion(env.APP_VERSION)
      .addCookieAuth('lt_access')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(env.PORT);
  Logger.log(`API listening on http://localhost:${env.PORT}/api/v1`, 'Bootstrap');
}

void bootstrap();
