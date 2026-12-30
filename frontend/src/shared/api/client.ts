import { env } from '@/shared/config/env';

export type ApiErrorKind =
  | 'BACKEND_NOT_CONFIGURED'
  | 'OFFLINE'
  | 'NETWORK_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'VALIDATION_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'SERVER_ERROR';

export class ApiClientError extends Error {
  public readonly kind: ApiErrorKind;
  public readonly status?: number;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ApiClientError';
    this.kind = kind;
    this.status = status;
  }
}

export interface BackendHealthStatus {
  readonly status: string;
  readonly service: string;
  readonly database: 'connected' | 'not_configured' | 'error';
  readonly timestamp: string;
}

export async function fetchBackendHealth(): Promise<BackendHealthStatus | null> {
  if (!env.apiBaseUrl || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return null;
  }
  const baseRoot = env.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  try {
    const res = await fetch(`${baseRoot}/health`, { credentials: 'include' });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as BackendHealthStatus;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new ApiClientError('OFFLINE', 'You appear to be offline.');
  }

  if (!env.apiBaseUrl) {
    throw new ApiClientError(
      'BACKEND_NOT_CONFIGURED',
      'Backend API URL is not configured yet (set VITE_API_BASE_URL to your Render backend URL).',
    );
  }

  const url = `${env.apiBaseUrl.replace(/\/$/, '')}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiClientError(
      'NETWORK_ERROR',
      `Unable to reach the backend service at ${env.apiBaseUrl}.`,
    );
  }

  if (!response.ok) {
    let serverMessage: string | undefined;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      serverMessage = errBody.error?.message;
    } catch {
      serverMessage = undefined;
    }

    if (response.status === 401) {
      throw new ApiClientError('UNAUTHORIZED', serverMessage ?? 'Please sign in to continue.', 401);
    }
    if (response.status === 403) {
      throw new ApiClientError(
        'FORBIDDEN',
        serverMessage ?? 'You do not have permission for this room action.',
        403,
      );
    }
    if (response.status === 409) {
      throw new ApiClientError(
        'CONFLICT',
        serverMessage ?? 'This record conflicts with existing data. Refresh and retry.',
        409,
      );
    }
    if (response.status === 400 || response.status === 422) {
      throw new ApiClientError(
        'VALIDATION_ERROR',
        serverMessage ?? 'Please check the submitted details.',
        response.status,
      );
    }
    if (response.status === 503) {
      throw new ApiClientError(
        'SERVICE_UNAVAILABLE',
        serverMessage ?? 'Backend database is not configured yet.',
        503,
      );
    }
    throw new ApiClientError(
      'SERVER_ERROR',
      serverMessage ?? 'Something went wrong on the server.',
      response.status,
    );
  }

  return (await response.json()) as T;
}
