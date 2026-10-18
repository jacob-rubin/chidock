import type { FastifyInstance } from 'fastify';

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'APP_CHECK_REQUIRED',
  'APP_CHECK_INVALID',
  'STATION_NOT_FOUND',
  'NOT_FOUND',
  'RATE_LIMITED',
  'MAPS_UPSTREAM_ERROR',
  'SNAPSHOT_UNAVAILABLE',
  'NO_USABLE_STATION',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}

export class ApiError extends Error {
  override name = 'ApiError';

  constructor(
    readonly statusCode: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }

  toBody(): ErrorBody {
    return { error: { code: this.code, message: this.message } };
  }
}

interface ValidationIssue {
  instancePath?: string;
}

interface ValidationFailure {
  validation: ValidationIssue[];
  validationContext?: string;
}

function isValidationFailure(error: unknown): error is ValidationFailure {
  return (
    typeof error === 'object' &&
    error !== null &&
    Array.isArray((error as ValidationFailure).validation)
  );
}

/** Names the offending fields only; Zod messages may echo values such as coordinates. */
function validationMessage(issues: ValidationIssue[], context: string | undefined): string {
  const fields = new Set(
    issues.map((issue) => (issue.instancePath ?? '').replace(/^\//, '').replaceAll('/', '.')),
  );
  fields.delete('');
  const where = context ?? 'request';
  return fields.size > 0 ? `Invalid ${where}: ${[...fields].join(', ')}` : `Invalid ${where}`;
}

export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      return reply.code(error.statusCode).send(error.toBody());
    }
    if (isValidationFailure(error)) {
      const message = validationMessage(error.validation, error.validationContext);
      return reply.code(400).send(new ApiError(400, 'VALIDATION_ERROR', message).toBody());
    }
    const errorType = error instanceof Error ? error.name : typeof error;
    const errorMessage = error instanceof Error ? error.message : '';
    request.log.error({ event: 'unhandled_error', errorType, errorMessage }, 'Unhandled error');
    return reply
      .code(500)
      .send(new ApiError(500, 'INTERNAL_ERROR', 'Internal server error').toBody());
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send(new ApiError(404, 'NOT_FOUND', 'Route not found').toBody()),
  );
}
