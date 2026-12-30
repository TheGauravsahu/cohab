import { ApiClientError } from '@/shared/api/client';

export interface UserFacingError {
  readonly title: string;
  readonly message: string;
  readonly canRetry: boolean;
  readonly requiresAuth: boolean;
}

/**
 * Normalizes any network, server, or runtime error into a calm, generic,
 * user-safe message suitable for production UI (never exposing URLs, SQL, or stack details).
 */
export function toUserFacingError(error: unknown): UserFacingError {
  if (import.meta.env.DEV && error) {
    console.error('[cohab] handled error:', error);
  }

  if (error instanceof ApiClientError) {
    switch (error.kind) {
      case 'OFFLINE':
        return {
          title: "You're offline",
          message: 'Check your internet connection and try again.',
          canRetry: true,
          requiresAuth: false,
        };

      case 'UNAUTHORIZED':
        return {
          title: 'Sign in required',
          message: 'Your session ended or you are not signed in yet.',
          canRetry: false,
          requiresAuth: true,
        };

      case 'FORBIDDEN':
        return {
          title: 'Access restricted',
          message: "You don't have permission to perform this action.",
          canRetry: false,
          requiresAuth: false,
        };

      case 'CONFLICT':
        return {
          title: 'Already updated',
          message: 'This information changed recently. Refresh and try again.',
          canRetry: true,
          requiresAuth: false,
        };

      case 'VALIDATION_ERROR':
        return {
          title: 'Check your details',
          message: error.message || 'Some fields need attention before saving.',
          canRetry: false,
          requiresAuth: false,
        };

      case 'BACKEND_NOT_CONFIGURED':
      case 'NETWORK_ERROR':
      case 'SERVICE_UNAVAILABLE':
      case 'SERVER_ERROR':
        return {
          title: 'Something went wrong',
          message: "We're having trouble connecting right now. Please try again shortly.",
          canRetry: true,
          requiresAuth: false,
        };

      default: {
        const _exhaustive: never = error.kind;
        return _exhaustive;
      }
    }
  }

  return {
    title: 'Something went wrong',
    message: 'An unexpected error occurred. Please try again.',
    canRetry: true,
    requiresAuth: false,
  };
}
