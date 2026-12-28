import { Calendar, Clock, MapPin, Scissors, User } from 'lucide-react';
import { Card } from '../ui/Card';
import { formatDuration, formatInr } from '../../lib/format';
import { formatDateLong, formatTimeRangeIst } from '../../lib/datetime';
import type { Barber, Salon, Service, TimeSlot } from '../../types/trimly';

interface BookingSummaryPanelProps {
  salon: Salon;
  barber: Barber | null;
  selectedService: Service | null;
  selectedDate: string | null;
  selectedSlot: TimeSlot | null;
  customerName: string;
  customerPhone: string;
}

export function BookingSummaryPanel({
  salon,
  barber,
  selectedService,
  selectedDate,
  selectedSlot,
  customerName,
  customerPhone,
}: BookingSummaryPanelProps) {
  return (
    <Card padded={false} className="overflow-hidden border-[#202D48] lg:sticky lg:top-24">
      <div className="bg-[#202D48] bg-dot-grid-navy px-5 py-4 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-[#F5FA16] uppercase">
            Booking Summary
          </p>
          <h2 className="mt-1 font-display text-[17px] font-bold text-white leading-tight">
            {salon.name}
          </h2>
        </div>
        <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5FA16] text-[#192D32]">
          <Scissors className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>

      <div className="p-5 space-y-4 text-sm">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
              Service
            </div>
            {selectedService ? (
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="font-semibold text-[#192D32]">{selectedService.name}</span>
                <span className="font-display font-bold text-[#202D48] tabular-nums">
                  {formatInr(selectedService.price_inr)}
                </span>
              </div>
            ) : (
              <div className="mt-0.5 text-[#647F86]">Not selected yet</div>
            )}
            {selectedService && (
              <div className="mt-0.5 text-[12px] text-[#466168] tabular-nums">
                {formatDuration(selectedService.duration_minutes)}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#D5EDF0] pt-4 flex items-start gap-3">
          <div className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
              Date &amp; Time (IST)
            </div>
            {selectedSlot && selectedDate ? (
              <>
                <div className="mt-0.5 font-semibold text-[#192D32]">{formatDateLong(selectedDate)}</div>
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#F5FA16] border border-[#202D48]/30 px-2 py-0.5 text-[12px] font-semibold text-[#192D32] tabular-nums">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatTimeRangeIst(selectedSlot.start_at, selectedSlot.end_at)}
                </div>
              </>
            ) : selectedDate ? (
              <div className="mt-0.5 text-[#466168]">{formatDateLong(selectedDate)} · Pick a time</div>
            ) : (
              <div className="mt-0.5 text-[#647F86]">Not selected yet</div>
            )}
          </div>
        </div>

        {barber && (
          <div className="border-t border-[#D5EDF0] pt-4 flex items-start gap-3">
            <div className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
                Barber
              </div>
              <div className="mt-0.5 font-semibold text-[#192D32]">{barber.name}</div>
            </div>
          </div>
        )}

        <div className="border-t border-[#D5EDF0] pt-4 flex items-start gap-3">
          <div className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
              Location
            </div>
            <div className="mt-0.5 text-[13px] leading-snug text-[#192D32]">
              {salon.address}, {salon.city}
            </div>
            {salon.landmark && (
              <div className="mt-0.5 text-[12px] text-[#466168]">{salon.landmark}</div>
            )}
          </div>
        </div>

        {(customerName.trim() || customerPhone.trim()) && (
          <div className="border-t border-[#D5EDF0] pt-4 text-[13px]">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
              Guest
            </div>
            <div className="mt-0.5 font-semibold text-[#192D32]">{customerName || '—'}</div>
            {customerPhone && (
              <div className="text-[12px] text-[#466168] tabular-nums">{customerPhone}</div>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-[#A7CBD0] bg-[#D5EDF0]/70 px-5 py-4 flex items-baseline justify-between">
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
          Pay at salon
        </span>
        <span className="font-display text-2xl font-bold tracking-tight text-[#202D48] tabular-nums">
          {selectedService ? formatInr(selectedService.price_inr) : '—'}
        </span>
      </div>
    </Card>
  );
}
