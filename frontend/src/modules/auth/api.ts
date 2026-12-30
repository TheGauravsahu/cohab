import { apiRequest } from '@/shared/api/client';
import type { ActiveSessionUser } from '@/stores/session-store';

export interface LoginPayload {
  readonly username: string;
  readonly password: string;
}

export interface RegisterHeadPayload {
  readonly roomName: string;
  readonly stateCode: string;
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
}

export function fetchCurrentUser(): Promise<{ user: ActiveSessionUser }> {
  return apiRequest<{ user: ActiveSessionUser }>('/auth/me');
}

export function loginUser(payload: LoginPayload): Promise<{ user: ActiveSessionUser }> {
  return apiRequest<{ user: ActiveSessionUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function registerRoomHead(
  payload: RegisterHeadPayload,
): Promise<{ user: ActiveSessionUser }> {
  return apiRequest<{ user: ActiveSessionUser }>('/auth/register-head', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutUser(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
  });
}

export interface ChangePasswordPayload {
  readonly currentPassword: string;
  readonly newPassword: string;
}

export function changePassword(payload: ChangePasswordPayload): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
