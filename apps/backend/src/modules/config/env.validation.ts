export interface EnvironmentVariables {
  PORT: number;
  NODE_ENV: string;
  FRONTEND_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  BCRYPT_SALT_ROUNDS: number;
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD?: string;
  RATE_LIMIT_TTL: number;
  RATE_LIMIT_MAX: number;
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  DATABASE_URL?: string;
  GEMINI_API_KEY: string;
  GEMINI_EMBEDDING_MODEL?: string;
  GEMINI_CHAT_MODEL?: string;
  DEMO_USER_EMAIL?: string;
  DEMO_USER_PASSWORD?: string;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const requiredKeys = [
    'JWT_SECRET',
    'SUPABASE_URL',
    'REDIS_HOST',
    'REDIS_PORT',
  ];

  for (const key of requiredKeys) {
    if (!config[key]) {
      console.warn(`[Config Warning] Missing ${key} in environment variables.`);
    }
  }

  return {
    PORT: Number(config.PORT) || 3000,
    NODE_ENV: (config.NODE_ENV as string) || 'development',
    FRONTEND_URL: (config.FRONTEND_URL as string) || 'http://localhost:5173',
    JWT_SECRET: (config.JWT_SECRET as string) || '',
    JWT_EXPIRES_IN: (config.JWT_EXPIRES_IN as string) || '7d',
    BCRYPT_SALT_ROUNDS: Number(config.BCRYPT_SALT_ROUNDS) || 12,
    REDIS_HOST: (config.REDIS_HOST as string) || 'localhost',
    REDIS_PORT: Number(config.REDIS_PORT) || 6379,
    REDIS_PASSWORD: (config.REDIS_PASSWORD as string) || undefined,
    RATE_LIMIT_TTL: Number(config.RATE_LIMIT_TTL) || 60,
    RATE_LIMIT_MAX: Number(config.RATE_LIMIT_MAX) || 20,
    SUPABASE_URL: (config.SUPABASE_URL as string) || '',
    SUPABASE_SECRET_KEY: (config.SUPABASE_SECRET_KEY as string) || (config.SUPABASE_SERVICE_ROLE_KEY as string) || '',
    SUPABASE_PUBLISHABLE_KEY: (config.SUPABASE_PUBLISHABLE_KEY as string) || (config.SUPABASE_ANON_KEY as string) || '',
    DATABASE_URL: (config.DATABASE_URL as string) || '',
    GEMINI_API_KEY: (config.GEMINI_API_KEY as string) || '',
    GEMINI_EMBEDDING_MODEL: (config.GEMINI_EMBEDDING_MODEL as string) || 'gemini-embedding-001',
    GEMINI_CHAT_MODEL: (config.GEMINI_CHAT_MODEL as string) || 'gemini-1.5-flash',
    DEMO_USER_EMAIL: (config.DEMO_USER_EMAIL as string) || 'demo@assistant.local',
    DEMO_USER_PASSWORD: (config.DEMO_USER_PASSWORD as string) || 'DemoPass123!',
  };
}
