const env = process.env;
const bool = (v, d = false) => (v === undefined ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));

export const config = {
  env: env.NODE_ENV || 'development',
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test' || !!env.VITEST,
  port: Number(env.PORT || 4000),
  publicSiteUrl: (env.PUBLIC_SITE_URL || 'http://localhost:5173').replace(/\/$/, ''),
  corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'qirevane',
  },
  sessionTtlDays: Number(env.SESSION_TTL_DAYS || 30),
  staffSessionTtlHours: Number(env.STAFF_SESSION_TTL_HOURS || 12),
  storage: {
    driver: env.STORAGE_DRIVER || 'local',
    maxBytes: Number(env.UPLOAD_MAX_BYTES || 5 * 1024 * 1024),
    publicPath: env.UPLOADS_PUBLIC_PATH || '/uploads',
  },
  devPayments: bool(env.ENABLE_DEV_PAYMENTS, env.NODE_ENV !== 'production'),
};
