import { AlertTriangle, CalendarX2, Clock } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState, ErrorState } from '../ui/StateBlock';
import { cn } from '../../lib/format';
import {
  DAY_SHORT,
  addDays,
  formatDateLabel,
  getDayOfWeek,
  isoToIstHHMM,
} from '../../lib/datetime';
import type { AvailabilityResult, OpeningHour, TimeSlot } from '../../types/trimly';

interface DateTimeStepProps {
  dates: string[];
  todayIst: string;
  openingHours: OpeningHour[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  availability: AvailabilityResult | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedSlot: TimeSlot | null;
  onSelectSlot: (slot: TimeSlot) => void;
  conflictMessage: string | null;
  onTryNextDay: () => void;
  hasNextDay: boolean;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function getDateSubLabel(dateStr: string, todayIst: string, isClosed: boolean): string {
  if (isClosed) return 'Closed';
  if (dateStr === todayIst) return 'Today';
  if (dateStr === addDays(todayIst, 1)) return 'Tmrw';
  const monthIdx = Number(dateStr.slice(5, 7)) - 1;
  return MONTH_SHORT[monthIdx] ?? '';
}

function groupSlotsByPeriod(slots: TimeSlot[]) {
  const morning: TimeSlot[] = [];
  const afternoon: TimeSlot[] = [];
  const evening: TimeSlot[] = [];

  for (const slot of slots) {
    const hour = Number(isoToIstHHMM(slot.start_at).split(':')[0]);
    if (hour < 12) morning.push(slot);
    else if (hour < 17) afternoon.push(slot);
    else evening.push(slot);
  }

  return [
    { label: 'Morning', slots: morning },
    { label: 'Afternoon', slots: afternoon },
    { label: 'Evening', slots: evening },
  ].filter((g) => g.slots.length > 0);
}

export function DateTimeStep({
  dates,
  todayIst,
  openingHours,
  selectedDate,
  onSelectDate,
  availability,
  loading,
  error,
  onRetry,
  selectedSlot,
  onSelectSlot,
  conflictMessage,
  onTryNextDay,
  hasNextDay,
}: DateTimeStepProps) {
  const hoursByDay = new Map(openingHours.map((h) => [h.day_of_week, h]));
  const groups = availability ? groupSlotsByPeriod(availability.slots) : [];

  return (
    <div className="space-y-6 animate-trimly-enter">
      {conflictMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#202D48] bg-[#F5FA16] p-4 text-sm text-[#192D32]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#192D32]" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-display font-bold text-[#192D32]">That slot was just taken</p>
            <p className="text-[13px] text-[#192D32]/85">{conflictMessage}</p>
          </div>
        </div>
      )}

      {/* Date strip */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-[16px] font-bold text-[#192D32]">Select date</h2>
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
            IST · Asia/Kolkata
          </span>
        </div>

        <div
          role="listbox"
          aria-label="Available booking dates"
          className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x snap-mandatory"
        >
          {dates.map((dateStr) => {
            const dow = getDayOfWeek(dateStr);
            const dayNum = Number(dateStr.slice(8, 10));
            const dayHours = hoursByDay.get(dow);
            const isClosed = dayHours ? !dayHours.is_open : false;
            const isSelected = dateStr === selectedDate;
            const isToday = dateStr === todayIst;

            return (
              <button
                key={dateStr}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectDate(dateStr)}
                className={cn(
                  'snap-start flex min-w-[70px] shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 py-3 transition-all duration-150 cursor-pointer',
                  isSelected
                    ? 'border-[#202D48] bg-[#202D48] text-white'
                    : isClosed
                      ? 'border-[#A7CBD0]/70 bg-[#B8DDE1]/55 text-[#5C7980] hover:border-[#7EAAB0]'
                      : 'border-[#A7CBD0] bg-white text-[#192D32] hover:border-[#202D48] hover:bg-[#B8DDE1]/35',
                )}
              >
                <span
                  className={cn(
                    'text-[10px] font-semibold uppercase tracking-[0.08em]',
                    isSelected ? 'text-[#F5FA16]' : isClosed ? 'text-[#5C7980]' : 'text-[#466168]',
                  )}
                >
                  {isToday ? 'Today' : DAY_SHORT[dow]}
                </span>
                <span className="mt-1 font-display text-xl font-bold tabular-nums leading-none">
                  {dayNum}
                </span>
                <span
                  className={cn(
                    'mt-1 text-[10px] font-semibold uppercase tracking-[0.06em]',
                    isSelected ? 'text-[#D5EDF0]' : isClosed ? 'text-[#5C7980]' : 'text-[#466168]',
                  )}
                >
                  {getDateSubLabel(dateStr, todayIst, isClosed)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Time slots */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#A7CBD0] pb-2">
          <h2 className="font-display text-[16px] font-bold text-[#192D32]">
            Available times for {formatDateLabel(selectedDate, todayIst)}
          </h2>
          {!loading && availability && availability.slots.length > 0 && (
            <span className="rounded-full bg-[#202D48] px-2.5 py-0.5 text-[11px] font-semibold text-[#F5FA16] tabular-nums">
              {availability.slots.length} open
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4" aria-busy="true" aria-label="Loading available times">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl border border-[#A7CBD0] bg-[#B8DDE1]/65"
              />
            ))}
          </div>
        ) : error ? (
          <ErrorState title="Could not load timings" message={error} onRetry={onRetry} />
        ) : !availability || availability.slots.length === 0 ? (
          <EmptyState
            icon={<CalendarX2 className="h-5 w-5" />}
            title={availability?.reason === 'CLOSED' ? 'Closed on this day' : 'No times available'}
            description={
              availability?.reason === 'CLOSED'
                ? 'The salon is closed on this date. Please try another day.'
                : 'All slots for this date are booked or have passed. Choose another date to see openings.'
            }
            actionLabel={hasNextDay ? 'Try next day' : undefined}
            onAction={hasNextDay ? onTryNextDay : undefined}
          />
        ) : (
          <div className="space-y-5">
            {groups.map((group) => (
              <div key={group.label} className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-[#466168] uppercase">
                  <Clock className="h-3.5 w-3.5 text-[#192D32]" aria-hidden="true" />
                  {group.label}
                </div>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {group.slots.map((slot) => {
                    const active = selectedSlot?.start_at === slot.start_at;
                    return (
                      <button
                        key={slot.start_at}
                        type="button"
                        onClick={() => onSelectSlot(slot)}
                        aria-pressed={active}
                        className={cn(
                          'min-h-[48px] rounded-xl border px-2 font-display text-[14px] font-semibold tabular-nums transition-all duration-150 cursor-pointer',
                          active
                            ? 'border-[#202D48] bg-[#F5FA16] text-[#192D32]'
                            : 'border-[#A7CBD0] bg-white text-[#192D32] hover:border-[#202D48] hover:bg-[#B8DDE1]/40',
                        )}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!loading && availability && availability.slots.length === 0 && !hasNextDay && (
        <Button variant="secondary" fullWidth onClick={() => onSelectDate(todayIst)}>
          Back to today
        </Button>
      )}
    </div>
  );
}
