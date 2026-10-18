import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

const HealthResponseSchema = z.object({ ok: z.literal(true), version: z.string() });

export const healthRoutes: FastifyPluginAsyncZod<{ version: string }> = async (
  app,
  { version },
) => {
  app.get(
    '/healthz',
    {
      schema: {
        summary: 'Liveness check',
        description: 'Unauthenticated. Never reads station data.',
        response: { 200: HealthResponseSchema },
      },
    },
    async () => ({ ok: true as const, version }),
  );
};
