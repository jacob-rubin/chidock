import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

const HealthResponseSchema = z.object({ ok: z.literal(true), version: z.string() });

export const healthRoutes: FastifyPluginAsyncZod<{ version: string }> = async (
  app,
  { version },
) => {
  const response = { 200: HealthResponseSchema };
  const handler = async () => ({ ok: true as const, version });

  app.get(
    '/health',
    {
      schema: {
        summary: 'Liveness check',
        description: 'Unauthenticated. Never reads station data.',
        response,
      },
    },
    handler,
  );
  // Cloud Run's front end reserves /healthz publicly; only the startup probe, which reaches the container directly, uses it.
  app.get('/healthz', { schema: { hide: true, response } }, handler);
};
