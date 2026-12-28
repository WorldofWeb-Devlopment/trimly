import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  RotateCcw,
  Scissors,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { TextField } from '../ui/Field';
import {
  formatIsoDateLong,
  formatTimeRangeIst,
  isoToIstHHMM,
  istDateTimeToIso,
  toIstDateString,
} from '../../lib/datetime';
import { formatDuration, formatInr } from '../../lib/format';
import { formatPhoneDisplay } from '../../lib/validation';
import type { OwnerReservation } from '../../types/trimly';

function BookingSummaryStrip({ item }: { item: OwnerReservation }) {
  return (
    <div className="rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/55 p-4 space-y-2 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {item.booking_code && (
            <span className="rounded-md bg-[#202D48] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#F5FA16]">
              {item.booking_code}
            </span>
          )}
          {item.booking_ref && (
            <span className="rounded-md border border-[#A7CBD0] bg-white px-2 py-0.5 font-mono text-[11px] text-[#192D32]">
              Ref: {item.booking_ref}
            </span>
          )}
        </div>
        {item.price_inr !== null && (
          <span className="font-display text-[15px] font-bold text-[#202D48] tabular-nums">
            {formatInr(item.price_inr)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 pt-1">
        <div className="inline-flex items-center gap-1.5 font-semibold text-[#192D32]">
          <User className="h-3.5 w-3.5 text-[#202D48]" />
          {item.customer_name || 'Blocked time'}
        </div>
        <div className="inline-flex items-center gap-1.5 text-[#192D32]">
          <Scissors className="h-3.5 w-3.5 text-[#202D48]" />
          {item.service_name || item.block_reason || 'Unavailable'}
        </div>
        <div className="inline-flex items-center gap-1.5 text-[#466168] sm:col-span-2 tabular-nums">
          <Clock className="h-3.5 w-3.5 text-[#202D48]" />
          {formatIsoDateLong(item.start_at)} · {formatTimeRangeIst(item.start_at, item.end_at)} (IST)
        </div>
      </div>
    </div>
  );
}

/* ---------------- 1. View Details Modal ---------------- */
interface BookingDetailsModalProps {
  open: boolean;
  item: OwnerReservation | null;
  salonName: string;
  barberName?: string;
  onClose: () => void;
}

export function BookingDetailsModal({
  open,
  item,
  salonName,
  barberName,
  onClose,
}: BookingDetailsModalProps) {
  if (!item) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Booking Details"
      subtitle={item.booking_code ? `${item.booking_code} · Full appointment record` : 'Appointment record'}
      size="md"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {item.booking_code && (
            <span className="rounded-md bg-[#202D48] px-2.5 py-1 font-mono text-xs font-semibold text-[#F5FA16]">
              {item.booking_code}
            </span>
          )}
          {item.booking_ref && (
            <Badge tone="neutral">Ref: {item.booking_ref}</Badge>
          )}
          {item.archived_at ? (
            <Badge tone="neutral">Archived</Badge>
          ) : (
            <Badge
              tone={
                item.status === 'completed'
                  ? 'success'
                  : item.status === 'cancelled'
                    ? 'danger'
                    : 'navy'
              }
            >
              {item.status}
            </Badge>
          )}
          <Badge tone="neutral">{item.source.replace('_', ' ')}</Badge>
        </div>

        <div className="divide-y divide-[#D5EDF0] rounded-xl border border-[#A7CBD0] bg-white px-4">
          <div className="py-3 flex items-start gap-3">
            <User className="mt-0.5 h-4 w-4 text-[#202D48]" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#466168]">
                Customer
              </div>
              <div className="font-semibold text-[#192D32]">{item.customer_name || '—'}</div>
              {item.customer_code && (
                <div className="font-mono text-[11px] text-[#466168]">{item.customer_code}</div>
              )}
              {item.customer_phone && (
                <a
                  href={`tel:${item.customer_phone}`}
                  className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-[#202D48] hover:underline tabular-nums"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {formatPhoneDisplay(item.customer_phone)}
                </a>
              )}
            </div>
          </div>

          <div className="py-3 flex items-start gap-3">
            <Scissors className="mt-0.5 h-4 w-4 text-[#202D48]" />
            <div className="flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#466168]">
                Service
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-[#192D32]">{item.service_name || '—'}</span>
                <span className="font-display font-bold text-[#202D48] tabular-nums">
                  {item.price_inr !== null ? formatInr(item.price_inr) : '—'}
                </span>
              </div>
              <div className="text-[12px] text-[#466168] tabular-nums">
                {item.duration_minutes ? formatDuration(item.duration_minutes) : '—'}
                {item.service_code ? ` · ${item.service_code}` : ''}
              </div>
            </div>
          </div>

          <div className="py-3 flex items-start gap-3">
            <Calendar className="mt-0.5 h-4 w-4 text-[#202D48]" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#466168]">
                Date &amp; Time (IST)
              </div>
              <div className="font-semibold text-[#192D32]">{formatIsoDateLong(item.start_at)}</div>
              <div className="text-[13px] text-[#466168] tabular-nums">
                {formatTimeRangeIst(item.start_at, item.end_at)}
              </div>
            </div>
          </div>

          <div className="py-3 flex items-start gap-3">
            <MapPin className="mt-0.5 h-4 w-4 text-[#202D48]" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#466168]">
                Salon &amp; Barber
              </div>
              <div className="font-semibold text-[#192D32]">{item.salon_name || salonName}</div>
              <div className="text-[12px] text-[#466168]">
                Barber: {item.barber_name || barberName || '—'}
                {item.salon_code ? ` · ${item.salon_code}` : ''}
              </div>
            </div>
          </div>

          {item.notes && (
            <div className="py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#466168]">
                Notes
              </div>
              <p className="mt-0.5 text-[13px] text-[#192D32] italic">&ldquo;{item.notes}&rdquo;</p>
            </div>
          )}

          <div className="py-3 grid grid-cols-2 gap-3 text-[12px] text-[#466168]">
            <div>
              <span className="font-semibold uppercase tracking-wide text-[10px] block">Booked on</span>
              {formatIsoDateLong(item.created_at)}
            </div>
            {item.cancelled_at && (
              <div>
                <span className="font-semibold uppercase tracking-wide text-[10px] block text-[#B42318]">
                  Cancelled on
                </span>
                {formatIsoDateLong(item.cancelled_at)}
              </div>
            )}
            {item.archived_at && (
              <div>
                <span className="font-semibold uppercase tracking-wide text-[10px] block">
                  Archived on
                </span>
                {formatIsoDateLong(item.archived_at)}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- 2. Confirmation Modal (Complete / Cancel / Archive / Restore / Delete / Remove Block) ---------------- */
export type ConfirmActionType = 'complete' | 'cancel' | 'archive' | 'restore' | 'delete' | 'remove_block';

const CONFIRM_META: Record<
  ConfirmActionType,
  {
    title: string;
    subtitle: string;
    description: string;
    confirmLabel: string;
    variant: 'primary' | 'danger' | 'navy';
    icon: React.ReactNode;
  }
> = {
  complete: {
    title: 'Mark Booking as Completed',
    subtitle: 'Confirm this service has been finished.',
    description: 'Revenue statistics will reflect this appointment as collected.',
    confirmLabel: 'Mark as Completed',
    variant: 'primary',
    icon: <CheckCircle2 className="h-5 w-5 text-[#0F7648]" />,
  },
  cancel: {
    title: 'Cancel Booking',
    subtitle: 'This will release the appointment slot immediately.',
    description: 'Customers will be able to book this time slot again right away.',
    confirmLabel: 'Cancel Booking',
    variant: 'danger',
    icon: <XCircle className="h-5 w-5 text-[#B42318]" />,
  },
  archive: {
    title: 'Archive Booking',
    subtitle: 'Move out of the main schedule view.',
    description:
      'Archived bookings remain accessible under the Archived tab. Completed bookings retain their revenue history.',
    confirmLabel: 'Archive Booking',
    variant: 'navy',
    icon: <Archive className="h-5 w-5 text-[#202D48]" />,
  },
  restore: {
    title: 'Restore Booking',
    subtitle: 'Bring this booking back to the active schedule.',
    description: 'It will reappear under its original status tab (Completed or Cancelled).',
    confirmLabel: 'Restore Booking',
    variant: 'primary',
    icon: <ArchiveRestore className="h-5 w-5 text-[#202D48]" />,
  },
  delete: {
    title: 'Delete Booking Permanently',
    subtitle: 'This action cannot be undone.',
    description:
      'The archived booking record will be permanently removed from the database, including from historical revenue reports.',
    confirmLabel: 'Delete Permanently',
    variant: 'danger',
    icon: <Trash2 className="h-5 w-5 text-[#B42318]" />,
  },
  remove_block: {
    title: 'Remove Blocked Window',
    subtitle: 'This time range will reopen for booking.',
    description: 'Customers will immediately be able to book slots inside this window.',
    confirmLabel: 'Remove Block',
    variant: 'danger',
    icon: <XCircle className="h-5 w-5 text-[#B42318]" />,
  },
};

interface BookingConfirmModalProps {
  open: boolean;
  action: ConfirmActionType | null;
  item: OwnerReservation | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function BookingConfirmModal({
  open,
  action,
  item,
  busy,
  onClose,
  onConfirm,
}: BookingConfirmModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (open) setAcknowledged(false);
  }, [open, action, item]);

  if (!action || !item) return null;
  const meta = CONFIRM_META[action];
  const needsAck = action === 'delete';

  return (
    <Modal open={open} onClose={onClose} title={meta.title} subtitle={meta.subtitle} size="sm">
      <div className="space-y-4">
        <BookingSummaryStrip item={item} />

        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-[13px] ${
            action === 'delete' || action === 'cancel'
              ? 'border-[#B42318]/35 bg-[#B42318]/6 text-[#192D32]'
              : 'border-[#A7CBD0] bg-white text-[#466168]'
          }`}
        >
          <span className="mt-0.5 shrink-0">{meta.icon}</span>
          <p className="leading-relaxed">{meta.description}</p>
        </div>

        {needsAck && (
          <label className="flex items-start gap-2.5 rounded-xl border border-[#B42318]/35 bg-white p-3 text-[13px] font-medium text-[#192D32] cursor-pointer">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#B42318]"
            />
            <span>
              I understand that <strong>{item.booking_code || item.booking_ref}</strong> will be permanently deleted and cannot be recovered.
            </span>
          </label>
        )}

        <div className="flex justify-end gap-2.5 pt-1">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Keep as is
          </Button>
          <Button
            variant={meta.variant}
            loading={busy}
            disabled={needsAck && !acknowledged}
            onClick={() => void onConfirm()}
          >
            {meta.confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- 3. Reschedule / Rebook Modal ---------------- */
interface RescheduleRebookModalProps {
  open: boolean;
  mode: 'reschedule' | 'rebook';
  item: OwnerReservation | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (newStartIso: string) => Promise<void>;
}

export function RescheduleRebookModal({
  open,
  mode,
  item,
  busy,
  error,
  onClose,
  onSubmit,
}: RescheduleRebookModalProps) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open && item) {
      setDate(toIstDateString(item.start_at));
      setTime(isoToIstHHMM(item.start_at));
      setLocalError(null);
    }
  }, [open, item]);

  if (!item) return null;

  const isRebook = mode === 'rebook';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!date || !time) {
      setLocalError('Choose a valid date and start time.');
      return;
    }
    const iso = istDateTimeToIso(date, time);
    await onSubmit(iso);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isRebook ? 'Rebook Cancelled Appointment' : 'Reschedule Booking'}
      subtitle={
        isRebook
          ? 'Creates a new confirmed booking using the same customer and service details.'
          : 'Moves this booking to a new time with automatic overlap protection.'
      }
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <BookingSummaryStrip item={item} />

        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="reschedule-date"
            label="New date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <TextField
            id="reschedule-time"
            label="New time (IST)"
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>

        {(localError || error) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#B42318]/40 bg-[#B42318]/8 px-3.5 py-2.5 text-[13px] font-medium text-[#B42318]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{localError || error}</span>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-1">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {isRebook ? (
              <>
                <RotateCcw className="h-4 w-4" />
                Confirm Rebook
              </>
            ) : (
              <>
                <CalendarClock className="h-4 w-4" />
                Confirm Reschedule
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
