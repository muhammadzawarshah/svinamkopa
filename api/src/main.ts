import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as express from 'express';
import { basename, resolve } from 'path';
async function bootstrap() {
  // `rawBody` keeps the untouched request bytes available on `req.rawBody`.
  // Stripe signs the exact body it sent, so verifying its webhook against a
  // re-serialised JSON object would fail for every legitimate event.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'], credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.use('/uploads', express.static(resolve(process.cwd(), 'uploads'), {
    etag: true,
    lastModified: true,
    maxAge: '30d',
    immutable: true,
    setHeaders(response, filePath) {
      // Timestamp/random filenames and their derivatives are immutable. They
      // can be shared by browser/proxy caches without making stale media;
      // stable utility files (for example the APK) keep a short private cache.
      const fingerprinted = /^\d{13}-\d+/.test(basename(filePath));
      response.setHeader(
        'Cache-Control',
        fingerprinted
          ? 'public, max-age=31536000, s-maxage=31536000, immutable'
          : 'private, max-age=3600',
      );
      response.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }));
  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
