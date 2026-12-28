import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { TextField } from '../ui/Field';
import { createOwnerBlock } from '../../lib/api';
import { istDateTimeToIso } from '../../lib/datetime';
import { generateIdempotencyKey } from '../../lib/validation';

interface AddBlockModalProps {
  open: boolean;
  onClose: () => void;
  salonId: string;
  defaultDate: string;
  onCreated: () => void;
}

export function AddBlockModal({ open, onClose, salonId, defaultDate, onCreated }: AddBlockModalProps) {
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState('13:00');
  const [endTime, setEndTime] = useState('14:00');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDate(defaultDate);
      setError(null);
    }
  }, [open, defaultDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!date || !startTime || !endTime) {
      setError('Choose a date, start time, and end time.');
      return;
    }

    const startIso = istDateTimeToIso(date, startTime);
    const endIso = istDateTimeToIso(date, endTime);

    if (new Date(endIso) <= new Date(startIso)) {
      setError('End time must be after start time.');
      return;
    }

    setSaving(true);
    const res = await createOwnerBlock({
      salonId,
      startAt: startIso,
      endAt: endIso,
      reason,
      idempotencyKey: generateIdempotencyKey(),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setReason('');
    onCreated();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Block time"
      subtitle="Unavailable to customers immediately. Existing bookings cannot be overlapped."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextField
          id="block-date"
          label="Date"
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />

        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="block-start"
            label="From (IST)"
            type="time"
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
          <TextField
            id="block-end"
            label="Until (IST)"
            type="time"
            required
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
        </div>

        <TextField
          id="block-reason"
          label="Reason (optional)"
          placeholder="Lunch break, errand, cleaning..."
          maxLength={120}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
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
            Block time
          </Button>
        </div>
      </form>
    </Modal>
  );
}
