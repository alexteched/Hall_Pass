import {
  FLOOR_META,
  WING_META,
  type CampusFilter,
  type CampusWing,
  type HallPass,
} from '../types';

interface CampusMapProps {
  activePasses: HallPass[];
  selectedFilter: CampusFilter;
  onSelectFilter: (filter: CampusFilter) => void;
  nowMs: number;
}

export function CampusMap({
  activePasses,
  selectedFilter,
  onSelectFilter,
  nowMs,
}: CampusMapProps) {
  const getZoneStats = (wing: CampusWing) => {
    const inZone = activePasses.filter((p) => p.destinationZone === wing);
    const overdueCount = inZone.filter((p) => nowMs > p.expiresAtMs).length;
    return {
      passes: inZone,
      total: inZone.length,
      overdue: overdueCount,
    };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#172D5C]">
            Campus Location Map
          </h2>
          <p className="text-xs text-slate-500">
            Select a floor or campus zone to filter live student passes
          </p>
        </div>
        {selectedFilter !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectFilter('all')}
            className="px-2.5 py-1 text-xs font-medium text-[#172D5C] bg-[#89C6DF]/25 hover:bg-[#89C6DF]/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Show All Floors
          </button>
        )}
      </div>

      {/* 3-Floor Architectural Elevation Stack (2nd Floor -> 1st Floor -> Ground Floor) */}
      <div className="flex flex-col gap-2.5">
        {FLOOR_META.map((floor) => {
          const floorPasses = activePasses.filter((p) =>
            floor.wings.includes(p.destinationZone)
          );
          const floorOverdue = floorPasses.filter((p) => nowMs > p.expiresAtMs).length;
          const isFloorSelected = selectedFilter === floor.id;

          return (
            <div
              key={floor.id}
              className={`rounded-lg border transition-colors overflow-hidden ${
                isFloorSelected
                  ? 'border-[#172D5C] bg-[#89C6DF]/10'
                  : floorOverdue > 0
                    ? 'border-[#BF2D32]/40 bg-[#BF2D32]/[0.02]'
                    : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              {/* Clickable Floor Header Bar */}
              <button
                type="button"
                onClick={() =>
                  onSelectFilter(isFloorSelected ? 'all' : floor.id)
                }
                aria-pressed={isFloorSelected}
                className={`w-full px-3.5 py-2 border-b flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  isFloorSelected
                    ? 'bg-[#172D5C] text-white border-[#172D5C]'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-[#172D5C]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono-tabular text-[11px] font-bold w-6 h-5 rounded flex items-center justify-center shrink-0 ${
                      isFloorSelected
                        ? 'bg-white/15 text-white'
                        : 'bg-[#172D5C]/10 text-[#172D5C]'
                    }`}
                  >
                    {floor.level}
                  </span>
                  <span className="font-display text-xs font-semibold truncate">
                    {floor.label}
                  </span>
                  <span
                    className={`text-[11px] truncate hidden sm:inline ${
                      isFloorSelected ? 'text-white/75' : 'text-slate-400'
                    }`}
                  >
                    · {floor.summary}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0 font-mono-tabular text-xs">
                  {floorOverdue > 0 && (
                    <span
                      className={`font-bold ${
                        isFloorSelected ? 'text-[#FFF280]' : 'text-[#BF2D32]'
                      }`}
                    >
                      {floorOverdue} overdue
                    </span>
                  )}
                  <span
                    className={`font-semibold ${
                      isFloorSelected
                        ? 'text-white'
                        : floorPasses.length > 0
                          ? 'text-[#172D5C]'
                          : 'text-slate-400'
                    }`}
                  >
                    {floorPasses.length} out
                  </span>
                </div>
              </button>

              {/* Floor Zones Grid */}
              <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {floor.wings.map((wing) => {
                  const meta = WING_META[wing];
                  const stats = getZoneStats(wing);
                  const isZoneSelected = selectedFilter === wing;
                  const hasOverdue = stats.overdue > 0;
                  const hasActive = stats.total > 0;

                  const zoneTitle = meta.label.replace(/^[^·]+·\s*/, '');

                  return (
                    <button
                      key={wing}
                      type="button"
                      onClick={() =>
                        onSelectFilter(isZoneSelected ? 'all' : wing)
                      }
                      aria-pressed={isZoneSelected}
                      className={`text-left rounded-lg border p-3 transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                        isZoneSelected
                          ? 'bg-[#EBF6FB] border-[#172D5C] ring-1 ring-[#172D5C]'
                          : hasOverdue
                            ? 'bg-[#FDF2F2] border-[#BF2D32]/60 hover:border-[#BF2D32]'
                            : hasActive
                              ? 'bg-white border-[#89C6DF] hover:border-[#172D5C]'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display text-xs font-semibold text-[#172D5C] truncate">
                            {zoneTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {meta.description}
                          </p>
                        </div>
                        <span
                          className={`font-mono-tabular text-lg font-bold leading-none shrink-0 ${
                            hasOverdue
                              ? 'text-[#BF2D32]'
                              : hasActive
                                ? 'text-[#172D5C]'
                                : 'text-slate-400'
                          }`}
                        >
                          {stats.total}
                        </span>
                      </div>

                      {stats.passes.length > 0 ? (
                        <div className="space-y-0.5 pt-1 border-t border-slate-100">
                          {stats.passes.slice(0, 2).map((p) => {
                            const over = nowMs > p.expiresAtMs;
                            return (
                              <p
                                key={p.id}
                                className={`text-[11px] truncate ${
                                  over
                                    ? 'font-semibold text-[#BF2D32]'
                                    : 'text-slate-600'
                                }`}
                              >
                                {p.studentName} · {p.destinationName}
                              </p>
                            );
                          })}
                          {stats.passes.length > 2 && (
                            <p className="text-[11px] text-slate-400">
                              +{stats.passes.length - 2} more
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-100">
                          No active hall passes
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Concise Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pt-1">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#172D5C] inline-block" />
            Active Pass
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#BF2D32] inline-block" />
            Overdue Alert
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 inline-block" />
            Clear
          </span>
        </div>
        <span className="font-mono-tabular text-slate-500">
          {activePasses.length} campus active
        </span>
      </div>
    </div>
  );
}
