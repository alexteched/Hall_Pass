export type CampusWing =
  | 'north-wing'
  | 'south-wing'
  | 'central-hall'
  | 'health-suite'
  | 'media-center'
  | 'admin-wing';

export type UserRole = 'admin' | 'teacher';

export interface SchoolConfig {
  schoolName: string;
  allowedDomain: string;
  strictDomainEnforcement: boolean;
  schoolHoursEnabled: boolean;
  schoolHoursStart: string;
  schoolHoursEnd: string;
  defaultRoomPassLimit: number;
  seeded: boolean;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedRoom: string;
  assignedWing: string;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FacultyPublic {
  uid: string;
  displayName: string;
  role: UserRole;
  assignedRoom: string;
  assignedWing: string;
  updatedAt?: unknown;
}

export interface StaffDirectoryEntry {
  id: string;
  email: string;
  role: UserRole;
  displayName: string;
  assignedRoom: string;
  assignedWing: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface Destination {
  id: string;
  name: string;
  zone: CampusWing;
  defaultLimitMinutes: number;
  maxConcurrent: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface Classroom {
  id: string;
  name: string;
  roomNumber: string;
  wing: CampusWing;
  teacherUid: string;
  teacherName: string;
  maxConcurrentPasses: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  firstName: string;
  lastName: string;
  grade: string;
  classId: string;
  weeklyPassCount: number;
  active: boolean;
  updatedAt?: unknown;
}

export type PassStatus = 'active' | 'returned' | 'overtime_closed';

export interface HallPass {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  roomNumber: string;
  originWing: CampusWing;
  teacherUid: string;
  teacherName: string;
  destinationId: string;
  destinationName: string;
  destinationZone: CampusWing;
  status: PassStatus;
  issuedAt?: { toMillis?: () => number; seconds?: number } | null;
  durationMinutes: number;
  expiresAtMs: number;
  returnedAt?: { toMillis?: () => number; seconds?: number } | null;
  escalated: boolean;
  escalatedAt?: { toMillis?: () => number; seconds?: number } | null;
  adminNote: string;
  updatedAt?: unknown;
}

export type WaitlistStatus = 'waiting' | 'promoted' | 'cancelled';

export interface WaitlistEntry {
  id: string;
  classId: string;
  studentId: string;
  studentName: string;
  destinationId: string;
  destinationName: string;
  requestedByUid: string;
  status: WaitlistStatus;
  createdAt?: { toMillis?: () => number; seconds?: number } | null;
  updatedAt?: unknown;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'alexmachholz@gmail.com';

export interface IasRoomOption {
  id: string;
  roomNumber: string;
  defaultClassName: string;
  wing: CampusWing;
  isSpecialDestination?: boolean;
  defaultLimitMinutes?: number;
  maxConcurrent?: number;
}

export const IAS_ROOMS: IasRoomOption[] = [
  ...Array.from({ length: 10 }, (_, idx) => {
    const num = idx + 1;
    return {
      id: `class_room_${num}`,
      roomNumber: `Room ${num}`,
      defaultClassName: `Room ${num} Class`,
      wing: 'north-wing' as CampusWing,
    };
  }),
  {
    id: 'class_art_room',
    roomNumber: 'Art Room',
    defaultClassName: 'Art Room',
    wing: 'north-wing',
    isSpecialDestination: true,
    defaultLimitMinutes: 15,
    maxConcurrent: 6,
  },
  ...Array.from({ length: 5 }, (_, idx) => {
    const num = idx + 12;
    return {
      id: `class_room_${num}`,
      roomNumber: `Room ${num}`,
      defaultClassName: `Room ${num} Class`,
      wing: 'south-wing' as CampusWing,
    };
  }),
  {
    id: 'class_science_lab',
    roomNumber: 'Science Lab',
    defaultClassName: 'Science Lab',
    wing: 'media-center',
    isSpecialDestination: true,
    defaultLimitMinutes: 15,
    maxConcurrent: 6,
  },
  {
    id: 'class_computer_lab',
    roomNumber: 'Computer Lab',
    defaultClassName: 'Computer Lab',
    wing: 'admin-wing',
    isSpecialDestination: true,
    defaultLimitMinutes: 15,
    maxConcurrent: 6,
  },
  {
    id: 'class_cafeteria',
    roomNumber: 'Cafeteria',
    defaultClassName: 'Cafeteria',
    wing: 'admin-wing',
    isSpecialDestination: true,
    defaultLimitMinutes: 15,
    maxConcurrent: 10,
  },
  {
    id: 'class_mpr',
    roomNumber: 'MPR',
    defaultClassName: 'Multi-Purpose Room (MPR)',
    wing: 'health-suite',
    isSpecialDestination: true,
    defaultLimitMinutes: 15,
    maxConcurrent: 10,
  },
  {
    id: 'class_music_room',
    roomNumber: 'Music Room',
    defaultClassName: 'Music Room',
    wing: 'central-hall',
    isSpecialDestination: true,
    defaultLimitMinutes: 15,
    maxConcurrent: 6,
  },
];

export function sortClassroomsByRoom(list: Classroom[]): Classroom[] {
  const orderIndex = new Map<string, number>(
    IAS_ROOMS.map((r, i) => [r.roomNumber.toLowerCase(), i])
  );
  return [...list].sort((a, b) => {
    const ia = orderIndex.get(a.roomNumber.toLowerCase());
    const ib = orderIndex.get(b.roomNumber.toLowerCase());
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia !== undefined) return -1;
    if (ib !== undefined) return 1;
    return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
  });
}

export type CampusFloor = '2nd-floor' | '1st-floor' | 'ground-floor';

export type CampusFilter = 'all' | CampusFloor | CampusWing;

export const FLOOR_META: Array<{
  id: CampusFloor;
  level: string;
  label: string;
  summary: string;
  wings: CampusWing[];
}> = [
  {
    id: '2nd-floor',
    level: 'L2',
    label: '2nd Floor',
    summary: 'Science Lab · Rooms 12–16 · Library',
    wings: ['media-center', 'south-wing'],
  },
  {
    id: '1st-floor',
    level: 'L1',
    label: '1st Floor',
    summary: 'Rooms 1–10 · Art Room · Music Room · Restrooms',
    wings: ['north-wing', 'central-hall'],
  },
  {
    id: 'ground-floor',
    level: 'G',
    label: 'Ground Floor',
    summary: 'Office · Cafeteria · Computer Lab · Nurse · MPR',
    wings: ['admin-wing', 'health-suite'],
  },
];

export function getFloorForWing(wing: CampusWing): CampusFloor {
  if (wing === 'south-wing' || wing === 'media-center') return '2nd-floor';
  if (wing === 'north-wing' || wing === 'central-hall') return '1st-floor';
  return 'ground-floor';
}

export const WING_META: Record<
  CampusWing,
  { label: string; shortLabel: string; floor: CampusFloor; description: string }
> = {
  'media-center': {
    label: '2nd Floor · Science Lab & Media',
    shortLabel: '2nd · Science Lab',
    floor: '2nd-floor',
    description: 'Science Lab & Library / Media Center',
  },
  'south-wing': {
    label: '2nd Floor · Classrooms',
    shortLabel: '2nd · Rooms 12–16',
    floor: '2nd-floor',
    description: 'Rooms 12–16',
  },
  'north-wing': {
    label: '1st Floor · Classrooms & Art',
    shortLabel: '1st · Rooms 1–10/Art',
    floor: '1st-floor',
    description: 'Rooms 1–10 & Art Room',
  },
  'central-hall': {
    label: '1st Floor · Restrooms & Music',
    shortLabel: '1st · Restrooms/Music',
    floor: '1st-floor',
    description: 'Restrooms, Lockers & Music Room',
  },
  'admin-wing': {
    label: 'Ground Floor · Office, Cafeteria & Lab',
    shortLabel: 'Ground · Office/Cafe/Lab',
    floor: 'ground-floor',
    description: 'Main Office, Cafeteria & Computer Lab',
  },
  'health-suite': {
    label: 'Ground Floor · Health Suite & MPR',
    shortLabel: 'Ground · Nurse/MPR',
    floor: 'ground-floor',
    description: 'Nurse Station & MPR',
  },
};

export function matchesCampusFilter(wing: CampusWing, filter: CampusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'ground-floor' || filter === '1st-floor' || filter === '2nd-floor') {
    return getFloorForWing(wing) === filter;
  }
  return wing === filter;
}

export function getCampusFilterLabel(filter: CampusFilter): string {
  if (filter === 'all') return 'All Floors';
  const floor = FLOOR_META.find((f) => f.id === filter);
  if (floor) return floor.label;
  return WING_META[filter as CampusWing]?.label ?? 'All Floors';
}

export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

export function clampStr(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export function isWithinSchoolHours(config: SchoolConfig | null, now = new Date()): boolean {
  if (!config || !config.schoolHoursEnabled) return true;
  const [startH, startM] = config.schoolHoursStart.split(':').map(Number);
  const [endH, endM] = config.schoolHoursEnd.split(':').map(Number);
  if (Number.isNaN(startH) || Number.isNaN(endH)) return true;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;
  return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
}

export function formatDurationMMSS(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
