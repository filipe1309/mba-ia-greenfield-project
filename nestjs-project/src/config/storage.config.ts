import { registerAs } from '@nestjs/config';
import { requiredEnv } from './config-env';

export default registerAs('storage', () => ({
  internalEndpoint: requiredEnv('STORAGE_INTERNAL_ENDPOINT'),
  publicEndpoint: requiredEnv('STORAGE_PUBLIC_ENDPOINT'),
  region: requiredEnv('STORAGE_REGION'),
  bucket: requiredEnv('STORAGE_BUCKET'),
  accessKey: requiredEnv('STORAGE_ACCESS_KEY'),
  secretKey: requiredEnv('STORAGE_SECRET_KEY'),
  corsOrigins: requiredEnv('STORAGE_CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim()),
  forcePathStyle: true,
}));
