import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Plus,
  Search,
  Shield,
  Upload,
  Trash2,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  IAS_ROOMS,
  WING_META,
  formatDurationMMSS,
  sortClassroomsByRoom,
  type CampusWing,
  type Classroom,
  type Destination,
  type FacultyPublic,
  type HallPass,
  type SchoolConfig,
  type StaffDirectoryEntry,
  type Student,
  type UserRole,
} from '../types';

type AdminTab = 'escalations' | 'analytics' | 'rosters' | 'settings';

interface AdminConsoleViewProps {
  activeTab: AdminTab;
  onChangeTab: (tab: AdminTab) => void;
  activePasses: HallPass[];
  allPasses: HallPass[];
  classrooms: Classroom[];
  students: Student[];
  destinations: Destination[];
  faculty: FacultyPublic[];
  staffDirectory: StaffDirectoryEntry[];
  schoolConfig: SchoolConfig;
  nowMs: number;
  onAdminResolvePass: (
    passId: string,
    status: 'returned' | 'overtime_closed',
    note: string
  ) => Promise<void>;
  onExtendPass: (pass: HallPass, minutes: number) => Promise<void>;
  onSaveSchoolConfig: (config: SchoolConfig) => Promise<void>;
  onUpsertDestination: (
    id: string | null,
    input: {
      name: string;
      zone: CampusWing;
      defaultLimitMinutes: number;
      maxConcurrent: number;
      active: boolean;
    }
  ) => Promise<void>;
  onUpsertClassroom: (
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
  ) => Promise<void>;
  onUpsertStudent: (
    id: string | null,
    input: {
      firstName: string;
      lastName: string;
      grade: string;
      classId: string;
      active: boolean;
    }
  ) => Promise<void>;
  onBulkImportStudents: (
    classId: string,
    rows: Array<{ firstName: string; lastName: string; grade: string }>
  ) => Promise<number>;
  onUpsertStaffDirectory: (input: {
    email: string;
    role: UserRole;
    displayName: string;
    assignedRoom: string;
    assignedWing: string;
    active: boolean;
  }) => Promise<void>;
  onDeleteStaffDirectory: (emailKey: string) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  onSyncIasRooms: () => Promise<{ classroomsAdded: number; destinationsAdded: number }>;
}

