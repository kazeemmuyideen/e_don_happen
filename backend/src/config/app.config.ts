export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  environment: process.env.NODE_ENV || 'development',
  logging: {
    requests: process.env.LOG_REQUESTS !== 'false',
    slowRequestMs: parseInt(process.env.LOG_SLOW_REQUEST_MS || '1500', 10),
  },
  operationsToken: process.env.OPERATIONS_TOKEN || '',
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '55432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    name: process.env.DB_NAME || 'neighbourhood_signal_demo',
    synchronize: process.env.DEMO_MODE === 'true' && process.env.NODE_ENV !== 'production',
    logging: process.env.DB_LOGGING === 'true',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '56379', 10),
  },
  nipost: {
    apiKey: process.env.NIPOST_API_KEY || '',
    baseUrl:
      process.env.NIPOST_BASE_URL || 'https://api.postcode.gov.ng',
    lookupLevel: parseInt(process.env.NIPOST_LOOKUP_LEVEL || '1', 10),
  },
  whatsapp: {
    driver: process.env.WHATSAPP_DRIVER || 'console',
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || 'otp_verification',
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US',
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || '',
    appSecret: process.env.WHATSAPP_APP_SECRET || '',
    otpSecret: process.env.WHATSAPP_OTP_SECRET || '',
    otpTtlSeconds: parseInt(process.env.WHATSAPP_OTP_TTL_SECONDS || '300', 10),
    otpMaxAttempts: parseInt(
      process.env.WHATSAPP_OTP_MAX_ATTEMPTS || '3',
      10,
    ),
    otpRateLimit: parseInt(process.env.WHATSAPP_OTP_RATE_LIMIT || '3', 10),
    otpRateWindowSeconds: parseInt(
      process.env.WHATSAPP_OTP_RATE_WINDOW_SECONDS || '900',
      10,
    ),
  },
  sms: {
    driver: process.env.OTP_DELIVERY_DRIVER || process.env.WHATSAPP_DRIVER || '',
    apiUrl: process.env.SMS_API_URL || '',
    apiKey: process.env.SMS_API_KEY || '',
    senderId: process.env.SMS_SENDER_ID || '',
  },
  payments: {
    provider: process.env.PAYMENT_PROVIDER || 'demo',
    baseUrl: process.env.PAYMENT_BASE_URL || 'https://api.paystack.co',
    secretKey: process.env.PAYMENT_SECRET_KEY || '',
    publicKey: process.env.PAYMENT_PUBLIC_KEY || '',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || '',
    currency: process.env.PAYMENT_CURRENCY || 'NGN',
    callbackUrl: process.env.PAYMENT_CALLBACK_URL || '',
  },
  dispatch: {
    driver: process.env.DISPATCH_DRIVER || 'off',
    apiUrl: process.env.DISPATCH_API_URL || '',
    apiKey: process.env.DISPATCH_API_KEY || '',
    senderId: process.env.DISPATCH_SENDER_ID || '',
  },
  sos: {
    escalationEnabled: process.env.SOS_ESCALATION_ENABLED === 'true',
    escalationPollMs: parseInt(
      process.env.SOS_ESCALATION_POLL_MS || '60000',
      10,
    ),
    escalationMaxLevels: parseInt(
      process.env.SOS_ESCALATION_MAX_LEVELS || '2',
      10,
    ),
  },
  reportLifecycle: {
    enabled: process.env.REPORT_LIFECYCLE_ENABLED !== 'false',
    staleAfterHours: parseInt(
      process.env.REPORT_STALE_AFTER_HOURS || '48',
      10,
    ),
    intervalMs: parseInt(
      process.env.REPORT_LIFECYCLE_INTERVAL_MS || '600000',
      10,
    ),
  },
  evidence: {
    driver: process.env.EVIDENCE_DRIVER || 'local',
    s3Bucket: process.env.S3_BUCKET || '',
    s3Region: process.env.S3_REGION || 'us-east-1',
    s3Endpoint: process.env.S3_ENDPOINT || '',
    s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || '',
    s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    s3ForcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    storageDir: process.env.EVIDENCE_STORAGE_DIR || '.local/evidence',
    maxBytes: parseInt(process.env.EVIDENCE_MAX_BYTES || '5242880', 10),
    retentionDays: parseInt(process.env.EVIDENCE_RETENTION_DAYS || '90', 10),
    retentionEnabled: process.env.EVIDENCE_RETENTION_ENABLED !== 'false',
    retentionIntervalMs: parseInt(
      process.env.EVIDENCE_RETENTION_INTERVAL_MS || '86400000',
      10,
    ),
    scannerDriver: process.env.EVIDENCE_SCANNER_DRIVER || 'passthrough',
    scannerHost: process.env.EVIDENCE_SCANNER_HOST || '127.0.0.1',
    scannerPort: parseInt(
      process.env.EVIDENCE_SCANNER_PORT || '3310',
      10,
    ),
    scannerTimeoutMs: parseInt(
      process.env.EVIDENCE_SCANNER_TIMEOUT_MS || '10000',
      10,
    ),
  },
});
