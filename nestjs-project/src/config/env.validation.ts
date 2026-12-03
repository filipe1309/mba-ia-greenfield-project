import * as Joi from 'joi';
import { PHASE03_DEFAULTS as defaults } from './phase03.constants';

const httpEndpoint = Joi.string()
  .uri({ scheme: ['http', 'https'] })
  .custom((value: string, helpers) => {
    const url = new URL(value);
    return url.username || url.password || url.search || url.hash
      ? helpers.error('any.invalid')
      : value;
  });

const corsOrigins = Joi.string().custom((value: string, helpers) => {
  for (const origin of value.split(',')) {
    const result = httpEndpoint.validate(origin.trim());
    if (result.error) return helpers.error('any.invalid');
    const url = new URL(origin.trim());
    if (url.pathname !== '/') return helpers.error('any.invalid');
  }
  return value;
});

const fixedNumber = (value: number): Joi.NumberSchema =>
  Joi.number().valid(value).default(value);

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
  JWT_SECRET: Joi.string().required(),
  JWT_REFRESH_SECRET: Joi.string().required(),
  JWT_ACCESS_EXPIRATION: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRATION: Joi.string().default('7d'),
  CONFIRMATION_TOKEN_EXPIRATION_HOURS: Joi.number().default(1),
  PASSWORD_RESET_TOKEN_EXPIRATION_HOURS: Joi.number().default(1),
  APP_URL: Joi.string().uri().default('http://localhost:3000'),
  MAIL_HOST: Joi.string().default('mailpit'),
  MAIL_PORT: Joi.number().default(1025),
  MAIL_FROM: Joi.string().default('"StreamTube" <noreply@streamtube.com>'),
  SWAGGER_ENABLED: Joi.string().valid('true', 'false').default('false'),
  STORAGE_INTERNAL_ENDPOINT: httpEndpoint.required(),
  STORAGE_PUBLIC_ENDPOINT: httpEndpoint.required(),
  STORAGE_REGION: Joi.string().required(),
  STORAGE_BUCKET: Joi.string()
    .min(3)
    .max(63)
    .pattern(/^(?!\d+\.\d+\.\d+\.\d+$)(?!.*\.\.)[a-z0-9][a-z0-9.-]*[a-z0-9]$/)
    .required(),
  STORAGE_ACCESS_KEY: Joi.string().required(),
  STORAGE_SECRET_KEY: Joi.string().required(),
  STORAGE_CORS_ORIGINS: corsOrigins.required(),
  QUEUE_REDIS_HOST: Joi.string().hostname().required(),
  QUEUE_REDIS_PORT: Joi.number()
    .integer()
    .min(1)
    .max(65_535)
    .default(defaults.redisPort),
  VIDEO_MAX_UPLOAD_BYTES: fixedNumber(defaults.maxUploadBytes),
  VIDEO_PART_SIZE_BYTES: fixedNumber(defaults.partSizeBytes),
  VIDEO_SESSION_TTL_SECONDS: fixedNumber(defaults.sessionTtlSeconds),
  VIDEO_WORKER_MEMORY_BYTES: fixedNumber(defaults.workerMemoryBytes),
  VIDEO_WORKER_CPU: fixedNumber(defaults.workerCpu),
  VIDEO_SCRATCH_DIR: Joi.string().pattern(/^\//).default('/scratch'),
  VIDEO_FIXTURES_DIR: Joi.string().pattern(/^\//).default('/fixtures'),
  VIDEO_UPLOAD_HTTP_ENABLED: Joi.string()
    .valid('true', 'false')
    .default('false'),
  VIDEO_STORAGE_CAPACITY_PATH: Joi.string()
    .pattern(/^\//)
    .when('VIDEO_UPLOAD_HTTP_ENABLED', { is: 'true', then: Joi.required() }),
  VIDEO_STORAGE_OTHER_GROWTH_BYTES: Joi.string()
    .pattern(/^\d+$/)
    .when('VIDEO_UPLOAD_HTTP_ENABLED', { is: 'true', then: Joi.required() }),
}).messages({
  'any.invalid': '{{#label}} is invalid',
  'string.pattern.base': '{{#label}} has an invalid format',
  'any.custom': '{{#label}} is invalid',
});
