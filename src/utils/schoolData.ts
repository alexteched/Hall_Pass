import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  IAS_ROOMS,
  clampStr,
  emailToKey,
  sanitizeId,
  type CampusWing,
  type Classroom,
  type Destination,
  type HallPass,
  type SchoolConfig,
  type StaffDirectoryEntry,
  type Student,
  type UserProfile,
  type UserRole,
  type WaitlistEntry,
} from '../types';

export const DEFAULT_SCHOOL_CONFIG: SchoolConfig = {
  schoolName: 'International American School of Cancún',
  allowedDomain: '',
  strictDomainEnforcement: false,
  schoolHoursEnabled: true,
  schoolHoursStart: '07:30',
  schoolHoursEnd: '15:30',
  defaultRoomPassLimit: 2,
  seeded: false,
};

export async function fetchOrCreateSchoolConfig(): Promise<SchoolConfig> {
  const path = 'schoolConfig/main';
  try {
    const ref = doc(db, 'schoolConfig', 'main');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as SchoolConfig;
    }
    const initialPayload = {
      ...DEFAULT_SCHOOL_CONFIG,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initialPayload);
    return DEFAULT_SCHOOL_CONFIG;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface AccessResolutionResult {
  authorized: boolean;
  reason?: string;
  profile?: UserProfile;
  config: SchoolConfig;
}

export async function syncUserAccessAndRole(
  firebaseUser: User
): Promise<AccessResolutionResult> {
  const email = (firebaseUser.email || '').trim().toLowerCase();
  if (!email || !firebaseUser.emailVerified) {
    return {
      authorized: false,
      reason: 'A verified Google Workspace email address is required to sign in.',
      config: DEFAULT_SCHOOL_CONFIG,
    };
  }

  const config = await fetchOrCreateSchoolConfig();
  const isBootstrapped = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const domainPart = email.split('@')[1] || '';
  const allowedDomain = config.allowedDomain.trim().toLowerCase();

  if (
    !isBootstrapped &&
    config.strictDomainEnforcement &&
    allowedDomain !== '' &&
    domainPart !== allowedDomain
  ) {
    return {
      authorized: false,
      reason: `Access is restricted to @${allowedDomain} Google Workspace accounts. You signed in with ${email}.`,
      config,
    };
  }

  const uid = sanitizeId(firebaseUser.uid);
  const emailKey = emailToKey(email);

  let isAdminUser = isBootstrapped;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      isAdminUser = true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
  }

  let directoryEntry: StaffDirectoryEntry | null = null;
  try {
    const dirSnap = await getDoc(doc(db, 'staffDirectory', emailKey));
    if (dirSnap.exists()) {
      directoryEntry = {
        id: dirSnap.id,
        ...(dirSnap.data() as Omit<StaffDirectoryEntry, 'id'>),
      };
      if (!directoryEntry.active && !isBootstrapped) {
        return {
          authorized: false,
          reason: 'Your staff account has been deactivated by a school administrator.',
          config,
        };
      }
      if (directoryEntry.role === 'admin' && directoryEntry.active) {
        isAdminUser = true;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `staffDirectory/${emailKey}`);
  }

  let existingProfile: UserProfile | null = null;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      existingProfile = userSnap.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  const resolvedRole: UserRole = isAdminUser
    ? 'admin'
    : directoryEntry?.role === 'teacher'
      ? 'teacher'
      : existingProfile?.role === 'admin'
        ? 'admin'
        : 'teacher';

  const displayName = clampStr(
    directoryEntry?.displayName ||
      existingProfile?.displayName ||
      firebaseUser.displayName ||
      email.split('@')[0],
    100
  );
  const assignedRoom = clampStr(
    directoryEntry?.assignedRoom ?? existingProfile?.assignedRoom ?? (resolvedRole === 'admin' ? 'Main Office' : 'Room 1'),
    40
  );
  const assignedWing = clampStr(
    directoryEntry?.assignedWing ?? existingProfile?.assignedWing ?? (resolvedRole === 'admin' ? 'admin-wing' : 'north-wing'),
    40
  );
  const photoUrl = clampStr(firebaseUser.photoURL || '', 500);

  if (resolvedRole === 'admin') {
    try {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          email: clampStr(email, 160),
          displayName,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${uid}`);
    }
  }

  try {
    const userRef = doc(db, 'users', uid);
    if (!existingProfile) {
      const createPayload: Record<string, unknown> = {
        uid,
        email: clampStr(email, 160),
        displayName,
        role: resolvedRole,
        assignedRoom,
        assignedWing,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) {
        createPayload.photoUrl = photoUrl;
      }
      await setDoc(userRef, createPayload);
    } else if (existingProfile.role !== resolvedRole && isAdminUser) {
      await updateDoc(userRef, {
        role: resolvedRole,
        displayName,
        assignedRoom,
        assignedWing,
        ...(photoUrl ? { photoUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        assignedRoom,
        assignedWing,
        ...(photoUrl ? { photoUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  try {
    const pubRef = doc(db, 'facultyPublic', uid);
    await setDoc(pubRef, {
      uid,
      displayName,
      role: resolvedRole,
      assignedRoom,
      assignedWing,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `facultyPublic/${uid}`);
  }

  let resolvedConfig = config;
  if (
    resolvedRole === 'admin' &&
    config.schoolName === 'Oakridge Prep Academy'
  ) {
    try {
      await updateDoc(doc(db, 'schoolConfig', 'main'), {
        schoolName: 'International American School of Cancún',
        updatedAt: serverTimestamp(),
      });
      resolvedConfig = {
        ...config,
        schoolName: 'International American School of Cancún',
      };
    } catch {
      // Keep fetched config if update is deferred
    }
  }

  return {
    authorized: true,
    config: resolvedConfig,
    profile: {
      uid,
      email,
      displayName,
      role: resolvedRole,
      assignedRoom,
      assignedWing,
      photoUrl,
    },
  };
}

export async function saveSchoolConfig(config: SchoolConfig): Promise<void> {
  const path = 'schoolConfig/main';
  try {
    await updateDoc(doc(db, 'schoolConfig', 'main'), {
      schoolName: clampStr(config.schoolName, 100) || 'School Campus',
      allowedDomain: clampStr(config.allowedDomain.toLowerCase().replace(/^@/, ''), 100),
      strictDomainEnforcement: Boolean(config.strictDomainEnforcement),
      schoolHoursEnabled: Boolean(config.schoolHoursEnabled),
      schoolHoursStart: config.schoolHoursStart,
      schoolHoursEnd: config.schoolHoursEnd,
      defaultRoomPassLimit: Math.min(20, Math.max(1, Math.round(config.defaultRoomPassLimit))),
      seeded: Boolean(config.seeded),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedSampleSchoolData(
  actorUid: string,
  actorName: string
): Promise<void> {
  const path = 'schoolConfig/main';
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const destinations: Array<{ id: string } & Omit<Destination, 'id' | 'updatedAt'>> = [
      { id: 'dest_restroom', name: 'Restroom', zone: 'central-hall', defaultLimitMinutes: 5, maxConcurrent: 4, active: true },
      { id: 'dest_nurse', name: 'Nurse / Health Suite', zone: 'health-suite', defaultLimitMinutes: 10, maxConcurrent: 3, active: true },
      { id: 'dest_library', name: 'Library / Media Center', zone: 'media-center', defaultLimitMinutes: 15, maxConcurrent: 6, active: true },
      { id: 'dest_office', name: 'Main Office / Counselor', zone: 'admin-wing', defaultLimitMinutes: 12, maxConcurrent: 4, active: true },
      { id: 'dest_cafeteria', name: 'Cafeteria', zone: 'admin-wing', defaultLimitMinutes: 15, maxConcurrent: 10, active: true },
      { id: 'dest_computer_lab', name: 'Computer Lab', zone: 'admin-wing', defaultLimitMinutes: 15, maxConcurrent: 6, active: true },
      { id: 'dest_art_room', name: 'Art Room', zone: 'north-wing', defaultLimitMinutes: 15, maxConcurrent: 6, active: true },
      { id: 'dest_science_lab', name: 'Science Lab', zone: 'media-center', defaultLimitMinutes: 15, maxConcurrent: 6, active: true },
      { id: 'dest_mpr', name: 'MPR', zone: 'health-suite', defaultLimitMinutes: 15, maxConcurrent: 10, active: true },
      { id: 'dest_music_room', name: 'Music Room', zone: 'central-hall', defaultLimitMinutes: 15, maxConcurrent: 6, active: true },
    ];

    destinations.forEach((d) => {
      batch.set(doc(db, 'destinations', d.id), {
        name: d.name,
        zone: d.zone,
        defaultLimitMinutes: d.defaultLimitMinutes,
        maxConcurrent: d.maxConcurrent,
        active: d.active,
        updatedAt: now,
      });
    });

    const uid = sanitizeId(actorUid);
    const teacher = clampStr(actorName, 100);

    IAS_ROOMS.forEach((room) => {
      batch.set(doc(db, 'classes', room.id), {
        name: room.defaultClassName,
        roomNumber: room.roomNumber,
        wing: room.wing,
        teacherUid: uid,
        teacherName: teacher,
        maxConcurrentPasses: 2,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
    });

    const students: Array<{ id: string } & Omit<Student, 'id' | 'updatedAt'>> = [
      { id: 'stu_maya_chen', firstName: 'Maya', lastName: 'Chen', grade: '11', classId: 'class_room_1', weeklyPassCount: 2, active: true },
      { id: 'stu_liam_patel', firstName: 'Liam', lastName: 'Patel', grade: '11', classId: 'class_room_1', weeklyPassCount: 1, active: true },
      { id: 'stu_sofia_morales', firstName: 'Sofia', lastName: 'Morales', grade: '11', classId: 'class_room_1', weeklyPassCount: 4, active: true },
      { id: 'stu_noah_brooks', firstName: 'Noah', lastName: 'Brooks', grade: '10', classId: 'class_room_2', weeklyPassCount: 1, active: true },
    ];

    students.forEach((s) => {
      batch.set(doc(db, 'students', s.id), {
        firstName: s.firstName,
        lastName: s.lastName,
        grade: s.grade,
        classId: s.classId,
        weeklyPassCount: s.weeklyPassCount,
        active: s.active,
        updatedAt: now,
      });
    });

    batch.update(doc(db, 'schoolConfig', 'main'), {
      seeded: true,
      updatedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAllIasRooms(
  actorUid: string,
  actorName: string
): Promise<{ classroomsAdded: number; destinationsAdded: number }> {
  const path = 'classes';
  try {
    const [existingClassSnap, existingDestSnap] = await Promise.all([
      getDocs(collection(db, 'classes')),
      getDocs(collection(db, 'destinations')),
    ]);

    const existingClassById = new Map(
      existingClassSnap.docs.map((d) => [d.id, d.data()])
    );
    const existingRoomNames = new Set(
      existingClassSnap.docs.map((d) =>
        String(d.data().roomNumber || '').trim().toLowerCase()
      )
    );

    const existingDestById = new Map(
      existingDestSnap.docs.map((d) => [d.id, d.data()])
    );
    const existingDestNames = new Set(
      existingDestSnap.docs.map((d) =>
        String(d.data().name || '').trim().toLowerCase()
      )
    );

    const batch = writeBatch(db);
    const now = serverTimestamp();
    const uid = sanitizeId(actorUid);
    const teacher = clampStr(actorName, 100);
    let classroomsAdded = 0;
    let destinationsAdded = 0;
    let updatedExisting = false;

    IAS_ROOMS.forEach((room) => {
      const existingCls = existingClassById.get(room.id);
      if (
        !existingCls &&
        !existingRoomNames.has(room.roomNumber.toLowerCase())
      ) {
        batch.set(doc(db, 'classes', room.id), {
          name: room.defaultClassName,
          roomNumber: room.roomNumber,
          wing: room.wing,
          teacherUid: uid,
          teacherName: teacher,
          maxConcurrentPasses: 2,
          active: true,
          createdAt: now,
          updatedAt: now,
        });
        classroomsAdded += 1;
      } else if (existingCls && existingCls.wing !== room.wing) {
        batch.update(doc(db, 'classes', room.id), {
          wing: room.wing,
          updatedAt: now,
        });
        updatedExisting = true;
      }

      if (room.isSpecialDestination) {
        const destId = `dest_${room.id.replace(/^class_/, '')}`;
        const existingDest = existingDestById.get(destId);
        if (
          !existingDest &&
          !existingDestNames.has(room.roomNumber.toLowerCase())
        ) {
          batch.set(doc(db, 'destinations', destId), {
            name: room.roomNumber,
            zone: room.wing,
            defaultLimitMinutes: room.defaultLimitMinutes ?? 15,
            maxConcurrent: room.maxConcurrent ?? 6,
            active: true,
            updatedAt: now,
          });
          destinationsAdded += 1;
        } else if (existingDest && existingDest.zone !== room.wing) {
          batch.update(doc(db, 'destinations', destId), {
            zone: room.wing,
            updatedAt: now,
          });
          updatedExisting = true;
        }
      }
    });

    if (classroomsAdded > 0 || destinationsAdded > 0 || updatedExisting) {
      await batch.commit();
    }

    return { classroomsAdded, destinationsAdded };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function issueHallPass(params: {
  student: Student;
  classroom: Classroom;
  destination: Destination;
  teacherUid: string;
  teacherName: string;
  durationMinutes: number;
}): Promise<void> {
  const passRef = doc(collection(db, 'passes'));
  const path = `passes/${passRef.id}`;
  const duration = Math.min(120, Math.max(1, Math.round(params.durationMinutes)));
  const expiresAtMs = Date.now() + duration * 60 * 1000;

  try {
    const batch = writeBatch(db);
    batch.set(passRef, {
      studentId: sanitizeId(params.student.id),
      studentName: clampStr(`${params.student.firstName} ${params.student.lastName}`, 120),
      classId: sanitizeId(params.classroom.id),
      roomNumber: clampStr(params.classroom.roomNumber, 30),
      originWing: params.classroom.wing,
      teacherUid: sanitizeId(params.teacherUid),
      teacherName: clampStr(params.teacherName, 100),
      destinationId: sanitizeId(params.destination.id),
      destinationName: clampStr(params.destination.name, 60),
      destinationZone: params.destination.zone,
      status: 'active',
      issuedAt: serverTimestamp(),
      durationMinutes: duration,
      expiresAtMs,
      escalated: false,
      adminNote: '',
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'students', params.student.id), {
      weeklyPassCount: (params.student.weeklyPassCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function returnHallPass(passId: string): Promise<void> {
  const path = `passes/${passId}`;
  try {
    await updateDoc(doc(db, 'passes', passId), {
      status: 'returned',
      returnedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function escalateHallPass(passId: string): Promise<void> {
  const path = `passes/${passId}`;
  try {
    await updateDoc(doc(db, 'passes', passId), {
      escalated: true,
      escalatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function extendHallPass(
  passId: string,
  currentDuration: number,
  currentExpiresAtMs: number,
  addMinutes: number
): Promise<void> {
  const path = `passes/${passId}`;
  const nextDuration = Math.min(120, currentDuration + addMinutes);
  const baseMs = Math.max(Date.now(), currentExpiresAtMs);
  const nextExpiresAtMs = baseMs + addMinutes * 60 * 1000;
  try {
    await updateDoc(doc(db, 'passes', passId), {
      durationMinutes: nextDuration,
      expiresAtMs: nextExpiresAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminResolvePass(
  passId: string,
  status: 'returned' | 'overtime_closed',
  adminNote: string
): Promise<void> {
  const path = `passes/${passId}`;
  try {
    await updateDoc(doc(db, 'passes', passId), {
      status,
      returnedAt: serverTimestamp(),
      adminNote: clampStr(adminNote, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addToWaitlist(params: {
  classId: string;
  student: Student;
  destination: Destination;
  requestedByUid: string;
}): Promise<void> {
  const entryRef = doc(collection(db, 'waitlist'));
  const path = `waitlist/${entryRef.id}`;
  try {
    await setDoc(entryRef, {
      classId: sanitizeId(params.classId),
      studentId: sanitizeId(params.student.id),
      studentName: clampStr(`${params.student.firstName} ${params.student.lastName}`, 120),
      destinationId: sanitizeId(params.destination.id),
      destinationName: clampStr(params.destination.name, 60),
      requestedByUid: sanitizeId(params.requestedByUid),
      status: 'waiting',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function promoteWaitlistEntry(params: {
  entry: WaitlistEntry;
  student: Student;
  classroom: Classroom;
  destination: Destination;
  teacherUid: string;
  teacherName: string;
}): Promise<void> {
  const passRef = doc(collection(db, 'passes'));
  const path = `passes/${passRef.id}`;
  const duration = Math.min(120, Math.max(1, params.destination.defaultLimitMinutes));
  const expiresAtMs = Date.now() + duration * 60 * 1000;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'waitlist', params.entry.id), {
      status: 'promoted',
      updatedAt: serverTimestamp(),
    });
    batch.set(passRef, {
      studentId: sanitizeId(params.student.id),
      studentName: clampStr(`${params.student.firstName} ${params.student.lastName}`, 120),
      classId: sanitizeId(params.classroom.id),
      roomNumber: clampStr(params.classroom.roomNumber, 30),
      originWing: params.classroom.wing,
      teacherUid: sanitizeId(params.teacherUid),
      teacherName: clampStr(params.teacherName, 100),
      destinationId: sanitizeId(params.destination.id),
      destinationName: clampStr(params.destination.name, 60),
      destinationZone: params.destination.zone,
      status: 'active',
      issuedAt: serverTimestamp(),
      durationMinutes: duration,
      expiresAtMs,
      escalated: false,
      adminNote: '',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'students', params.student.id), {
      weeklyPassCount: (params.student.weeklyPassCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cancelWaitlistEntry(entryId: string): Promise<void> {
  const path = `waitlist/${entryId}`;
  try {
    await updateDoc(doc(db, 'waitlist', entryId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertDestination(
  id: string | null,
  input: {
    name: string;
    zone: CampusWing;
    defaultLimitMinutes: number;
    maxConcurrent: number;
    active: boolean;
  }
): Promise<void> {
  const targetRef = id ? doc(db, 'destinations', sanitizeId(id)) : doc(collection(db, 'destinations'));
  const path = `destinations/${targetRef.id}`;
  try {
    await setDoc(targetRef, {
      name: clampStr(input.name, 60),
      zone: input.zone,
      defaultLimitMinutes: Math.min(120, Math.max(1, Math.round(input.defaultLimitMinutes))),
      maxConcurrent: Math.min(50, Math.max(1, Math.round(input.maxConcurrent))),
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertClassroom(
  id: string | null,
  input: {
    name: string;
    roomNumber: string;
    wing: CampusWing;
    teacherUid: string;
    teacherName: string;
    maxConcurrentPasses: number;
    active: boolean;
  }
): Promise<void> {
  const targetRef = id ? doc(db, 'classes', sanitizeId(id)) : doc(collection(db, 'classes'));
  const path = `classes/${targetRef.id}`;
  try {
    if (id) {
      await updateDoc(targetRef, {
        name: clampStr(input.name, 80),
        roomNumber: clampStr(input.roomNumber, 30),
        wing: input.wing,
        teacherUid: sanitizeId(input.teacherUid),
        teacherName: clampStr(input.teacherName, 100),
        maxConcurrentPasses: Math.min(20, Math.max(1, Math.round(input.maxConcurrentPasses))),
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(targetRef, {
        name: clampStr(input.name, 80),
        roomNumber: clampStr(input.roomNumber, 30),
        wing: input.wing,
        teacherUid: sanitizeId(input.teacherUid),
        teacherName: clampStr(input.teacherName, 100),
        maxConcurrentPasses: Math.min(20, Math.max(1, Math.round(input.maxConcurrentPasses))),
        active: Boolean(input.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertStudent(
  id: string | null,
  input: {
    firstName: string;
    lastName: string;
    grade: string;
    classId: string;
    weeklyPassCount?: number;
    active: boolean;
  }
): Promise<void> {
  const targetRef = id ? doc(db, 'students', sanitizeId(id)) : doc(collection(db, 'students'));
  const path = `students/${targetRef.id}`;
  try {
    await setDoc(targetRef, {
      firstName: clampStr(input.firstName, 60),
      lastName: clampStr(input.lastName, 60),
      grade: clampStr(input.grade, 20),
      classId: sanitizeId(input.classId),
      weeklyPassCount: Math.max(0, Math.round(input.weeklyPassCount ?? 0)),
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bulkImportStudents(
  classId: string,
  rows: Array<{ firstName: string; lastName: string; grade: string }>
): Promise<number> {
  const cleanRows = rows
    .filter((r) => r.firstName.trim() && r.lastName.trim())
    .slice(0, 100);
  if (cleanRows.length === 0) return 0;

  const path = 'students';
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    cleanRows.forEach((row) => {
      const ref = doc(collection(db, 'students'));
      batch.set(ref, {
        firstName: clampStr(row.firstName, 60),
        lastName: clampStr(row.lastName, 60),
        grade: clampStr(row.grade || '10', 20),
        classId: sanitizeId(classId),
        weeklyPassCount: 0,
        active: true,
        updatedAt: now,
      });
    });
    await batch.commit();
    return cleanRows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertStaffDirectoryEntry(input: {
  email: string;
  role: UserRole;
  displayName: string;
  assignedRoom: string;
  assignedWing: string;
  active: boolean;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const key = emailToKey(email);
  const path = `staffDirectory/${key}`;
  try {
    await setDoc(doc(db, 'staffDirectory', key), {
      email: clampStr(email, 160),
      role: input.role,
      displayName: clampStr(input.displayName, 100),
      assignedRoom: clampStr(input.assignedRoom, 40),
      assignedWing: clampStr(input.assignedWing, 40),
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffDirectoryEntry(emailKey: string): Promise<void> {
  const path = `staffDirectory/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'staffDirectory', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
