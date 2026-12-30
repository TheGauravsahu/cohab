import { apiRequest } from '@/shared/api/client';
import type {
  ActivityLogItem,
  DutyAssignmentItem,
  MemberBalanceSummary,
  RoomMemberSummary,
  RoomSummary,
} from '@/shared/types/domain';

export interface DashboardResponse {
  readonly room: RoomSummary;
  readonly selfBalance: MemberBalanceSummary;
  readonly todayDuties: readonly DutyAssignmentItem[];
}

export interface RoomOverviewResponse {
  readonly room: RoomSummary;
  readonly members: readonly RoomMemberSummary[];
  readonly activity: readonly ActivityLogItem[];
}

export interface AddMemberPayload {
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
}

export function fetchDashboard(): Promise<DashboardResponse> {
  return apiRequest<DashboardResponse>('/rooms/current/dashboard');
}

export function fetchRoomOverview(): Promise<RoomOverviewResponse> {
  return apiRequest<RoomOverviewResponse>('/rooms/current/overview');
}

export function addRoomMember(
  payload: AddMemberPayload,
): Promise<{ member: RoomMemberSummary }> {
  return apiRequest<{ member: RoomMemberSummary }>('/rooms/current/members', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
