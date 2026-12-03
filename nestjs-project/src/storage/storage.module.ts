import { Module } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import storageConfig from '../config/storage.config';
import { StorageService } from './storage.service';
import {
  STORAGE_INTERNAL_CLIENT,
  STORAGE_PUBLIC_CLIENT,
  STORAGE_PRESIGN,
} from './storage.constants';

@Module({
  imports: [ConfigModule.forFeature(storageConfig)],
  providers: [
    StorageService,
    ...[STORAGE_INTERNAL_CLIENT, STORAGE_PUBLIC_CLIENT].map((provide) => ({
      provide,
      inject: [storageConfig.KEY],
      useFactory: (config: ConfigType<typeof storageConfig>) =>
        new S3Client({
          endpoint:
            provide === STORAGE_INTERNAL_CLIENT
              ? config.internalEndpoint
              : config.publicEndpoint,
          region: config.region,
          forcePathStyle: config.forcePathStyle,
          credentials: {
            accessKeyId: config.accessKey,
            secretAccessKey: config.secretKey,
          },
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
          // Initiation is not idempotent remotely. Never auto-retry a lost ACK.
          maxAttempts: 1,
        }),
    })),
    { provide: STORAGE_PRESIGN, useValue: getSignedUrl },
  ],
  exports: [StorageService, STORAGE_INTERNAL_CLIENT],
})
export class StorageModule {}
