import { SHARED_PACKAGE_NAME } from '@chidock/shared';

// Placeholder entry point; EP-02 replaces it with the station refresh job.
export function describeJob(): string {
  return `refresh-job uses ${SHARED_PACKAGE_NAME}`;
}
