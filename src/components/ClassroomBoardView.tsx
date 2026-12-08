import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  ListOrdered,
  Plus,
  ArrowUpRight,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  IAS_ROOMS,
  WING_META,
  formatDurationMMSS,
  sortClassroomsByRoom,
  type CampusWing,
  type Classroom,
  type Destination,
  type HallPass,
  type Student,
  type UserProfile,
  type WaitlistEntry,
} from '../types';

interface ClassroomBoardViewProps {
  profile: UserProfile;
  classrooms: Classroom[];
  students: Student[];
  destinations: Destination[];
  activePasses: HallPass[];
  waitlist: WaitlistEntry[];
  nowMs: number;
  onSelectStudentToIssue: (classId: string, studentId: string) => void;
  onReturnPass: (passId: string) => Promise<void>;
  onExtendPass: (pass: HallPass, minutes: number) => Promise<void>;
  onPromoteWaitlist: (entry: WaitlistEntry) => Promise<void>;
  onCancelWaitlist: (entryId: string) => Promise<void>;
  onUpdateRoomLimit: (classroom: Classroom, nextLimit: number) => Promise<void>;
  onCreateMyClassroom: (input: {
    name: string;
    roomNumber: string;
    wing: CampusWing;
    maxConcurrentPasses: number;
  }) => Promise<void>;
  onAddStudent: (input: {
    firstName: string;
    lastName: string;
    grade: string;
    classId: string;
  }) => Promise<void>;
  onLoadSampleData?: () => Promise<void>;
  isSeeded: boolean;
}

