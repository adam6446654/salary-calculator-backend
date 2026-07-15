import Joi from 'joi';

export interface Environment {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  FRONTEND_URL: string;
  CORS_ORIGINS: string;
  LOG_LEVEL: string;
  CURRENCY_RATE_STALE_HOURS: number;
  MAX_UPLOAD_BYTES: number;
  EMAIL_PROVIDER: 'local' | 'http';
  STORAGE_PROVIDER: 'local' | 's3';
  EMAIL_PROVIDER_URL?: string;
  EMAIL_PROVIDER_API_KEY?: string;
  EMAIL_FROM: string;
  S3_BUCKET_NAME?: string;
  S3_REGION?: string;
  CURRENCY_PROVIDER_URL?: string;
}

export const environmentSchema = Joi.object<Environment>({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgresql', 'postgres'] })
    .required(),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .required(),
  JWT_ACCESS_SECRET: Joi.string()
    .min(32)
    .required()
    .invalid('replace-with-at-least-32-random-characters'),
  JWT_REFRESH_SECRET: Joi.string()
    .min(32)
    .required()
    .invalid('replace-with-a-different-32-character-secret'),
  FRONTEND_URL: Joi.string().uri().required(),
  CORS_ORIGINS: Joi.string().required(),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  CURRENCY_RATE_STALE_HOURS: Joi.number().positive().default(24),
  MAX_UPLOAD_BYTES: Joi.number().integer().positive().default(1_048_576),
  EMAIL_PROVIDER: Joi.string()
    .valid('local', 'http')
    .default('local')
    .when('NODE_ENV', { is: 'production', then: Joi.valid('http') }),
  EMAIL_PROVIDER_URL: Joi.string()
    .uri()
    .when('EMAIL_PROVIDER', {
      is: 'http',
      then: Joi.required(),
      otherwise: Joi.optional().allow(''),
    }),
  EMAIL_PROVIDER_API_KEY: Joi.string().when('EMAIL_PROVIDER', {
    is: 'http',
    then: Joi.string().min(16).required(),
    otherwise: Joi.optional().allow(''),
  }),
  EMAIL_FROM: Joi.string().email().required(),
  STORAGE_PROVIDER: Joi.string()
    .valid('local', 's3')
    .default('local')
    .when('NODE_ENV', { is: 'production', then: Joi.valid('s3') }),
  S3_BUCKET_NAME: Joi.string().when('STORAGE_PROVIDER', {
    is: 's3',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  S3_REGION: Joi.string().when('STORAGE_PROVIDER', {
    is: 's3',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  CURRENCY_PROVIDER_URL: Joi.string()
    .uri()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.required(),
      otherwise: Joi.optional().allow(''),
    }),
}).unknown(true);
