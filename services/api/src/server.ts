import { SHARED_PACKAGE_NAME } from '@chidock/shared';

// Placeholder entry point; EP-03 replaces it with the Fastify server.
export function describeService(): string {
  return `api uses ${SHARED_PACKAGE_NAME}`;
}
