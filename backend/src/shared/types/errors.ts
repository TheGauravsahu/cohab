export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTHENTICATION_ERROR'
  | 'AUTHORIZATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE_VIOLATION'
  | 'EXTERNAL_PROVIDER_ERROR'
  | 'INTERNAL_ERROR';

export interface AppErrorShape {
  readonly code: ErrorCode;
  readonly message: string;
  readonly httpStatus: number;
  readonly details?: Readonly<Record<string, unknown>>;
}

export class AppError extends Error implements AppErrorShape {
  public readonly code: ErrorCode;
  public readonly httpStatus: number;
  public readonly details?: Readonly<Record<string, unknown>>;

  constructor(params: AppErrorShape) {
    super(params.message);
    this.name = 'AppError';
    this.code = params.code;
    this.httpStatus = params.httpStatus;
    this.details = params.details;
  }
}

export function createAuthorizationError(message = 'Access denied for this room or action'): AppError {
  return new AppError({
    code: 'AUTHORIZATION_ERROR',
    message,
    httpStatus: 403,
  });
}

export function createConflictError(message: string): AppError {
  return new AppError({
    code: 'CONFLICT',
    message,
    httpStatus: 409,
  });
}

export function createBusinessRuleError(message: string): AppError {
  return new AppError({
    code: 'BUSINESS_RULE_VIOLATION',
    message,
    httpStatus: 422,
  });
}
