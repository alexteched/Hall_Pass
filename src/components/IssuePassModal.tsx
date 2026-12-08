import { useEffect, useMemo, useState } from 'react';
import { X, Clock, AlertTriangle, ListOrdered } from 'lucide-react';
import {
  WING_META,
  isWithinSchoolHours,
  sortClassroomsByRoom,
  type Classroom,
  type Destination,
  type HallPass,
  type SchoolConfig,
  type Student,
  type WaitlistEntry,
} from '../types';

interface IssuePassModalProps {
  isOpen: boolean;
  onClose: () => void;
  classrooms: Classroom[];
  students: Student[];
  destinations: Destination[];
  activePasses: HallPass[];
  waitlist: WaitlistEntry[];
  schoolConfig: SchoolConfig | null;
  preselectedClassId?: string;
  preselectedStudentId?: string;
  onIssuePass: (params: {
    student: Student;
    classroom: Classroom;
    destination: Destination;
    durationMinutes: number;
  }) => Promise<void>;
  onAddToWaitlist: (params: {
    classId: string;
    student: Student;
    destination: Destination;
  }) => Promise<void>;
}

export function IssuePassModal({
  isOpen,
  onClose,
  classrooms,
  students,
  destinations,
  activePasses,
  waitlist,
  schoolConfig,
  preselectedClassId,
  preselectedStudentId,
  onIssuePass,
  onAddToWaitlist,
}: IssuePassModalProps) {
  const activeClassrooms = useMemo(
    () => sortClassroomsByRoom(classrooms.filter((c) => c.active)),
    [classrooms]
  );
  const activeDestinations = useMemo(
    () => destinations.filter((d) => d.active),
    [destinations]
  );

  const [classId, setClassId] = useState(
    preselectedClassId || activeClassrooms[0]?.id || ''
  );
  const [studentId, setStudentId] = useState(preselectedStudentId || '');
  const [destinationId, setDestinationId] = useState(
    activeDestinations[0]?.id || ''
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    activeDestinations[0]?.defaultLimitMinutes || 5
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const resolvedClassId =
      preselectedClassId || classId || activeClassrooms[0]?.id || '';
    setClassId(resolvedClassId);
    setStudentId(preselectedStudentId || '');
    const firstDest = activeDestinations[0];
    if (firstDest) {
      setDestinationId((prev) =>
        activeDestinations.some((d) => d.id === prev) ? prev : firstDest.id
      );
      setDurationMinutes(firstDest.defaultLimitMinutes);
    }
  }, [
    isOpen,
    preselectedClassId,
    preselectedStudentId,
    activeClassrooms,
    activeDestinations,
  ]);

  if (!isOpen) return null;

  const selectedClassroom = activeClassrooms.find((c) => c.id === classId) || null;
  const classStudents = students.filter(
    (s) => s.active && s.classId === classId
  );
  const activeStudentIds = new Set(activePasses.map((p) => p.studentId));
  const waitingStudentIds = new Set(
    waitlist.filter((w) => w.status === 'waiting').map((w) => w.studentId)
  );

  const selectedStudent =
    classStudents.find((s) => s.id === studentId) || null;
  const selectedDestination =
    activeDestinations.find((d) => d.id === destinationId) || null;

  const roomOutCount = activePasses.filter((p) => p.classId === classId).length;
  const roomLimit = selectedClassroom?.maxConcurrentPasses ?? 2;
  const isRoomFull = roomOutCount >= roomLimit;

  const destOutCount = selectedDestination
    ? activePasses.filter((p) => p.destinationId === selectedDestination.id).length
    : 0;
  const destLimit = selectedDestination?.maxConcurrent ?? 4;
  const isDestFull = destOutCount >= destLimit;

  const mustWaitlist = isRoomFull || isDestFull;
  const inHours = isWithinSchoolHours(schoolConfig);

  const handleDestChange = (id: string) => {
    setDestinationId(id);
    const dest = activeDestinations.find((d) => d.id === id);
    if (dest) {
      setDurationMinutes(dest.defaultLimitMinutes);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedClassroom || !selectedStudent || !selectedDestination) {
      setErrorMsg('Select a classroom, student, and destination.');
      return;
    }
    if (activeStudentIds.has(selectedStudent.id)) {
      setErrorMsg('This student already has an active hall pass.');
      return;
    }

    setSubmitting(true);
    try {
      if (mustWaitlist) {
        if (waitingStudentIds.has(selectedStudent.id)) {
          setErrorMsg('This student is already on the waitlist.');
          setSubmitting(false);
          return;
        }
        await onAddToWaitlist({
          classId: selectedClassroom.id,
          student: selectedStudent,
          destination: selectedDestination,
        });
      } else {
        await onIssuePass({
          student: selectedStudent,
          classroom: selectedClassroom,
          destination: selectedDestination,
          durationMinutes,
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process pass request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#172D5C]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-pass-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="issue-pass-title" className="font-display text-base font-semibold text-[#172D5C]">
            {mustWaitlist ? 'Pass Limit Reached — Add to Waitlist' : 'Issue Digital Hall Pass'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-500 hover:text-[#172D5C] rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!inHours && schoolConfig?.schoolHoursEnabled && (
            <div className="bg-[#FFF280]/45 border border-[#FFF280] rounded-lg p-3 flex items-start gap-2.5 text-xs text-[#172D5C]">
              <AlertTriangle className="w-4 h-4 text-[#172D5C] shrink-0 mt-0.5" />
              <span>
                Outside configured school hours ({schoolConfig.schoolHoursStart}–{schoolConfig.schoolHoursEnd}). Passes issued now will still be tracked live.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#172D5C]">
                Classroom
              </label>
              <select
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setStudentId('');
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-[#172D5C] focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C]"
              >
                {activeClassrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.roomNumber} · {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#172D5C]">
                Student
              </label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                required
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-[#172D5C] focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C]"
              >
                <option value="">Select student...</option>
                {classStudents.map((s) => {
                  const isOut = activeStudentIds.has(s.id);
                  const isQueued = waitingStudentIds.has(s.id);
                  return (
                    <option key={s.id} value={s.id} disabled={isOut}>
                      {s.lastName}, {s.firstName} (Gr {s.grade})
                      {isOut ? ' — Currently Out' : isQueued ? ' — On Waitlist' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#172D5C]">
                Destination & Custom Time Limit
              </span>
              <span className="font-mono-tabular text-slate-500">
                Room slots: {roomOutCount}/{roomLimit} used
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {activeDestinations.map((dest) => {
                const count = activePasses.filter(
                  (p) => p.destinationId === dest.id
                ).length;
                const full = count >= dest.maxConcurrent;
                const selected = destinationId === dest.id;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => handleDestChange(dest.id)}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#172D5C] bg-[#89C6DF]/20 text-[#172D5C]'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">
                        {dest.name}
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold text-[#172D5C] shrink-0">
                        {dest.defaultLimitMinutes}m
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {WING_META[dest.zone]?.shortLabel} · {count}/{dest.maxConcurrent} out
                      {full ? ' · Full' : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {!mustWaitlist ? (
            <div className="space-y-1.5">
              <label
                htmlFor="pass-duration-input"
                className="flex items-center gap-1.5 text-xs font-medium text-[#172D5C]"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Time Allowance (Minutes)
              </label>
              <input
                id="pass-duration-input"
                type="number"
                min={1}
                max={60}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 5)}
                className="w-32 h-10 px-3 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg text-[#172D5C] focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C]"
              />
            </div>
          ) : (
            <div className="bg-[#FFF280]/45 border border-[#FFF280] rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#172D5C]">
              <ListOrdered className="w-4 h-4 text-[#172D5C] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {isRoomFull
                    ? `Classroom cap reached (${roomOutCount}/${roomLimit} students out).`
                    : `Destination cap reached (${destOutCount}/${destLimit} at ${selectedDestination?.name}).`}
                </p>
                <p>
                  Submitting adds {selectedStudent ? `${selectedStudent.firstName} ${selectedStudent.lastName}` : 'the student'} to the waitlist queue for instant promotion when a pass returns.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-[#BF2D32] font-medium">{errorMsg}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedStudent || !selectedDestination}
              className="px-4 py-2 text-sm font-medium text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting
                ? 'Saving...'
                : mustWaitlist
                  ? 'Add to Waitlist'
                  : 'Issue Hall Pass'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
