import { useState } from 'react';
import { Clock, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { TextAreaField, TextField } from '../ui/Field';
import { EmptyState } from '../ui/StateBlock';
import { upsertService } from '../../lib/api';
import { formatDuration, formatInr } from '../../lib/format';
import { serviceFormSchema } from '../../lib/validation';
import type { Service } from '../../types/trimly';

interface ServicesTabProps {
  salonId: string;
  services: Service[];
  onChanged: () => Promise<void>;
}

interface DraftService {
  id: string | null;
  name: string;
  description: string;
  price_inr: string;
  duration_minutes: string;
  is_published: boolean;
  sort_order: number;
}

const emptyDraft = (order: number): DraftService => ({
  id: null,
  name: '',
  description: '',
  price_inr: '500',
  duration_minutes: '30',
  is_published: true,
  sort_order: order,
});

export function ServicesTab({ salonId, services, onChanged }: ServicesTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<DraftService>(emptyDraft(services.length + 1));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const openNew = () => {
    setDraft(emptyDraft(services.length + 1));
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (service: Service) => {
    setDraft({
      id: service.id,
      name: service.name,
      description: service.description,
      price_inr: String(service.price_inr),
      duration_minutes: String(service.duration_minutes),
      is_published: service.is_published ?? true,
      sort_order: service.sort_order,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = serviceFormSchema.safeParse({
      name: draft.name,
      description: draft.description,
      price_inr: draft.price_inr,
      duration_minutes: draft.duration_minutes,
      is_published: draft.is_published,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check service details.');
      return;
    }

    setSaving(true);
    const res = await upsertService({
      salonId,
      serviceId: draft.id,
      name: parsed.data.name,
      description: parsed.data.description,
      price_inr: parsed.data.price_inr,
      duration_minutes: parsed.data.duration_minutes,
      is_published: parsed.data.is_published,
      is_active: true,
      sort_order: draft.sort_order,
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setModalOpen(false);
    setBanner(draft.id ? 'Service updated. Existing bookings kept their original price & duration.' : 'Service added.');
    await onChanged();
  };

  const handleArchive = async (service: Service) => {
    setBusyId(service.id);
    const res = await upsertService({
      salonId,
      serviceId: service.id,
      name: service.name,
      description: service.description,
      price_inr: service.price_inr,
      duration_minutes: service.duration_minutes,
      is_published: false,
      is_active: false,
      sort_order: service.sort_order,
    });
    setBusyId(null);
    if (!res.ok) {
      setBanner(res.message);
      return;
    }
    setBanner(`Removed "${service.name}" from the menu. Past bookings remain unchanged.`);
    await onChanged();
  };

  const handleTogglePublish = async (service: Service) => {
    setBusyId(service.id);
    const res = await upsertService({
      salonId,
      serviceId: service.id,
      name: service.name,
      description: service.description,
      price_inr: service.price_inr,
      duration_minutes: service.duration_minutes,
      is_published: !(service.is_published ?? true),
      is_active: true,
      sort_order: service.sort_order,
    });
    setBusyId(null);
    if (res.ok) await onChanged();
  };

  return (
    <div className="space-y-5 animate-trimly-enter">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#A7CBD0] pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#192D32]">Services</h2>
          <p className="mt-0.5 text-[13px] text-[#466168]">
            Changes apply to new bookings only — existing bookings keep their booked price and duration.
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" />
          Add service
        </Button>
      </div>

      {banner && (
        <div className="rounded-xl border border-[#202D48]/30 bg-white px-4 py-3 text-[13px] font-medium text-[#192D32]">
          {banner}
        </div>
      )}

      {services.length === 0 ? (
        <EmptyState
          title="No services yet"
          description="Add your first haircut or grooming service so customers can book online."
          actionLabel="Add service"
          onAction={openNew}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {services.map((service) => {
            const published = service.is_published ?? true;
            return (
              <Card key={service.id} className="flex flex-col justify-between gap-4 hover:border-[#202D48]">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-[17px] font-bold text-[#192D32]">
                          {service.name}
                        </h3>
                        {service.service_code && (
                          <span className="rounded-md border border-[#A7CBD0] bg-[#D5EDF0] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#192D32]">
                            {service.service_code}
                          </span>
                        )}
                        <Badge tone={published ? 'success' : 'neutral'}>
                          {published ? 'Live' : 'Hidden'}
                        </Badge>
                      </div>
                      {service.description && (
                        <p className="mt-1.5 text-[13px] text-[#466168] leading-relaxed">
                          {service.description}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-display text-[19px] font-bold text-[#202D48] tabular-nums">
                        {formatInr(service.price_inr)}
                      </div>
                      <div className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#D5EDF0] px-2 py-0.5 text-[11px] font-semibold text-[#192D32] tabular-nums">
                        <Clock className="h-3 w-3" />
                        {formatDuration(service.duration_minutes)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#D5EDF0] pt-3">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(service)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === service.id}
                    onClick={() => void handleTogglePublish(service)}
                  >
                    {published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {published ? 'Hide' : 'Publish'}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busyId === service.id}
                    onClick={() => void handleArchive(service)}
                    className="ml-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={draft.id ? 'Edit service' : 'Add service'}
        subtitle="Existing bookings keep their original price and duration snapshot."
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <TextField
            id="srv-name"
            label="Service name"
            placeholder="e.g. Signature Haircut"
            required
            value={draft.name}
            onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
          />
          <TextAreaField
            id="srv-desc"
            label="Description (optional)"
            placeholder="What is included in this service?"
            value={draft.description}
            onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              id="srv-price"
              label="Price (INR)"
              type="number"
              min={0}
              max={100000}
              step={1}
              required
              value={draft.price_inr}
              onChange={(e) => setDraft((p) => ({ ...p, price_inr: e.target.value }))}
            />
            <TextField
              id="srv-duration"
              label="Duration (minutes)"
              type="number"
              min={5}
              max={480}
              step={5}
              required
              value={draft.duration_minutes}
              onChange={(e) => setDraft((p) => ({ ...p, duration_minutes: e.target.value }))}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#192D32] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.is_published}
              onChange={(e) => setDraft((p) => ({ ...p, is_published: e.target.checked }))}
              className="h-4 w-4 accent-[#202D48]"
            />
            Visible on the public booking page
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#B42318]/40 bg-[#B42318]/8 px-3.5 py-2.5 text-[13px] font-medium text-[#B42318]"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save service
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