export function AdminConsoleView({
  activeTab,
  onChangeTab,
  activePasses,
  allPasses,
  classrooms,
  students,
  destinations,
  faculty,
  staffDirectory,
  schoolConfig,
  nowMs,
  onAdminResolvePass,
  onExtendPass,
  onSaveSchoolConfig,
  onUpsertDestination,
  onUpsertClassroom,
  onUpsertStudent,
  onBulkImportStudents,
  onUpsertStaffDirectory,
  onDeleteStaffDirectory,
  onLoadSampleData,
  onSyncIasRooms,
}: AdminConsoleViewProps) {
  const [notesByPass, setNotesByPass] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Analytics Filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState<string>('all');

  // Config Form State
  const [cfgState, setCfgState] = useState<SchoolConfig>(schoolConfig);

  useEffect(() => {
    setCfgState(schoolConfig);
  }, [schoolConfig]);

  // Destination Form State
  const [destName, setDestName] = useState('');
  const [destZone, setDestZone] = useState<CampusWing>('central-hall');
  const [destMinutes, setDestMinutes] = useState(5);
  const [destCap, setDestCap] = useState(4);

  // Classroom Form State
  const [clsName, setClsName] = useState('');
  const [clsRoom, setClsRoom] = useState('Room 1');
  const [clsWing, setClsWing] = useState<CampusWing>('north-wing');
  const [clsTeacherUid, setClsTeacherUid] = useState(faculty[0]?.uid || '');
  const [clsLimit, setClsLimit] = useState(2);

  useEffect(() => {
    if (!clsTeacherUid && faculty[0]?.uid) {
      setClsTeacherUid(faculty[0].uid);
    }
  }, [faculty, clsTeacherUid]);

  const sortedClassrooms = useMemo(
    () => sortClassroomsByRoom(classrooms),
    [classrooms]
  );

  // CSV Import State
  const [importClassId, setImportClassId] = useState(sortedClassrooms[0]?.id || '');
  const [csvText, setCsvText] = useState('');

  // Staff Directory Form State
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('teacher');
  const [staffRoom, setStaffRoom] = useState('Room 1');
  const [staffWing, setStaffWing] = useState<CampusWing>('north-wing');

  const escalatedPasses = useMemo(
    () =>
      activePasses
        .filter((p) => p.escalated || nowMs > p.expiresAtMs)
        .sort((a, b) => a.expiresAtMs - b.expiresAtMs),
    [activePasses, nowMs]
  );

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return allPasses
      .filter((p) => {
        if (historyStatus !== 'all' && p.status !== historyStatus) return false;
        if (q) {
          const hay =
            `${p.studentName} ${p.roomNumber} ${p.destinationName} ${p.teacherName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 100);
  }, [allPasses, historySearch, historyStatus]);

  const destinationSummary = useMemo(() => {
    const counts = new Map<string, number>();
    allPasses.forEach((p) => {
      counts.set(p.destinationName, (counts.get(p.destinationName) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [allPasses]);

  const frequentStudents = useMemo(
    () =>
      students
        .filter((s) => s.active && s.weeklyPassCount > 0)
        .sort((a, b) => b.weeklyPassCount - a.weeklyPassCount)
        .slice(0, 8),
    [students]
  );

  const exportCsv = () => {
    const header = [
      'Student',
      'Room',
      'Destination',
      'Teacher',
      'Status',
      'DurationMin',
      'Escalated',
      'AdminNote',
    ];
    const rows = filteredHistory.map((p) => [
      `"${p.studentName.replace(/"/g, '""')}"`,
      `"${p.roomNumber.replace(/"/g, '""')}"`,
      `"${p.destinationName.replace(/"/g, '""')}"`,
      `"${p.teacherName.replace(/"/g, '""')}"`,
      p.status,
      String(p.durationMinutes),
      p.escalated ? 'Yes' : 'No',
      `"${(p.adminNote || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hall-pass-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleRunBulkImport = async () => {
    const targetClass = importClassId || classrooms[0]?.id;
    if (!targetClass || !csvText.trim()) return;
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines
      .map((line) => {
        const parts = line.split(',').map((p) => p.trim());
        return {
          firstName: parts[0] || '',
          lastName: parts[1] || '',
          grade: parts[2] || '10',
        };
      })
      .filter(
        (r) =>
          r.firstName.toLowerCase() !== 'firstname' &&
          r.firstName.toLowerCase() !== 'first name'
      );

    setBusyId('csv-import');
    try {
      const count = await onBulkImportStudents(targetClass, parsed);
      setCsvText('');
      setStatusBanner(`Imported ${count} students into classroom roster.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'escalations', label: `Escalations (${escalatedPasses.length})` },
              { id: 'analytics', label: 'Analytics & Logs' },
              { id: 'rosters', label: 'Rosters & Destinations' },
              { id: 'settings', label: 'SSO & School Settings' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!schoolConfig.seeded && (
          <button
            type="button"
            disabled={busyId === 'seed'}
            onClick={async () => {
              setBusyId('seed');
              try {
                await onLoadSampleData();
                setStatusBanner('Loaded sample classrooms, destinations, and students.');
              } finally {
                setBusyId(null);
              }
            }}
            className="px-3.5 py-2 text-xs font-medium text-[#172D5C] bg-[#89C6DF]/20 border border-[#89C6DF] rounded-lg hover:bg-[#89C6DF]/35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busyId === 'seed' ? 'Loading Sample Data...' : 'Load Sample School Data'}
          </button>
        )}
      </div>

      {statusBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 flex items-center justify-between text-xs text-emerald-900">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {statusBanner}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-emerald-700 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: Escalations & Hall Monitor */}
      {activeTab === 'escalations' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Overtime & Auto-Escalated Hall Monitor Queue
            </h2>
            <p className="text-xs text-slate-500">
              Passes that exceed their destination time limit automatically appear here for hallway follow-up
            </p>
          </div>

          {escalatedPasses.length === 0 ? (
            <div className="p-10 text-center bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <p className="text-sm font-medium text-slate-900">
                Zero escalated or overdue passes
              </p>
              <p className="text-xs text-slate-500">
                All active students are currently within their allowed destination time limits.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {escalatedPasses.map((pass) => {
                const overSec = Math.max(
                  0,
                  Math.floor((nowMs - pass.expiresAtMs) / 1000)
                );
                return (
                  <div
                    key={pass.id}
                    className="border border-[#BF2D32]/30 bg-[#BF2D32]/5 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#BF2D32] shrink-0" />
                        <span className="text-sm font-semibold text-[#172D5C]">
                          {pass.studentName}
                        </span>
                        <span className="font-mono-tabular text-xs font-bold text-[#BF2D32]">
                          +{formatDurationMMSS(overSec)} overdue
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        Origin: {pass.roomNumber} ({pass.teacherName}) · Destination:{' '}
                        <span className="font-medium">{pass.destinationName}</span> (
                        {WING_META[pass.destinationZone]?.label})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={notesByPass[pass.id] ?? pass.adminNote ?? ''}
                        onChange={(e) =>
                          setNotesByPass((prev) => ({
                            ...prev,
                            [pass.id]: e.target.value,
                          }))
                        }
                        placeholder="Hall monitor note (optional)"
                        className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md w-48"
                      />
                      <button
                        type="button"
                        disabled={busyId === pass.id}
                        onClick={async () => {
                          setBusyId(pass.id);
                          try {
                            await onExtendPass(pass, 5);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        +5m Extend
                      </button>
                      <button
                        type="button"
                        disabled={busyId === pass.id}
                        onClick={async () => {
                          setBusyId(pass.id);
                          try {
                            await onAdminResolvePass(
                              pass.id,
                              'overtime_closed',
                              notesByPass[pass.id] || 'Located by Admin / Hall Monitor'
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-9 px-3 text-xs font-medium text-white bg-[#BF2D32] rounded-md hover:bg-[#9E2327] cursor-pointer"
                      >
                        Mark Located & Close
                      </button>
                      <button
                        type="button"
                        disabled={busyId === pass.id}
                        onClick={async () => {
                          setBusyId(pass.id);
                          try {
                            await onAdminResolvePass(
                              pass.id,
                              'returned',
                              notesByPass[pass.id] || ''
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-9 px-3 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] cursor-pointer"
                      >
                        Return to Class
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Analytics & Pass History */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Passes by Destination
              </h3>
              {destinationSummary.length === 0 ? (
                <p className="text-xs text-slate-500">No pass records logged yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {destinationSummary.map(([name, count]) => {
                    const max = destinationSummary[0]?.[1] || 1;
                    const pct = Math.round((count / max) * 100);
                    return (
                      <div key={name} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-800">{name}</span>
                          <span className="font-mono-tabular text-slate-600">
                            {count}
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#172D5C] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Weekly Student Pass Frequency
              </h3>
              {frequentStudents.length === 0 ? (
                <p className="text-xs text-slate-500">No student pass counts recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {frequentStudents.map((stu) => (
                    <div
                      key={stu.id}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-slate-900">
                        {stu.firstName} {stu.lastName} · Gr {stu.grade}
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        {stu.weeklyPassCount} this week
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Campus Pass Audit Log
                </h3>
                <p className="text-xs text-slate-500">
                  Searchable record of active, returned, and overtime-closed passes
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search student or teacher..."
                    className="h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg w-44"
                  />
                </div>
                <select
                  value={historyStatus}
                  onChange={(e) => setHistoryStatus(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="returned">Returned</option>
                  <option value="overtime_closed">Overtime Closed</option>
                </select>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-3">Room</th>
                    <th className="py-2.5 px-3">Destination</th>
                    <th className="py-2.5 px-3">Teacher</th>
                    <th className="py-2.5 px-3">Limit</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredHistory.map((p) => (
                    <tr key={p.id} className="h-10 hover:bg-slate-50">
                      <td className="py-2 px-4 font-medium text-slate-900">
                        {p.studentName}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{p.roomNumber}</td>
                      <td className="py-2 px-3 text-slate-700">{p.destinationName}</td>
                      <td className="py-2 px-3 text-slate-600">{p.teacherName}</td>
                      <td className="py-2 px-3 font-mono-tabular text-slate-700">
                        {p.durationMinutes}m
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`font-medium ${
                            p.status === 'overtime_closed' || p.escalated
                              ? 'text-[#BF2D32]'
                              : p.status === 'active'
                                ? 'text-[#172D5C]'
                                : 'text-emerald-700'
                          }`}
                        >
                          {p.status === 'overtime_closed'
                            ? 'Overtime Closed'
                            : p.status === 'active'
                              ? 'Active'
                              : 'Returned'}
                        </span>
                      </td>
                      <td className="py-2 px-4 text-slate-500 max-w-xs truncate">
                        {p.adminNote || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Rosters & Destinations */}
      {activeTab === 'rosters' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Destinations Manager */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Destinations & Custom Time Limits
            </h3>
            <div className="divide-y divide-slate-100">
              {destinations.map((d) => (
                <div
                  key={d.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-900">{d.name}</p>
                    <p className="text-slate-500">
                      {WING_META[d.zone]?.label} · Max {d.maxConcurrent} concurrent
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {d.defaultLimitMinutes} min
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpsertDestination(d.id, {
                          name: d.name,
                          zone: d.zone,
                          defaultLimitMinutes: d.defaultLimitMinutes,
                          maxConcurrent: d.maxConcurrent,
                          active: !d.active,
                        })
                      }
                      className={`px-2 py-1 rounded border text-xs cursor-pointer ${
                        d.active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                      }`}
                    >
                      {d.active ? 'Active' : 'Disabled'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!destName.trim()) return;
                setBusyId('add-dest');
                try {
                  await onUpsertDestination(null, {
                    name: destName.trim(),
                    zone: destZone,
                    defaultLimitMinutes: destMinutes,
                    maxConcurrent: destCap,
                    active: true,
                  });
                  setDestName('');
                  setStatusBanner('Destination added.');
                } finally {
                  setBusyId(null);
                }
              }}
              className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2.5"
            >
              <input
                type="text"
                value={destName}
                onChange={(e) => setDestName(e.target.value)}
                placeholder="Destination name"
                required
                className="h-9 px-3 text-xs border border-slate-300 rounded-md col-span-2"
              />
              <select
                value={destZone}
                onChange={(e) => setDestZone(e.target.value as CampusWing)}
                className="h-9 px-2.5 text-xs border border-slate-300 rounded-md"
              >
                {Object.entries(WING_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={destMinutes}
                  onChange={(e) => setDestMinutes(Number(e.target.value) || 5)}
                  title="Time limit (min)"
                  className="h-9 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded-md w-full"
                />
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={destCap}
                  onChange={(e) => setDestCap(Number(e.target.value) || 4)}
                  title="Max concurrent"
                  className="h-9 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded-md w-full"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'add-dest'}
                className="col-span-2 h-9 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Destination
              </button>
            </form>
          </div>

          {/* Classrooms & CSV Bulk Student Import */}
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#172D5C]">
                    Campus Classrooms & Room Numbers
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ground: Office, Cafeteria, Computer Lab · 1st: Rooms 1–10, Art · 2nd: Science Lab, Rooms 12–16
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === 'sync-ias-rooms'}
                  onClick={async () => {
                    setBusyId('sync-ias-rooms');
                    try {
                      const res = await onSyncIasRooms();
                      if (res.classroomsAdded === 0 && res.destinationsAdded === 0) {
                        setStatusBanner('Synced floor assignments across all IAS rooms and destinations.');
                      } else {
                        setStatusBanner(
                          `Added ${res.classroomsAdded} classroom room${res.classroomsAdded === 1 ? '' : 's'} and ${res.destinationsAdded} destination${res.destinationsAdded === 1 ? '' : 's'}.`
                        );
                      }
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#172D5C] bg-[#89C6DF]/20 border border-[#89C6DF] rounded-lg hover:bg-[#89C6DF]/35 whitespace-nowrap cursor-pointer"
                >
                  {busyId === 'sync-ias-rooms' ? 'Syncing Rooms...' : 'Sync All IAS Rooms'}
                </button>
              </div>

              {sortedClassrooms.length > 0 && (
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg px-3">
                  {sortedClassrooms.map((c) => (
                    <div
                      key={c.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#172D5C] truncate">
                          {c.roomNumber} · {c.name}
                        </p>
                        <p className="text-slate-500 truncate">
                          {WING_META[c.wing]?.label} · {c.teacherName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpsertClassroom(c.id, {
                            name: c.name,
                            roomNumber: c.roomNumber,
                            wing: c.wing,
                            teacherUid: c.teacherUid,
                            teacherName: c.teacherName,
                            maxConcurrentPasses: c.maxConcurrentPasses,
                            active: !c.active,
                          })
                        }
                        className={`px-2 py-1 rounded border text-xs shrink-0 cursor-pointer ${
                          c.active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}
                      >
                        {c.active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const assignedFaculty = faculty.find(
                    (f) => f.uid === clsTeacherUid
                  );
                  if (!clsName.trim() || !clsRoom.trim() || !assignedFaculty)
                    return;
                  setBusyId('add-class');
                  try {
                    await onUpsertClassroom(null, {
                      name: clsName.trim(),
                      roomNumber: clsRoom.trim(),
                      wing: clsWing,
                      teacherUid: assignedFaculty.uid,
                      teacherName: assignedFaculty.displayName,
                      maxConcurrentPasses: clsLimit,
                      active: true,
                    });
                    setClsName('');
                    setStatusBanner('Classroom created and assigned.');
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100"
              >
                <input
                  type="text"
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                  placeholder="Class name (e.g. Algebra II)"
                  required
                  className="h-9 px-3 text-xs border border-slate-300 rounded-md"
                />
                <select
                  value={clsRoom}
                  onChange={(e) => {
                    const roomVal = e.target.value;
                    setClsRoom(roomVal);
                    const match = IAS_ROOMS.find((r) => r.roomNumber === roomVal);
                    if (match) setClsWing(match.wing);
                  }}
                  aria-label="Room number"
                  className="h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                >
                  {IAS_ROOMS.map((r) => (
                    <option key={r.id} value={r.roomNumber}>
                      {r.roomNumber}
                    </option>
                  ))}
                </select>
                <select
                  value={clsTeacherUid}
                  onChange={(e) => setClsTeacherUid(e.target.value)}
                  className="h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                >
                  {faculty.map((f) => (
                    <option key={f.uid} value={f.uid}>
                      {f.displayName} ({f.role})
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <select
                    value={clsWing}
                    onChange={(e) => setClsWing(e.target.value as CampusWing)}
                    className="h-9 px-2 text-xs border border-slate-300 rounded-md flex-1"
                  >
                    {Object.entries(WING_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.shortLabel}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={clsLimit}
                    onChange={(e) => setClsLimit(Number(e.target.value) || 2)}
                    className="h-9 px-2 text-xs font-mono-tabular border border-slate-300 rounded-md w-16"
                    title="Pass cap"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'add-class'}
                  className="col-span-2 h-9 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] cursor-pointer"
                >
                  Create Classroom
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#172D5C]">
                  Bulk CSV Student Roster Import
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#172D5C] cursor-pointer hover:underline">
                  <Upload className="w-3.5 h-3.5" />
                  Upload .csv
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <select
                value={importClassId || sortedClassrooms[0]?.id || ''}
                onChange={(e) => setImportClassId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
              >
                {sortedClassrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.roomNumber} · {c.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'Elena, Alvarez, 11\nMarcus, Vance, 11\nPriya, Nair, 10'}
                className="w-full p-2.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
              />
              <button
                type="button"
                disabled={busyId === 'csv-import' || !csvText.trim()}
                onClick={handleRunBulkImport}
                className="w-full h-9 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] disabled:opacity-50 cursor-pointer"
              >
                {busyId === 'csv-import' ? 'Importing...' : 'Import Students to Classroom'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SSO & School Settings */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusyId('save-config');
              try {
                await onSaveSchoolConfig(cfgState);
                setStatusBanner('School SSO and operational schedule updated.');
              } finally {
                setBusyId(null);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#172D5C]" />
              <h3 className="font-display text-sm font-semibold text-[#172D5C]">
                Google Workspace SSO & School Hours
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                School / Institution Name
              </label>
              <input
                type="text"
                value={cfgState.schoolName}
                onChange={(e) =>
                  setCfgState((s) => ({ ...s, schoolName: e.target.value }))
                }
                required
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Google Workspace Domain (e.g. iascancun.edu.mx)
              </label>
              <input
                type="text"
                value={cfgState.allowedDomain}
                onChange={(e) =>
                  setCfgState((s) => ({ ...s, allowedDomain: e.target.value }))
                }
                placeholder="Leave blank for open test fallback"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={cfgState.strictDomainEnforcement}
                onChange={(e) =>
                  setCfgState((s) => ({
                    ...s,
                    strictDomainEnforcement: e.target.checked,
                  }))
                }
                className="mt-0.5"
              />
              <div className="text-xs">
                <p className="font-medium text-slate-900">
                  Enforce Strict Workspace Domain Restriction
                </p>
                <p className="text-slate-500">
                  When unchecked, Open Test Fallback lets verified external Google accounts sign in as Teachers for evaluation.
                </p>
              </div>
            </label>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgState.schoolHoursEnabled}
                  onChange={(e) =>
                    setCfgState((s) => ({
                      ...s,
                      schoolHoursEnabled: e.target.checked,
                    }))
                  }
                />
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                Track School Hours Schedule Window
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-slate-600">Start Time</label>
                  <input
                    type="time"
                    value={cfgState.schoolHoursStart}
                    onChange={(e) =>
                      setCfgState((s) => ({
                        ...s,
                        schoolHoursStart: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-slate-600">End Time</label>
                  <input
                    type="time"
                    value={cfgState.schoolHoursEnd}
                    onChange={(e) =>
                      setCfgState((s) => ({
                        ...s,
                        schoolHoursEnd: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busyId === 'save-config'}
              className="w-full h-10 text-sm font-medium text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] cursor-pointer"
            >
              {busyId === 'save-config' ? 'Saving...' : 'Save School Configuration'}
            </button>
          </form>

          {/* Staff Directory & Role Assignments */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#172D5C]">
                Faculty & Admin Role Directory
              </h3>
              <p className="text-xs text-slate-500">
                Pre-assign Admin or Teacher permissions by Google Workspace email
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!staffEmail.trim() || !staffName.trim()) return;
                setBusyId('add-staff');
                try {
                  await onUpsertStaffDirectory({
                    email: staffEmail.trim(),
                    role: staffRole,
                    displayName: staffName.trim(),
                    assignedRoom: staffRoom.trim() || 'Room 1',
                    assignedWing: staffWing,
                    active: true,
                  });
                  setStaffEmail('');
                  setStaffName('');
                  setStaffRoom('Room 1');
                  setStatusBanner('Staff role directory entry saved.');
                } finally {
                  setBusyId(null);
                }
              }}
              className="grid grid-cols-2 gap-2.5"
            >
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="faculty@iascancun.edu.mx"
                required
                className="h-9 px-3 text-xs border border-slate-300 rounded-md col-span-2"
              />
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Full name"
                required
                className="h-9 px-3 text-xs border border-slate-300 rounded-md"
              />
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as UserRole)}
                className="h-9 px-2.5 text-xs border border-slate-300 rounded-md"
              >
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
              </select>
              <select
                value={staffRoom}
                onChange={(e) => {
                  const roomVal = e.target.value;
                  setStaffRoom(roomVal);
                  if (roomVal === 'Main Office') {
                    setStaffWing('admin-wing');
                  } else {
                    const match = IAS_ROOMS.find((r) => r.roomNumber === roomVal);
                    if (match) setStaffWing(match.wing);
                  }
                }}
                aria-label="Assigned room"
                className="h-9 px-2.5 text-xs border border-slate-300 rounded-md"
              >
                <option value="Main Office">Main Office</option>
                {IAS_ROOMS.map((r) => (
                  <option key={r.id} value={r.roomNumber}>
                    {r.roomNumber}
                  </option>
                ))}
              </select>
              <select
                value={staffWing}
                onChange={(e) => setStaffWing(e.target.value as CampusWing)}
                className="h-9 px-2.5 text-xs border border-slate-300 rounded-md"
              >
                {Object.entries(WING_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busyId === 'add-staff'}
                className="col-span-2 h-9 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] cursor-pointer"
              >
                Assign Staff Role
              </button>
            </form>

            <div className="divide-y divide-slate-100 pt-2">
              {staffDirectory.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  No manual overrides yet. Signed-in verified users appear below in active faculty.
                </p>
              ) : (
                staffDirectory.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#172D5C] truncate">
                        {entry.displayName} · {entry.role === 'admin' ? 'Admin' : 'Teacher'}
                      </p>
                      <p className="text-slate-500 truncate">
                        {entry.email} · {entry.assignedRoom}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteStaffDirectory(entry.id)}
                      className="p-1.5 text-slate-400 hover:text-[#BF2D32] cursor-pointer"
                      aria-label="Remove staff assignment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
