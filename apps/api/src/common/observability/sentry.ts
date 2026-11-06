export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN;
  const environment = process.env.NODE_ENV || 'development';

  if (!dsn || dsn === 'disabled' || environment === 'test') {
    console.log('[Sentry] Disabled (no DSN or test env)');
    return;
  }

  console.log('[Sentry] Would be initialized', { environment, dsn });
}

export const Sentry = {
  init: () => {},
  httpIntegration: () => ({}),
  expressIntegration: () => ({}),
  prismaIntegration: () => ({}),
};