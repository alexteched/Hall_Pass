import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Settings,
  ShieldAlert,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  logoutGoogle,
  OperationType,
  signInWithGoogleWorkspace,
  testConnection,
} from './firebase';
import {
  formatDurationMMSS,
  isWithinSchoolHours,
  type CampusWing,
  type Classroom,
  type Destination,
  type FacultyPublic,
  type HallPass,
  type SchoolConfig,
  type StaffDirectoryEntry,
  type Student,
  type UserProfile,
  type UserRole,
  type WaitlistEntry,
} from './types';
import {
  addToWaitlist,
  adminResolvePass,
  bulkImportStudents,
  cancelWaitlistEntry,
  DEFAULT_SCHOOL_CONFIG,
  deleteStaffDirectoryEntry,
  escalateHallPass,
  extendHallPass,
  issueHallPass,
  promoteWaitlistEntry,
  returnHallPass,
  saveSchoolConfig,
  seedSampleSchoolData,
  syncAllIasRooms,
  syncUserAccessAndRole,
  upsertClassroom,
  upsertDestination,
  upsertStaffDirectoryEntry,
  upsertStudent,
} from './utils/schoolData';
import { playOvertimeChime } from './utils/audioAlert';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { LiveMonitorView } from './components/LiveMonitorView';
import { ClassroomBoardView } from './components/ClassroomBoardView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { IssuePassModal } from './components/IssuePassModal';

type NavView =
  | 'live-monitor'
  | 'classroom'
  | 'admin-escalations'
  | 'admin-analytics'
  | 'admin-rosters'
  | 'admin-settings';

function HallPassWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig>(DEFAULT_SCHOOL_CONFIG);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessDeniedReason, setAccessDeniedReason] = useState<string | null>(null);

  // Live collections
  const [activePasses, setActivePasses] = useState<HallPass[]>([]);
  const [historyPasses, setHistoryPasses] = useState<HallPass[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [faculty, setFaculty] = useState<FacultyPublic[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  // UI state
  const [currentView, setCurrentView] = useState<NavView>('live-monitor');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Issue Pass Modal state
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [modalClassId, setModalClassId] = useState<string | undefined>(undefined);
  const [modalStudentId, setModalStudentId] = useState<string | undefined>(undefined);

  // Refs for idempotent alerts & auto-escalation
  const alertedPassIdsRef = useRef<Set<string>>(new Set());
  const escalatingIdsRef = useRef<Set<string>>(new Set());

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAccessDeniedReason(null);
        setAuthReady(true);
        return;
      }

      setAuthLoading(true);
      try {
        const res = await syncUserAccessAndRole(user);
        setSchoolConfig(res.config);
        if (!res.authorized || !res.profile) {
          setProfile(null);
          setAccessDeniedReason(res.reason || 'Access denied.');
        } else {
          setProfile(res.profile);
          setAccessDeniedReason(null);
        }
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to verify Workspace session.'
        );
      } finally {
        setAuthLoading(false);
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // 1-second timer tick for live MM:SS countdowns
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Real-time Firestore listeners (gated on verified profile)
  useEffect(() => {
    if (!authReady || !profile) {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    const uid = profile.uid;
    const isAdmin = profile.role === 'admin';

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'schoolConfig', 'main'),
        (snap) => {
          if (snap.exists()) {
            setSchoolConfig(snap.data() as SchoolConfig);
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, 'schoolConfig/main')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'passes'), where('status', '==', 'active'), limit(100)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HallPass, 'id'>),
          }));
          setActivePasses(items);
          setDataLoading(false);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'passes')
      )
    );

    unsubs.push(
      onSnapshot(
        isAdmin
          ? query(collection(db, 'passes'), orderBy('issuedAt', 'desc'), limit(200))
          : query(collection(db, 'passes'), where('teacherUid', '==', uid), limit(100)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HallPass, 'id'>),
          }));
          setHistoryPasses(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'passes')
      )
    );

    unsubs.push(
      onSnapshot(
        isAdmin
          ? query(collection(db, 'classes'), limit(100))
          : query(collection(db, 'classes'), where('active', '==', true), limit(100)),
        (snap) => {
          setClassrooms(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Classroom, 'id'>),
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'classes')
      )
    );

    unsubs.push(
      onSnapshot(
        isAdmin
          ? query(collection(db, 'students'), limit(250))
          : query(collection(db, 'students'), where('active', '==', true), limit(250)),
        (snap) => {
          setStudents(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Student, 'id'>),
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'students')
      )
    );

    unsubs.push(
      onSnapshot(
        isAdmin
          ? query(collection(db, 'destinations'), limit(50))
          : query(collection(db, 'destinations'), where('active', '==', true), limit(50)),
        (snap) => {
          setDestinations(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Destination, 'id'>),
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'destinations')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'waitlist'), where('status', '==', 'waiting'), limit(100)),
        (snap) => {
          setWaitlist(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<WaitlistEntry, 'id'>),
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'waitlist')
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'facultyPublic'),
          where('role', 'in', ['admin', 'teacher']),
          limit(100)
        ),
        (snap) => {
          setFaculty(
            snap.docs.map((d) => ({
              ...(d.data() as FacultyPublic),
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'facultyPublic')
      )
    );

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'staffDirectory'), limit(100)),
          (snap) => {
            setStaffDirectory(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<StaffDirectoryEntry, 'id'>),
              }))
            );
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'staffDirectory')
        )
      );
    } else {
      setStaffDirectory([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, profile]);

  // Automated Overtime Alert Engine (Chime + Auto-Flag to Admin & Hall Monitor)
  const overduePasses = useMemo(
    () => activePasses.filter((p) => nowMs > p.expiresAtMs),
    [activePasses, nowMs]
  );

  useEffect(() => {
    if (!profile || overduePasses.length === 0) return;

    let shouldChime = false;
    overduePasses.forEach((pass) => {
      if (!alertedPassIdsRef.current.has(pass.id)) {
        alertedPassIdsRef.current.add(pass.id);
        shouldChime = true;
      }
      if (!pass.escalated && !escalatingIdsRef.current.has(pass.id)) {
        escalatingIdsRef.current.add(pass.id);
        escalateHallPass(pass.id).catch(() => {
          escalatingIdsRef.current.delete(pass.id);
        });
      }
    });

    if (shouldChime && !isMuted) {
      playOvertimeChime();
    }
  }, [overduePasses, profile, isMuted]);

  const handleGoogleSignIn = async (domainHint?: string) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogleWorkspace(domainHint);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Workspace sign-in cancelled.'
      );
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logoutGoogle();
    setProfile(null);
    setAccessDeniedReason(null);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <p className="text-sm font-medium text-[#172D5C]/70">
          Initializing IAS Cancún Hall Pass...
        </p>
      </div>
    );
  }

  if (accessDeniedReason && firebaseUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#BF2D32]/10 text-[#BF2D32] shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-[#172D5C]">
                Workspace Access Restricted
              </h2>
              <p className="text-sm text-slate-600">{accessDeniedReason}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-10 text-sm font-medium text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] cursor-pointer"
          >
            Sign Out & Switch Account
          </button>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <LoginScreen
        onSignIn={handleGoogleSignIn}
        isLoading={authLoading}
        authError={authError}
        schoolName={
          schoolConfig.schoolName === 'Oakridge Prep Academy'
            ? 'International American School of Cancún'
            : schoolConfig.schoolName
        }
        configuredDomain={schoolConfig.allowedDomain}
        strictEnforcement={schoolConfig.strictDomainEnforcement}
      />
    );
  }

  const isAdmin = profile.role === 'admin';
  const inSchoolHours = isWithinSchoolHours(schoolConfig, new Date(nowMs));
  const todayPassesCount = Math.max(activePasses.length, historyPasses.length);

  const navItems: Array<{
    id: NavView;
    label: string;
    icon: typeof MapPin;
    badge?: number;
  }> = [
    { id: 'live-monitor', label: 'Live Campus Monitor', icon: MapPin },
    { id: 'classroom', label: 'Classroom Board', icon: LayoutGrid },
    ...(isAdmin
      ? [
          {
            id: 'admin-escalations' as NavView,
            label: 'Overtime Escalations',
            icon: AlertTriangle,
            badge: overduePasses.length,
          },
          {
            id: 'admin-analytics' as NavView,
            label: 'Analytics & Logs',
            icon: BarChart3,
          },
          {
            id: 'admin-rosters' as NavView,
            label: 'Rosters & Destinations',
            icon: Users,
          },
          {
            id: 'admin-settings' as NavView,
            label: 'SSO & School Settings',
            icon: Settings,
          },
        ]
      : []),
  ];

  const activeBreadcrumbLabel =
    navItems.find((n) => n.id === currentView)?.label || 'Live Campus Monitor';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-[#172D5C]">
      {/* Desktop & Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 md:static md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="min-h-16 px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/assets/aistudio/IAS_Logo_transparent_BG_fbd2c2a1.png"
                alt="International American School of Cancún logo"
                className="h-9 w-auto object-contain shrink-0"
              />
              <span className="font-display text-xs leading-tight font-bold text-[#172D5C] line-clamp-2">
                {schoolConfig.schoolName === 'Oakridge Prep Academy'
                  ? 'International American School of Cancún'
                  : schoolConfig.schoolName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden p-1 text-slate-500"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCurrentView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#89C6DF]/20 text-[#172D5C] font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#172D5C]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#172D5C]' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="font-mono-tabular text-xs font-bold text-[#BF2D32]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#172D5C] truncate">
              {profile.displayName}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {profile.role === 'admin' ? 'Administrator' : 'Teacher'} ·{' '}
              {profile.assignedRoom}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {isMuted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  Chime Muted
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  Chime On
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">IAS Cancún Operations</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-semibold text-[#172D5C] truncate">
                {activeBreadcrumbLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              {schoolConfig.schoolHoursEnabled
                ? inSchoolHours
                  ? `School Hours Active · ${schoolConfig.schoolHoursStart}–${schoolConfig.schoolHoursEnd}`
                  : `After Hours · ${schoolConfig.schoolHoursStart}–${schoolConfig.schoolHoursEnd}`
                : '24/7 Tracking Enabled'}
            </span>
            <button
              type="button"
              onClick={() => {
                setModalClassId(undefined);
                setModalStudentId(undefined);
                setIssueModalOpen(true);
              }}
              disabled={classrooms.length === 0 || destinations.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Issue Pass
            </button>
          </div>
        </header>

        {/* Automated Overtime Alert Banner */}
        {overduePasses.length > 0 && (
          <div
            role="alert"
            className="bg-[#BF2D32] text-white px-6 py-2.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-xs font-medium min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#FFF280]" />
              <span className="truncate">
                <strong>
                  {overduePasses.length} Overtime Alert
                  {overduePasses.length > 1 ? 's' : ''}:
                </strong>{' '}
                {overduePasses
                  .slice(0, 3)
                  .map((p) => {
                    const overSec = Math.max(
                      0,
                      Math.floor((nowMs - p.expiresAtMs) / 1000)
                    );
                    return `${p.studentName} (${p.destinationName}, +${formatDurationMMSS(overSec)})`;
                  })
                  .join(' · ')}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setCurrentView(isAdmin ? 'admin-escalations' : 'live-monitor')
                }
                className="px-2.5 py-1 text-xs font-semibold bg-white text-[#BF2D32] rounded hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAdmin ? 'Open Escalations' : 'View Live Monitor'}
              </button>
            </div>
          </div>
        )}

        {/* Active Viewport */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {currentView === 'live-monitor' && (
            <LiveMonitorView
              activePasses={activePasses}
              todayPassesCount={todayPassesCount}
              waitlist={waitlist}
              nowMs={nowMs}
              loading={dataLoading}
              onReturnPass={async (passId) => {
                await returnHallPass(passId);
                showToast('Student marked returned to class.');
              }}
              onExtendPass={async (pass, mins) => {
                await extendHallPass(
                  pass.id,
                  pass.durationMinutes,
                  pass.expiresAtMs,
                  mins
                );
                showToast(`Extended ${pass.studentName}'s pass by +${mins} minutes.`);
              }}
              onOpenIssueModal={() => {
                setModalClassId(undefined);
                setModalStudentId(undefined);
                setIssueModalOpen(true);
              }}
            />
          )}

          {currentView === 'classroom' && (
            <ClassroomBoardView
              profile={profile}
              classrooms={classrooms}
              students={students}
              destinations={destinations}
              activePasses={activePasses}
              waitlist={waitlist}
              nowMs={nowMs}
              isSeeded={schoolConfig.seeded}
              onSelectStudentToIssue={(cId, sId) => {
                setModalClassId(cId);
                setModalStudentId(sId);
                setIssueModalOpen(true);
              }}
              onReturnPass={async (passId) => {
                await returnHallPass(passId);
                showToast('Student checked back into class.');
              }}
              onExtendPass={async (pass, mins) => {
                await extendHallPass(
                  pass.id,
                  pass.durationMinutes,
                  pass.expiresAtMs,
                  mins
                );
                showToast(`Extended ${pass.studentName}'s pass by +${mins}m.`);
              }}
              onPromoteWaitlist={async (entry) => {
                const student = students.find((s) => s.id === entry.studentId);
                const classroom = classrooms.find((c) => c.id === entry.classId);
                const destination = destinations.find(
                  (d) => d.id === entry.destinationId
                );
                if (!student || !classroom || !destination) return;
                await promoteWaitlistEntry({
                  entry,
                  student,
                  classroom,
                  destination,
                  teacherUid: profile.uid,
                  teacherName: profile.displayName,
                });
                showToast(`Promoted ${entry.studentName} from waitlist to active pass.`);
              }}
              onCancelWaitlist={async (entryId) => {
                await cancelWaitlistEntry(entryId);
                showToast('Removed student from waitlist.');
              }}
              onUpdateRoomLimit={async (cls, nextLimit) => {
                await upsertClassroom(cls.id, {
                  name: cls.name,
                  roomNumber: cls.roomNumber,
                  wing: cls.wing,
                  teacherUid: cls.teacherUid,
                  teacherName: cls.teacherName,
                  maxConcurrentPasses: nextLimit,
                  active: cls.active,
                });
                showToast(`Updated ${cls.roomNumber} concurrent pass cap to ${nextLimit}.`);
              }}
              onCreateMyClassroom={async (input) => {
                await upsertClassroom(null, {
                  ...input,
                  teacherUid: profile.uid,
                  teacherName: profile.displayName,
                  active: true,
                });
                showToast(`Created classroom ${input.roomNumber}.`);
              }}
              onAddStudent={async (input) => {
                await upsertStudent(null, {
                  ...input,
                  active: true,
                });
                showToast(`Added ${input.firstName} ${input.lastName} to roster.`);
              }}
              onLoadSampleData={
                isAdmin
                  ? async () => {
                      await seedSampleSchoolData(profile.uid, profile.displayName);
                      showToast('Loaded sample classrooms, destinations, and students.');
                    }
                  : undefined
              }
            />
          )}

          {isAdmin && currentView.startsWith('admin-') && (
            <AdminConsoleView
              activeTab={
                currentView === 'admin-escalations'
                  ? 'escalations'
                  : currentView === 'admin-analytics'
                    ? 'analytics'
                    : currentView === 'admin-rosters'
                      ? 'rosters'
                      : 'settings'
              }
              onChangeTab={(tab) => setCurrentView(`admin-${tab}` as NavView)}
              activePasses={activePasses}
              allPasses={historyPasses}
              classrooms={classrooms}
              students={students}
              destinations={destinations}
              faculty={faculty}
              staffDirectory={staffDirectory}
              schoolConfig={schoolConfig}
              nowMs={nowMs}
              onAdminResolvePass={async (passId, status, note) => {
                await adminResolvePass(passId, status, note);
                showToast('Pass resolved by administrator.');
              }}
              onExtendPass={async (pass, mins) => {
                await extendHallPass(
                  pass.id,
                  pass.durationMinutes,
                  pass.expiresAtMs,
                  mins
                );
                showToast(`Extended pass by +${mins} minutes.`);
              }}
              onSaveSchoolConfig={saveSchoolConfig}
              onUpsertDestination={upsertDestination}
              onUpsertClassroom={upsertClassroom}
              onUpsertStudent={upsertStudent}
              onBulkImportStudents={bulkImportStudents}
              onUpsertStaffDirectory={async (input: {
                email: string;
                role: UserRole;
                displayName: string;
                assignedRoom: string;
                assignedWing: string;
                active: boolean;
              }) => {
                await upsertStaffDirectoryEntry(input);
              }}
              onDeleteStaffDirectory={deleteStaffDirectoryEntry}
              onLoadSampleData={async () => {
                await seedSampleSchoolData(profile.uid, profile.displayName);
              }}
              onSyncIasRooms={() => syncAllIasRooms(profile.uid, profile.displayName)}
            />
          )}
        </main>
      </div>

      {/* Issue Pass / Waitlist Modal */}
      <IssuePassModal
        isOpen={issueModalOpen}
        onClose={() => setIssueModalOpen(false)}
        classrooms={classrooms}
        students={students}
        destinations={destinations}
        activePasses={activePasses}
        waitlist={waitlist}
        schoolConfig={schoolConfig}
        preselectedClassId={modalClassId}
        preselectedStudentId={modalStudentId}
        onIssuePass={async ({ student, classroom, destination, durationMinutes }) => {
          await issueHallPass({
            student,
            classroom,
            destination,
            teacherUid: profile.uid,
            teacherName: profile.displayName,
            durationMinutes,
          });
          showToast(
            `Issued ${durationMinutes}m ${destination.name} pass for ${student.firstName} ${student.lastName}.`
          );
        }}
        onAddToWaitlist={async ({ classId, student, destination }) => {
          await addToWaitlist({
            classId,
            student,
            destination,
            requestedByUid: profile.uid,
          });
          showToast(
            `Added ${student.firstName} ${student.lastName} to waitlist for ${destination.name}.`
          );
        }}
      />

      {/* Non-blocking Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#172D5C] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border-l-4 border-[#89C6DF]"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HallPassWorkspace />
    </ErrorBoundary>
  );
}
