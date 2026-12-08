import { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import {
  WING_META,
  formatDurationMMSS,
  getCampusFilterLabel,
  matchesCampusFilter,
  type CampusFilter,
  type HallPass,
  type WaitlistEntry,
} from '../types';
import { CampusMap } from './CampusMap';

interface LiveMonitorViewProps {
  activePasses: HallPass[];
  todayPassesCount: number;
  waitlist: WaitlistEntry[];
  nowMs: number;
  loading: boolean;
  onReturnPass: (passId: string) => Promise<void>;
  onExtendPass: (pass: HallPass, minutes: number) => Promise<void>;
  onOpenIssueModal: () => void;
}

export function LiveMonitorView({
  activePasses,
  todayPassesCount,
  waitlist,
  nowMs,
  loading,
  onReturnPass,
  onExtendPass,
  onOpenIssueModal,
}: LiveMonitorViewProps) {
  const [selectedFilter, setSelectedFilter] = useState<CampusFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'on-time'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyPassId, setBusyPassId] = useState<string | null>(null);

  const overduePasses = useMemo(
    () => activePasses.filter((p) => nowMs > p.expiresAtMs),
    [activePasses, nowMs]
  );

  const waitingCount = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting').length,
    [waitlist]
  );

  const filteredPasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePasses
      .filter((p) => {
        if (!matchesCampusFilter(p.destinationZone, selectedFilter)) {
          return false;
        }
        const isOver = nowMs > p.expiresAtMs;
        if (statusFilter === 'overdue' && !isOver) return false;
        if (statusFilter === 'on-time' && isOver) return false;
        if (q) {
          const hay =
            `${p.studentName} ${p.roomNumber} ${p.destinationName} ${p.teacherName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.expiresAtMs - b.expiresAtMs);
  }, [activePasses, selectedFilter, statusFilter, searchQuery, nowMs]);

  const handleReturn = async (passId: string) => {
    setBusyPassId(passId);
    try {
      await onReturnPass(passId);
    } finally {
      setBusyPassId(null);
    }
  };

  const handleExtend = async (pass: HallPass) => {
    setBusyPassId(pass.id);
    try {
      await onExtendPass(pass, 3);
    } finally {
      setBusyPassId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Operational KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Students Out Now</p>
          <p className="font-mono-tabular text-2xl font-bold text-[#172D5C]">
            {activePasses.length}
          </p>
          <p className="text-xs text-slate-500">Across all campus wings</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Overdue Alerts</p>
          <p
            className={`font-mono-tabular text-2xl font-bold ${
              overduePasses.length > 0 ? 'text-[#BF2D32]' : 'text-[#172D5C]'
            }`}
          >
            {overduePasses.length}
          </p>
          <p className="text-xs text-slate-500">
            {overduePasses.length > 0
              ? 'Flagged to Admin & Hall Monitor'
              : 'All passes within time limit'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Waitlist Queue</p>
          <p className="font-mono-tabular text-2xl font-bold text-[#172D5C]">
            {waitingCount}
          </p>
          <p className="text-xs text-slate-500">Waiting for pass slot</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Passes Logged Today</p>
          <p className="font-mono-tabular text-2xl font-bold text-[#172D5C]">
            {todayPassesCount}
          </p>
          <p className="text-xs text-slate-500">Real-time synchronized ledger</p>
        </div>
      </div>

      {/* Campus Map + Simultaneous Live Active Passes Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5">
          <CampusMap
            activePasses={activePasses}
            selectedFilter={selectedFilter}
            onSelectFilter={setSelectedFilter}
            nowMs={nowMs}
          />
        </div>

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#172D5C]">
                Active Campus Passes
                {selectedFilter !== 'all'
                  ? ` · ${getCampusFilterLabel(selectedFilter)}`
                  : ''}
              </h2>
              <p className="text-xs text-slate-500">
                Live location feed shared simultaneously across all teachers
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student or room..."
                  className="h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-[#172D5C] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C] w-44"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(['all', 'overdue', 'on-time'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab
                        ? 'bg-white text-[#172D5C] shadow-xs'
                        : 'text-slate-600 hover:text-[#172D5C]'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'overdue' ? 'Overdue' : 'On Time'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            {loading ? (
              <div className="p-5 space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-10 bg-slate-100 rounded-md animate-pulse"
                  />
                ))}
              </div>
            ) : filteredPasses.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#172D5C]">
                  No active passes match the current filter
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {activePasses.length === 0
                    ? 'All students are currently in class. Issue a pass from your classroom board or the top bar.'
                    : 'Clear the zone or search filter to see all students currently in the halls.'}
                </p>
                {activePasses.length === 0 && (
                  <button
                    type="button"
                    onClick={onOpenIssueModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172D5C] rounded-lg hover:bg-[#102043] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Issue First Pass
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-3">From Room</th>
                    <th className="py-2.5 px-3">Destination</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Timer</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredPasses.map((pass) => {
                    const diffSec = Math.floor((pass.expiresAtMs - nowMs) / 1000);
                    const isOverdue = diffSec < 0;
                    const isWarning = !isOverdue && diffSec <= 60;
                    const isBusy = busyPassId === pass.id;

                    return (
                      <tr
                        key={pass.id}
                        className={`h-11 transition-colors ${
                          isOverdue
                            ? 'bg-[#BF2D32]/5 hover:bg-[#BF2D32]/10'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2 px-4">
                          <div className="font-medium text-[#172D5C] leading-tight">
                            {pass.studentName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {pass.teacherName}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {pass.roomNumber} · {WING_META[pass.originWing]?.shortLabel}
                        </td>
                        <td className="py-2 px-3 text-xs text-slate-700 whitespace-nowrap">
                          <span className="font-medium text-[#172D5C]">
                            {pass.destinationName}
                          </span>
                          <span className="text-slate-400"> · </span>
                          <span>{WING_META[pass.destinationZone]?.shortLabel}</span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {isOverdue ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#BF2D32]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Overdue
                            </span>
                          ) : isWarning ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#172D5C] bg-[#FFF280] px-1.5 py-0.5 rounded">
                              <Clock className="w-3.5 h-3.5" />
                              Due Soon
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Active
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono-tabular text-xs font-semibold whitespace-nowrap ${
                            isOverdue
                              ? 'text-[#BF2D32]'
                              : isWarning
                                ? 'text-amber-700'
                                : 'text-[#172D5C]'
                          }`}
                        >
                          {isOverdue ? '+' : ''}
                          {formatDurationMMSS(diffSec)}
                        </td>
                        <td className="py-2 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleExtend(pass)}
                              className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                            >
                              +3m
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReturn(pass.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-[#172D5C] rounded hover:bg-[#102043] disabled:opacity-50 cursor-pointer"
                            >
                              Return
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
