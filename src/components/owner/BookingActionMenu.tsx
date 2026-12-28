import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  CheckCircle2,
  Eye,
  MoreVertical,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '../../lib/format';
import type { OwnerReservation } from '../../types/trimly';

export type BookingAction =
  | 'view'
  | 'complete'
  | 'reschedule'
  | 'cancel'
  | 'rebook'
  | 'archive'
  | 'restore'
  | 'delete'
  | 'remove_block';

interface MenuOption {
  action: BookingAction;
  label: string;
  icon: React.ReactNode;
  danger?: boolean;
}

function getBookingActionOptions(item: OwnerReservation): MenuOption[] {
  if (item.entry_type === 'block') {
    return item.status === 'active'
      ? [{ action: 'remove_block', label: 'Remove Block', icon: <XCircle className="h-4 w-4" />, danger: true }]
      : [];
  }

  if (item.archived_at) {
    return [
      { action: 'view', label: 'View Details', icon: <Eye className="h-4 w-4" /> },
      { action: 'restore', label: 'Restore Booking', icon: <ArchiveRestore className="h-4 w-4" /> },
      { action: 'delete', label: 'Delete Permanently', icon: <Trash2 className="h-4 w-4" />, danger: true },
    ];
  }

  if (item.status === 'confirmed') {
    return [
      { action: 'view', label: 'View Details', icon: <Eye className="h-4 w-4" /> },
      { action: 'complete', label: 'Mark as Completed', icon: <CheckCircle2 className="h-4 w-4 text-[#0F7648]" /> },
      { action: 'reschedule', label: 'Reschedule', icon: <CalendarClock className="h-4 w-4" /> },
      { action: 'cancel', label: 'Cancel Booking', icon: <XCircle className="h-4 w-4" />, danger: true },
    ];
  }

  if (item.status === 'completed') {
    return [
      { action: 'view', label: 'View Details', icon: <Eye className="h-4 w-4" /> },
      { action: 'archive', label: 'Archive Booking', icon: <Archive className="h-4 w-4" /> },
    ];
  }

  if (item.status === 'cancelled') {
    return [
      { action: 'view', label: 'View Details', icon: <Eye className="h-4 w-4" /> },
      { action: 'rebook', label: 'Rebook', icon: <RotateCcw className="h-4 w-4" /> },
      { action: 'archive', label: 'Archive Booking', icon: <Archive className="h-4 w-4" /> },
    ];
  }

  return [{ action: 'view', label: 'View Details', icon: <Eye className="h-4 w-4" /> }];
}

interface BookingActionMenuProps {
  item: OwnerReservation;
  onAction: (action: BookingAction, item: OwnerReservation) => void;
  align?: 'left' | 'right';
}

export function BookingActionMenu({ item, onAction, align = 'right' }: BookingActionMenuProps) {
  const options = getBookingActionOptions(item);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (options.length === 0) return null;

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label={`Actions for ${item.booking_code || item.customer_name || 'reservation'}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer',
          open
            ? 'border-[#202D48] bg-[#F5FA16] text-[#192D32]'
            : 'border-[#A7CBD0] bg-white text-[#192D32] hover:border-[#202D48] hover:bg-[#D5EDF0]',
        )}
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            'absolute z-40 mt-1.5 min-w-[205px] overflow-hidden rounded-xl border border-[#202D48] bg-white py-1 shadow-xl animate-trimly-enter',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {options.map((opt) => (
            <button
              key={opt.action}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onAction(opt.action, item);
              }}
              className={cn(
                'flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors cursor-pointer',
                opt.danger
                  ? 'text-[#B42318] hover:bg-[#B42318]/8'
                  : 'text-[#192D32] hover:bg-[#D5EDF0]/70',
              )}
            >
              {opt.icon}
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
