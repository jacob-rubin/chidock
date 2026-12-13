import type { FastifyInstance } from 'fastify';

export enum ErrorCode {
  ValidationError = 'VALIDATION_ERROR',
  AppCheckRequired = 'APP_CHECK_REQUIRED',
  AppCheckInvalid = 'APP_CHECK_INVALID',
  StationNotFound = 'STATION_NOT_FOUND',
  NotFound = 'NOT_FOUND',
  RateLimited = 'RATE_LIMITED',
  MapsUpstreamError = 'MAPS_UPSTREAM_ERROR',
  SnapshotUnavailable = 'SNAPSHOT_UNAVAILABLE',
  NoUsableStation = 'NO_USABLE_STATION',
  InternalError = 'INTERNAL_ERROR',
}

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

const SAFE_ERROR_TYPE = /^[A-Za-z][A-Za-z0-9_]{0,80}$/;

/** Class names only. Exception messages can echo a search query or coordinates. */
function allowlistedErrorType(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  return SAFE_ERROR_TYPE.test(name) ? name : 'Error';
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
      return reply.code(400).send(new ApiError(400, ErrorCode.ValidationError, message).toBody());
    }
    request.log.error(
      { event: 'unhandled_error', errorType: allowlistedErrorType(error) },
      'Unhandled error',
    );
    return reply
      .code(500)
      .send(new ApiError(500, ErrorCode.InternalError, 'Internal server error').toBody());
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send(new ApiError(404, ErrorCode.NotFound, 'Route not found').toBody()),
  );
}
