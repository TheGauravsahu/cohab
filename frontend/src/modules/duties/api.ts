import { apiRequest } from '@/shared/api/client';
import type {
  DutyAssignmentItem,
  DutySwapsResponse,
  DutyTemplateItem,
} from '@/shared/types/domain';

export interface CreateDutyPayload {
  readonly title: string;
  readonly assignedMemberId: string;
  readonly assignedDate: string;
  readonly difficultyPoints: number;
}

export function fetchDuties(): Promise<readonly DutyAssignmentItem[]> {
  return apiRequest<readonly DutyAssignmentItem[]>('/rooms/current/duties');
}

export function fetchDutyTemplates(): Promise<readonly DutyTemplateItem[]> {
  return apiRequest<readonly DutyTemplateItem[]>('/rooms/current/duties/templates');
}

export function fetchDutySwaps(): Promise<DutySwapsResponse> {
  return apiRequest<DutySwapsResponse>('/rooms/current/duties/swaps');
}

export function autoAssignDuties(input: {
  readonly templateKey: string;
  readonly month: string;
}): Promise<{ assignments: readonly DutyAssignmentItem[] }> {
  return apiRequest<{ assignments: readonly DutyAssignmentItem[] }>(
    '/rooms/current/duties/auto-assign',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function reassignDutyAssignment(input: {
  readonly assignmentId: string;
  readonly targetMemberId: string;
}): Promise<{ assignment: DutyAssignmentItem }> {
  return apiRequest<{ assignment: DutyAssignmentItem }>(
    `/rooms/current/duties/assignments/${encodeURIComponent(input.assignmentId)}/reassign`,
    {
      method: 'POST',
      body: JSON.stringify({ targetMemberId: input.targetMemberId }),
    },
  );
}

export function removeDutyAssignment(assignmentId: string): Promise<{
  id: string;
  removed: true;
}> {
  return apiRequest<{ id: string; removed: true }>(
    `/rooms/current/duties/assignments/${encodeURIComponent(assignmentId)}`,
    { method: 'DELETE' },
  );
}

export function exemptMemberFromDuties(input: {
  readonly memberId: string;
  readonly startDate: string;
  readonly endDate: string;
}): Promise<{ availabilityId: string; reassignedCount: number }> {
  return apiRequest<{ availabilityId: string; reassignedCount: number }>(
    '/rooms/current/duties/exemptions',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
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

export function swapDutyAssignment(input: {
  readonly assignmentId: string;
  readonly targetMemberId: string;
}): Promise<{ assignment: DutyAssignmentItem; resolution: 'CREATED_DUE' | 'SETTLED_DUE' }> {
  return apiRequest<{ assignment: DutyAssignmentItem; resolution: 'CREATED_DUE' | 'SETTLED_DUE' }>(
    `/rooms/current/duties/assignments/${encodeURIComponent(input.assignmentId)}/swap`,
    {
      method: 'POST',
      body: JSON.stringify({ targetMemberId: input.targetMemberId }),
    },
  );
}
