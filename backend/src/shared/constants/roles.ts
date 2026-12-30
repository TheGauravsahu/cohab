export const ROOM_ROLES = {
  ROOM_HEAD: 'ROOM_HEAD',
  MEMBER: 'MEMBER',
} as const;

export type RoomRole = (typeof ROOM_ROLES)[keyof typeof ROOM_ROLES];

export function isRoomHead(role: RoomRole): boolean {
  return role === ROOM_ROLES.ROOM_HEAD;
}
