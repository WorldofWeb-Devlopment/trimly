import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Copy, MapPin, Navigation, Phone, Scissors, Check } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { formatDuration, formatInr, safeExternalUrl } from '../../lib/format';
import { formatIsoDateLong, formatTimeRangeIst } from '../../lib/datetime';
import { formatPhoneDisplay } from '../../lib/validation';
import type { ConfirmedBooking } from '../../types/trimly';

interface ConfirmationViewProps {
  booking: ConfirmedBooking;
  onBookAnother: () => void;
}

export function ConfirmationView({ booking, onBookAnother }: ConfirmationViewProps) {
  const [copied, setCopied] = useState(false);
  const directionsHref = safeExternalUrl(booking.directions_url);

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_ref);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in some browsers
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-5 animate-trimly-enter">
      <Card padded={false} className="overflow-hidden border-[#202D48]">
        <div className="bg-[#202D48] bg-dot-grid-navy px-6 py-8 text-center space-y-4">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-xl bg-[#F5FA16] text-[#192D32]">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#F5FA16] uppercase">
              Appointment Confirmed
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              You&rsquo;re all set, {booking.customer_name.split(' ')[0]}
            </h1>
            <p className="text-sm text-[#D5EDF0]">
              Save your booking reference below and arrive 5 minutes early.
            </p>
          </div>

          <div className="mx-auto flex max-w-xs items-center justify-between gap-3 rounded-xl border border-[#3B517B] bg-[#162036] px-4 py-3">
            <div className="text-left">
              <div className="text-[10px] font-semibold tracking-[0.12em] text-[#B8DDE1] uppercase">
                Booking Reference
              </div>
              <div className="mt-0.5 font-display text-xl font-bold tracking-[0.08em] text-[#F5FA16] tabular-nums">
                {booking.booking_ref}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3B517B] bg-[#202D48] text-white hover:bg-[#F5FA16] hover:text-[#192D32] hover:border-[#F5FA16] transition-colors cursor-pointer"
              aria-label="Copy booking reference"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 bg-white">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
              <Scissors className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-[#192D32]">{booking.service_name}</span>
                <span className="font-display font-bold text-[#202D48] tabular-nums">
                  {formatInr(booking.price_inr)}
                </span>
              </div>
              <div className="mt-0.5 text-[13px] text-[#466168] tabular-nums">
                {formatDuration(booking.duration_minutes)} · Pay at salon
              </div>
            </div>
          </div>

          <div className="border-t border-[#D5EDF0] pt-4 flex items-start gap-3">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[#192D32]">{formatIsoDateLong(booking.start_at)}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[13px] font-medium text-[#202D48] tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#466168]" aria-hidden="true" />
                {formatTimeRangeIst(booking.start_at, booking.end_at)} (IST)
              </div>
            </div>
          </div>

          <div className="border-t border-[#D5EDF0] pt-4 flex items-start gap-3">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
              <MapPin className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[#192D32]">{booking.salon_name}</div>
              <div className="mt-0.5 text-[13px] text-[#466168]">
                {booking.salon_address}, {booking.salon_city}
              </div>
              {booking.salon_landmark && (
                <div className="mt-0.5 text-[12px] text-[#647F86]">{booking.salon_landmark}</div>
              )}
            </div>
          </div>

          <div className="border-t border-[#D5EDF0] pt-4 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="text-[#466168] font-medium">Booked for</span>
            <span className="font-semibold text-[#192D32] tabular-nums">
              {booking.customer_name} · {formatPhoneDisplay(booking.customer_phone)}
            </span>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {directionsHref && (
          <a
            href={directionsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#202D48] bg-[#F5FA16] px-5 text-sm font-semibold text-[#192D32] transition-colors hover:bg-[#E9EE0D]"
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            Get Directions
          </a>
        )}
        {booking.salon_phone && (
          <a
            href={`tel:${booking.salon_phone.replace(/\s+/g, '')}`}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#A7CBD0] bg-white px-5 text-sm font-semibold text-[#192D32] transition-colors hover:border-[#202D48] hover:bg-[#B8DDE1]/40"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            Call Salon
          </a>
        )}
      </div>

      <Button variant="ghost" fullWidth onClick={onBookAnother}>
        Book another appointment
      </Button>
    </div>
  );
}
