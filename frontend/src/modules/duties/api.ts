import { apiRequest } from '@/shared/api/client';
import type { DutyAssignmentItem } from '@/shared/types/domain';

export interface CreateDutyPayload {
  readonly title: string;
  readonly assignedMemberId: string;
  readonly assignedDate: string;
  readonly difficultyPoints: number;
}

export function fetchDuties(): Promise<readonly DutyAssignmentItem[]> {
  return apiRequest<readonly DutyAssignmentItem[]>('/rooms/current/duties');
}

export function createDutyAssignment(
  payload: CreateDutyPayload,
): Promise<{ assignment: DutyAssignmentItem }> {
  return apiRequest<{ assignment: DutyAssignmentItem }>('/rooms/current/duties/assignments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function completeDutyAssignment(
  assignmentId: string,
): Promise<{ id: string; status: 'COMPLETED' }> {
  return apiRequest<{ id: string; status: 'COMPLETED' }>(
    `/rooms/current/duties/assignments/${encodeURIComponent(assignmentId)}/complete`,
    { method: 'POST' },
  );
}
