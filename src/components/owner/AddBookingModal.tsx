import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { SelectField, TextAreaField, TextField } from '../ui/Field';
import { createOwnerBooking } from '../../lib/api';
import { istDateTimeToIso } from '../../lib/datetime';
import { formatDuration, formatInr } from '../../lib/format';
import { generateIdempotencyKey, normalizeIndianPhone } from '../../lib/validation';
import type { Service } from '../../types/trimly';

interface AddBookingModalProps {
  open: boolean;
  onClose: () => void;
  salonId: string;
  services: Service[];
  defaultDate: string;
  onCreated: () => void;
}

export function AddBookingModal({
  open,
  onClose,
  salonId,
  services,
  defaultDate,
  onCreated,
}: AddBookingModalProps) {
  const [source, setSource] = useState<'walk_in' | 'phone'>('walk_in');
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('11:00');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDate(defaultDate);
      if (!serviceId && services[0]) setServiceId(services[0].id);
      setError(null);
    }
  }, [open, defaultDate, services, serviceId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!serviceId) {
      setError('Select a service.');
      return;
    }
    if (customerName.trim().length < 2) {
      setError('Enter the customer name (at least 2 characters).');
      return;
    }
    if (!normalizeIndianPhone(customerPhone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!date || !time) {
      setError('Select a date and start time.');
      return;
    }

    setSaving(true);
    const res = await createOwnerBooking({
      salonId,
      serviceId,
      startAt: istDateTimeToIso(date, time),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      source,
      notes,
      idempotencyKey: generateIdempotencyKey(),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    onCreated();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add walk-in or phone booking"
      subtitle="Saved with the same overlap protection as online bookings."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Booking source">
          {(
            [
              { id: 'walk_in', label: 'Walk-in' },
              { id: 'phone', label: 'Phone booking' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={source === opt.id}
              onClick={() => setSource(opt.id)}
              className={`min-h-[44px] rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                source === opt.id
                  ? 'border-[#202D48] bg-[#F5FA16] text-[#192D32]'
                  : 'border-[#A7CBD0] bg-[#D5EDF0]/40 text-[#466168] hover:border-[#202D48] hover:text-[#192D32]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <SelectField
          id="owner-booking-service"
          label="Service"
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          required
        >
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — {formatInr(s.price_inr)} ({formatDuration(s.duration_minutes)})
            </option>
          ))}
        </SelectField>

        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="owner-booking-date"
            label="Date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <TextField
            id="owner-booking-time"
            label="Start time (IST)"
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>

        <TextField
          id="owner-booking-name"
          label="Customer name"
          placeholder="e.g. Vikram Nair"
          required
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
        />

        <TextField
          id="owner-booking-phone"
          label="Mobile number"
          type="tel"
          inputMode="tel"
          placeholder="98450 12345"
          required
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
        />

        <TextAreaField
          id="owner-booking-notes"
          label="Notes (optional)"
          placeholder="Preferred length or style note..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#B42318]/40 bg-[#B42318]/8 px-3.5 py-2.5 text-[13px] font-medium text-[#B42318]"
          >
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save booking
          </Button>
        </div>
      </form>
    </Modal>
  );
}
