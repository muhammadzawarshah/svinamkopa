import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as express from 'express';
import { request as httpRequest } from 'http';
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
  // Live stream (MediaMTX HLS — deploy/mediamtx.yml). The website proxies its
  // own /live-stream/; this one is for the mobile app, which resolves a
  // relative stream URL against the API host the same way it does /uploads.
  const streamOrigin = new URL(process.env.STREAM_ORIGIN ?? 'http://localhost:8888');
  app.use('/live-stream', (request: express.Request, response: express.Response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.status(405).end();
      return;
    }
    // Without cookieCheck=1 MediaMTX answers the first playlist request with a
    // redirect to its own root (/<key>/index.m3u8), which drops /live-stream/.
    const target = new URL(request.url, streamOrigin);
    target.searchParams.set('cookieCheck', '1');
    const upstream = httpRequest(
      { host: streamOrigin.hostname, port: streamOrigin.port, method: request.method, path: target.pathname + target.search },
      (reply) => {
        response.status(reply.statusCode ?? 502);
        for (const name of ['content-type', 'content-length', 'cache-control']) {
          const value = reply.headers[name];
          if (value) response.setHeader(name, value);
        }
        reply.pipe(response);
      },
    );
    upstream.on('error', () => {
      if (!response.headersSent) response.status(502).end();
    });
    response.on('close', () => upstream.destroy());
    upstream.end();
  });
  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