export function ClassroomBoardView({
  profile,
  classrooms,
  students,
  destinations,
  activePasses,
  waitlist,
  nowMs,
  onSelectStudentToIssue,
  onReturnPass,
  onExtendPass,
  onPromoteWaitlist,
  onCancelWaitlist,
  onUpdateRoomLimit,
  onCreateMyClassroom,
  onAddStudent,
  onLoadSampleData,
  isSeeded,
}: ClassroomBoardViewProps) {
  const activeClassrooms = useMemo(
    () => sortClassroomsByRoom(classrooms.filter((c) => c.active)),
    [classrooms]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showNewRoomForm, setShowNewRoomForm] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomNumber, setNewRoomNumber] = useState(() =>
    IAS_ROOMS.some((r) => r.roomNumber === profile.assignedRoom)
      ? profile.assignedRoom
      : 'Room 1'
  );
  const [newRoomWing, setNewRoomWing] = useState<CampusWing>('north-wing');
  const [showAddStudentForm, setShowAddStudentForm] = useState(false);
  const [stuFirst, setStuFirst] = useState('');
  const [stuLast, setStuLast] = useState('');
  const [stuGrade, setStuGrade] = useState('10');

  useEffect(() => {
    if (activeClassrooms.length === 0) {
      setSelectedClassId('');
      return;
    }
    if (!activeClassrooms.some((c) => c.id === selectedClassId)) {
      const owned = activeClassrooms.find((c) => c.teacherUid === profile.uid);
      setSelectedClassId(owned ? owned.id : activeClassrooms[0].id);
    }
  }, [activeClassrooms, selectedClassId, profile.uid]);

  const currentClass =
    activeClassrooms.find((c) => c.id === selectedClassId) || null;

  const classStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => s.active && s.classId === selectedClassId)
      .filter((s) => {
        if (!q) return true;
        return `${s.firstName} ${s.lastName} ${s.grade}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [students, selectedClassId, searchQuery]);

  const roomActivePasses = useMemo(
    () =>
      activePasses
        .filter((p) => p.classId === selectedClassId)
        .sort((a, b) => a.expiresAtMs - b.expiresAtMs),
    [activePasses, selectedClassId]
  );

  const roomWaitlist = useMemo(
    () =>
      waitlist
        .filter((w) => w.status === 'waiting' && w.classId === selectedClassId)
        .sort((a, b) => {
          const ams = a.createdAt?.toMillis?.() ?? 0;
          const bms = b.createdAt?.toMillis?.() ?? 0;
          return ams - bms;
        }),
    [waitlist, selectedClassId]
  );

  const canManageRoom =
    Boolean(currentClass) &&
    (profile.role === 'admin' || currentClass?.teacherUid === profile.uid);

  const roomCapacity = currentClass?.maxConcurrentPasses ?? 2;
  const slotsAvailable = Math.max(0, roomCapacity - roomActivePasses.length);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || !newRoomNumber.trim()) return;
    setBusyId('create-room');
    try {
      await onCreateMyClassroom({
        name: newRoomName.trim(),
        roomNumber: newRoomNumber.trim(),
        wing: newRoomWing,
        maxConcurrentPasses: 2,
      });
      setNewRoomName('');
      setShowNewRoomForm(false);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !stuFirst.trim() || !stuLast.trim()) return;
    setBusyId('create-student');
    try {
      await onAddStudent({
        firstName: stuFirst.trim(),
        lastName: stuLast.trim(),
        grade: stuGrade.trim() || '10',
        classId: currentClass.id,
      });
      setStuFirst('');
      setStuLast('');
      setShowAddStudentForm(false);
    } finally {
      setBusyId(null);
    }
  };

  if (activeClassrooms.length === 0 && !showNewRoomForm) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4 max-w-xl mx-auto mt-6">
        <h2 className="font-display text-lg font-semibold text-[#172D5C]">
          Set Up Your Classroom Board
        </h2>
        <p className="text-sm text-slate-600">
          Create your first classroom roster to issue digital hall passes, track pass slots, and manage a student waitlist.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setShowNewRoomForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Classroom
          </button>
          {profile.role === 'admin' && !isSeeded && onLoadSampleData && (
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#172D5C] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Load Sample School Data
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Classroom Selector & Concurrent Pass Slot Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="space-y-1">
            <label
              htmlFor="classroom-select"
              className="block text-xs font-medium text-slate-500"
            >
              Active Classroom Board
            </label>
            <select
              id="classroom-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-10 px-3 text-sm font-medium bg-white border border-slate-300 rounded-lg text-[#172D5C] focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C] min-w-64"
            >
              {activeClassrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.roomNumber} · {c.name} ({c.teacherName})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowNewRoomForm((v) => !v)}
            className="mt-5 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Class
          </button>
        </div>

        {currentClass && (
          <div className="flex flex-wrap items-center gap-6">
            <div className="space-y-0.5">
              <p className="text-xs text-slate-500">Room Location</p>
              <p className="text-sm font-medium text-slate-900">
                {currentClass.roomNumber} · {WING_META[currentClass.wing]?.label}
              </p>
            </div>

            <div className="space-y-0.5">
              <p className="text-xs text-slate-500">Available Pass Slots</p>
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono-tabular text-sm font-bold ${
                    slotsAvailable === 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {slotsAvailable} / {roomCapacity} open
                </span>
                {canManageRoom && (
                  <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
                    <button
                      type="button"
                      disabled={roomCapacity <= 1 || busyId === 'limit'}
                      onClick={async () => {
                        setBusyId('limit');
                        try {
                          await onUpdateRoomLimit(currentClass, roomCapacity - 1);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      aria-label="Decrease concurrent pass limit"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      disabled={roomCapacity >= 10 || busyId === 'limit'}
                      onClick={async () => {
                        setBusyId('limit');
                        try {
                          await onUpdateRoomLimit(currentClass, roomCapacity + 1);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border-l border-slate-200 disabled:opacity-40 cursor-pointer"
                      aria-label="Increase concurrent pass limit"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Inline New Classroom Form */}
      {showNewRoomForm && (
        <form
          onSubmit={handleCreateRoom}
          className="bg-white border border-[#89C6DF] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#172D5C]">
              Create Classroom Board
            </h3>
            <button
              type="button"
              onClick={() => setShowNewRoomForm(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Class title (e.g. Science · Period 2)"
              required
              className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <select
              value={newRoomNumber}
              onChange={(e) => {
                const roomVal = e.target.value;
                setNewRoomNumber(roomVal);
                const match = IAS_ROOMS.find((r) => r.roomNumber === roomVal);
                if (match) setNewRoomWing(match.wing);
              }}
              aria-label="Room number"
              className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {IAS_ROOMS.map((r) => (
                <option key={r.id} value={r.roomNumber}>
                  {r.roomNumber}
                </option>
              ))}
            </select>
            <select
              value={newRoomWing}
              onChange={(e) => setNewRoomWing(e.target.value as CampusWing)}
              className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {Object.entries(WING_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewRoomForm(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'create-room'}
              className="px-4 py-2 text-xs font-medium text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] cursor-pointer"
            >
              {busyId === 'create-room' ? 'Creating...' : 'Save Classroom'}
            </button>
          </div>
        </form>
      )}

      {currentClass && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left 8 cols: Currently Out + Tap-to-Pass Student Roster */}
          <div className="xl:col-span-8 space-y-6">
            {/* Currently Out From This Room */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Currently Out · {currentClass.roomNumber}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tap Return when a student walks back into class
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-medium text-slate-600">
                  {roomActivePasses.length} out
                </span>
              </div>

              {roomActivePasses.length === 0 ? (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 text-center text-xs text-slate-500">
                  No students currently out of {currentClass.roomNumber}. Tap any student below to issue a pass.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {roomActivePasses.map((pass) => {
                    const diffSec = Math.floor((pass.expiresAtMs - nowMs) / 1000);
                    const isOverdue = diffSec < 0;
                    const isWarning = !isOverdue && diffSec <= 60;
                    return (
                      <div
                        key={pass.id}
                        className={`rounded-lg border p-4 flex items-center justify-between gap-3 ${
                          isOverdue
                            ? 'bg-[#BF2D32]/5 border-[#BF2D32]/30'
                            : isWarning
                              ? 'bg-[#FFF280]/30 border-[#FFF280]'
                              : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-[#172D5C] truncate">
                            {pass.studentName}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {pass.destinationName} · {pass.durationMinutes}m limit
                          </p>
                          <p
                            className={`font-mono-tabular text-xs font-bold ${
                              isOverdue
                                ? 'text-[#BF2D32]'
                                : isWarning
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {isOverdue
                              ? `Overdue +${formatDurationMMSS(diffSec)}`
                              : `${formatDurationMMSS(diffSec)} remaining`}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === pass.id}
                            onClick={async () => {
                              setBusyId(pass.id);
                              try {
                                await onExtendPass(pass, 3);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                          >
                            +3m
                          </button>
                          <button
                            type="button"
                            disabled={busyId === pass.id}
                            onClick={async () => {
                              setBusyId(pass.id);
                              try {
                                await onReturnPass(pass.id);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] cursor-pointer"
                          >
                            Return
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tap-to-Pass Roster Grid */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Classroom Roster ({classStudents.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {slotsAvailable === 0
                      ? 'Room pass slots full — tapping a student queues them on the waitlist'
                      : 'Tap a student to send them out with a timed hall pass'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter students..."
                      className="h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-[#172D5C] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C] w-40"
                    />
                  </div>
                  {canManageRoom && (
                    <button
                      type="button"
                      onClick={() => setShowAddStudentForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-[#172D5C] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Add Student
                    </button>
                  )}
                </div>
              </div>

              {showAddStudentForm && (
                <form
                  onSubmit={handleCreateStudent}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center"
                >
                  <input
                    type="text"
                    value={stuFirst}
                    onChange={(e) => setStuFirst(e.target.value)}
                    placeholder="First name"
                    required
                    className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={stuLast}
                    onChange={(e) => setStuLast(e.target.value)}
                    placeholder="Last name"
                    required
                    className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={stuGrade}
                    onChange={(e) => setStuGrade(e.target.value)}
                    placeholder="Grade (e.g. 11)"
                    required
                    className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'create-student'}
                    className="h-9 px-3 text-xs font-medium text-white bg-[#172D5C] rounded-md hover:bg-[#102043] cursor-pointer"
                  >
                    {busyId === 'create-student' ? 'Adding...' : 'Save Student'}
                  </button>
                </form>
              )}

              {classStudents.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                  No students assigned to this classroom yet. Add students above or bulk import via CSV in Admin Console.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {classStudents.map((student) => {
                    const activePass = activePasses.find(
                      (p) => p.studentId === student.id
                    );
                    const queueIdx = roomWaitlist.findIndex(
                      (w) => w.studentId === student.id
                    );
                    const diffSec = activePass
                      ? Math.floor((activePass.expiresAtMs - nowMs) / 1000)
                      : 0;
                    const isOverdue = Boolean(activePass && diffSec < 0);

                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => {
                          if (activePass) {
                            onReturnPass(activePass.id);
                          } else {
                            onSelectStudentToIssue(currentClass.id, student.id);
                          }
                        }}
                        className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          isOverdue
                            ? 'bg-[#BF2D32]/5 border-[#BF2D32]/40 hover:bg-[#BF2D32]/10'
                            : activePass
                              ? 'bg-[#89C6DF]/20 border-[#89C6DF] hover:bg-[#89C6DF]/30'
                              : queueIdx >= 0
                                ? 'bg-[#FFF280]/40 border-[#FFF280] hover:bg-[#FFF280]/55'
                                : 'bg-white border-slate-200 hover:border-[#89C6DF] hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-[#172D5C] truncate">
                            {student.firstName} {student.lastName}
                          </p>
                          <p className="text-xs text-slate-500">
                            Gr {student.grade} · {student.weeklyPassCount} this wk
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          {activePass ? (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-mono-tabular font-semibold ${
                                isOverdue ? 'text-[#BF2D32]' : 'text-[#172D5C]'
                              }`}
                            >
                              {isOverdue ? (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" />
                              )}
                              {isOverdue ? '+' : ''}
                              {formatDurationMMSS(diffSec)}
                            </span>
                          ) : queueIdx >= 0 ? (
                            <span className="text-xs font-semibold text-[#172D5C] font-mono-tabular">
                              Wait #{queueIdx + 1}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              In Class
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 cols: Room Waitlist Queue & Destination Limits */}
          <div className="xl:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ListOrdered className="w-4 h-4 text-slate-600" />
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Pass Waitlist Queue
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs font-medium text-slate-500">
                  {roomWaitlist.length} waiting
                </span>
              </div>

              {roomWaitlist.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-4">
                  No students waiting. When all {roomCapacity} pass slots are occupied, tapped students enter this queue automatically.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {roomWaitlist.map((entry, idx) => {
                    const dest = destinations.find(
                      (d) => d.id === entry.destinationId
                    );
                    const destActiveCount = activePasses.filter(
                      (p) => p.destinationId === entry.destinationId
                    ).length;
                    const destHasSpace =
                      !dest || destActiveCount < dest.maxConcurrent;
                    const canPromote = slotsAvailable > 0 && destHasSpace;

                    return (
                      <div
                        key={entry.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {idx + 1}. {entry.studentName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {entry.destinationName}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!canPromote || busyId === entry.id}
                            onClick={async () => {
                              setBusyId(entry.id);
                              try {
                                await onPromoteWaitlist(entry);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            title={
                              canPromote
                                ? 'Promote to active pass'
                                : 'Wait for an active pass to return'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#172D5C] rounded hover:bg-[#102043] disabled:opacity-40 cursor-pointer"
                          >
                            Promote
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === entry.id}
                            onClick={async () => {
                              setBusyId(entry.id);
                              try {
                                await onCancelWaitlist(entry.id);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            aria-label="Remove from waitlist"
                            className="p-1 text-slate-400 hover:text-[#BF2D32] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Destination Timers Reference */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Destination Time Limits
              </h3>
              <div className="divide-y divide-slate-100">
                {destinations
                  .filter((d) => d.active)
                  .map((dest) => {
                    const outCount = activePasses.filter(
                      (p) => p.destinationId === dest.id
                    ).length;
                    return (
                      <div
                        key={dest.id}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{dest.name}</p>
                          <p className="text-slate-500">
                            {WING_META[dest.zone]?.label}
                          </p>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <p className="font-semibold text-slate-900">
                            {dest.defaultLimitMinutes} min
                          </p>
                          <p className="text-slate-500">
                            {outCount}/{dest.maxConcurrent} out
                          </p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
