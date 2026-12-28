import { useEffect, useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { SelectField, TextAreaField, TextField } from '../ui/Field';
import { updateOpeningHours, updateSalonDetails } from '../../lib/api';
import { DAY_NAMES } from '../../lib/datetime';
import { salonDetailsSchema } from '../../lib/validation';
import type { Barber, OpeningHour, Salon } from '../../types/trimly';

interface SettingsTabProps {
  salon: Salon;
  barber: Barber | null;
  ownerCode?: string;
  openingHours: OpeningHour[];
  onChanged: () => Promise<void>;
}

export function SettingsTab({ salon, barber, ownerCode, openingHours, onChanged }: SettingsTabProps) {
  const [name, setName] = useState(salon.name);
  const [tagline, setTagline] = useState(salon.tagline);
  const [address, setAddress] = useState(salon.address);
  const [city, setCity] = useState(salon.city);
  const [landmark, setLandmark] = useState(salon.landmark);
  const [phone, setPhone] = useState(salon.phone);
  const [directionsUrl, setDirectionsUrl] = useState(salon.directions_url);
  const [slotInterval, setSlotInterval] = useState<string>(String(salon.slot_interval_minutes));
  const [leadMinutes, setLeadMinutes] = useState(String(salon.booking_lead_minutes));
  const [horizonDays, setHorizonDays] = useState(String(salon.booking_horizon_days));
  const [barberName, setBarberName] = useState(barber?.name ?? '');
  const [barberBio, setBarberBio] = useState(barber?.bio ?? '');

  const [hours, setHours] = useState<OpeningHour[]>(() =>
    Array.from({ length: 7 }, (_, dow) => {
      const existing = openingHours.find((h) => h.day_of_week === dow);
      return existing ?? { day_of_week: dow, is_open: dow !== 1, open_time: '10:00', close_time: '21:00' };
    }),
  );

  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsMsg, setDetailsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [hoursSaving, setHoursSaving] = useState(false);
  const [hoursMsg, setHoursMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setName(salon.name);
    setTagline(salon.tagline);
    setAddress(salon.address);
    setCity(salon.city);
    setLandmark(salon.landmark);
    setPhone(salon.phone);
    setDirectionsUrl(salon.directions_url);
    setSlotInterval(String(salon.slot_interval_minutes));
    setLeadMinutes(String(salon.booking_lead_minutes));
    setHorizonDays(String(salon.booking_horizon_days));
    setBarberName(barber?.name ?? '');
    setBarberBio(barber?.bio ?? '');
  }, [salon, barber]);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setDetailsMsg(null);

    const parsed = salonDetailsSchema.safeParse({
      name,
      tagline,
      address,
      city,
      landmark,
      phone,
      directions_url: directionsUrl,
      slot_interval_minutes: Number(slotInterval),
      booking_lead_minutes: Number(leadMinutes),
      booking_horizon_days: Number(horizonDays),
      barber_name: barberName,
      barber_bio: barberBio,
    });

    if (!parsed.success) {
      setDetailsMsg({ type: 'err', text: parsed.error.issues[0]?.message ?? 'Check form fields.' });
      return;
    }

    setDetailsSaving(true);
    const res = await updateSalonDetails({
      salonId: salon.id,
      name: parsed.data.name,
      tagline: parsed.data.tagline,
      address: parsed.data.address,
      city: parsed.data.city,
      landmark: parsed.data.landmark,
      phone: parsed.data.phone,
      directions_url: parsed.data.directions_url,
      slot_interval_minutes: parsed.data.slot_interval_minutes,
      booking_lead_minutes: parsed.data.booking_lead_minutes,
      booking_horizon_days: parsed.data.booking_horizon_days,
      barber_name: parsed.data.barber_name,
      barber_bio: parsed.data.barber_bio,
    });
    setDetailsSaving(false);

    if (!res.ok) {
      setDetailsMsg({ type: 'err', text: res.message });
      return;
    }

    setDetailsMsg({ type: 'ok', text: 'Salon details saved.' });
    await onChanged();
  };

  const handleSaveHours = async (e: React.FormEvent) => {
    e.preventDefault();
    setHoursMsg(null);

    for (const day of hours) {
      if (day.is_open && day.close_time <= day.open_time) {
        setHoursMsg({
          type: 'err',
          text: `${DAY_NAMES[day.day_of_week]}: closing time must be after opening time.`,
        });
        return;
      }
    }

    setHoursSaving(true);
    const res = await updateOpeningHours(salon.id, hours);
    setHoursSaving(false);

    if (!res.ok) {
      setHoursMsg({ type: 'err', text: res.message });
      return;
    }

    setHoursMsg({ type: 'ok', text: 'Opening hours updated.' });
    await onChanged();
  };

  const patchDay = (dow: number, patch: Partial<OpeningHour>) => {
    setHours((prev) => prev.map((d) => (d.day_of_week === dow ? { ...d, ...patch } : d)));
  };

  return (
    <div className="space-y-5 animate-trimly-enter">
      <div className="border-b border-[#A7CBD0] pb-4">
        <h2 className="font-display text-2xl font-bold text-[#192D32]">Hours &amp; Salon</h2>
        <p className="mt-0.5 text-[13px] text-[#466168]">
          Update salon profile, barber details, booking rules, and IST operating hours.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form onSubmit={handleSaveDetails} className="xl:col-span-7" noValidate>
          <Card className="space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-[#192D32]">Salon Details</h3>
              <p className="text-[13px] text-[#466168]">
                Shown on your public booking page and confirmation receipt.
              </p>
            </div>

            {(salon.salon_code || barber?.barber_code || ownerCode) && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#202D48] bg-[#202D48] p-4 sm:grid-cols-3 text-white">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B8DDE1]">
                    Salon ID
                  </div>
                  <div className="mt-1 font-mono text-[13px] font-semibold text-[#F5FA16]">
                    {salon.salon_code ?? '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B8DDE1]">
                    Barber ID
                  </div>
                  <div className="mt-1 font-mono text-[13px] font-semibold text-[#F5FA16]">
                    {barber?.barber_code ?? '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B8DDE1]">
                    Owner ID
                  </div>
                  <div className="mt-1 font-mono text-[13px] font-semibold text-[#F5FA16]">
                    {ownerCode ?? '—'}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField id="s-name" label="Salon name" required value={name} onChange={(e) => setName(e.target.value)} />
              <TextField id="s-phone" label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>

            <TextField id="s-tagline" label="Tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} />
            <TextField id="s-address" label="Street address" required value={address} onChange={(e) => setAddress(e.target.value)} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField id="s-city" label="City" required value={city} onChange={(e) => setCity(e.target.value)} />
              <TextField id="s-landmark" label="Landmark (optional)" value={landmark} onChange={(e) => setLandmark(e.target.value)} />
            </div>

            <TextField
              id="s-directions"
              label="Google Maps Directions URL (optional)"
              placeholder="https://maps.google.com/?q=..."
              value={directionsUrl}
              onChange={(e) => setDirectionsUrl(e.target.value)}
            />

            <div className="border-t border-[#D5EDF0] pt-4 space-y-4">
              <h4 className="font-display text-sm font-bold uppercase tracking-[0.06em] text-[#202D48]">
                Barber
              </h4>
              <TextField id="b-name" label="Barber name" required value={barberName} onChange={(e) => setBarberName(e.target.value)} />
              <TextAreaField id="b-bio" label="Short bio (optional)" value={barberBio} onChange={(e) => setBarberBio(e.target.value)} />
            </div>

            <div className="border-t border-[#D5EDF0] pt-4 space-y-4">
              <h4 className="font-display text-sm font-bold uppercase tracking-[0.06em] text-[#202D48]">
                Booking Rules (Asia/Kolkata)
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <SelectField id="s-interval" label="Slot interval" value={slotInterval} onChange={(e) => setSlotInterval(e.target.value)}>
                  <option value="15">Every 15 min</option>
                  <option value="20">Every 20 min</option>
                  <option value="30">Every 30 min</option>
                  <option value="60">Every 60 min</option>
                </SelectField>
                <TextField id="s-lead" label="Min notice (min)" type="number" min={0} max={240} value={leadMinutes} onChange={(e) => setLeadMinutes(e.target.value)} />
                <TextField id="s-horizon" label="Advance days" type="number" min={1} max={60} value={horizonDays} onChange={(e) => setHorizonDays(e.target.value)} />
              </div>
            </div>

            {detailsMsg && (
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-[13px] font-medium ${
                  detailsMsg.type === 'ok'
                    ? 'border-[#0F7648]/35 bg-[#0F7648]/10 text-[#0F7648]'
                    : 'border-[#B42318]/40 bg-[#B42318]/8 text-[#B42318]'
                }`}
              >
                {detailsMsg.text}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={detailsSaving}>
                Save salon details
              </Button>
            </div>
          </Card>
        </form>

        <form onSubmit={handleSaveHours} className="xl:col-span-5" noValidate>
          <Card className="space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-[#192D32]">Opening Hours</h3>
              <p className="text-[13px] text-[#466168]">All hours are in Asia/Kolkata (IST).</p>
            </div>

            <div className="divide-y divide-[#D5EDF0]">
              {hours.map((day) => (
                <div key={day.day_of_week} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <label className="flex min-w-[125px] items-center gap-2.5 text-sm font-semibold text-[#192D32] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={day.is_open}
                      onChange={(e) => patchDay(day.day_of_week, { is_open: e.target.checked })}
                      className="h-4 w-4 accent-[#202D48]"
                    />
                    {DAY_NAMES[day.day_of_week]}
                  </label>

                  {day.is_open ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        aria-label={`${DAY_NAMES[day.day_of_week]} opening time`}
                        value={day.open_time}
                        onChange={(e) => patchDay(day.day_of_week, { open_time: e.target.value })}
                        className="min-h-[38px] rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/35 px-2.5 text-[13px] font-medium text-[#192D32] focus:border-[#202D48] focus:bg-white focus:outline-none"
                      />
                      <span className="text-xs font-medium text-[#466168]">to</span>
                      <input
                        type="time"
                        aria-label={`${DAY_NAMES[day.day_of_week]} closing time`}
                        value={day.close_time}
                        onChange={(e) => patchDay(day.day_of_week, { close_time: e.target.value })}
                        className="min-h-[38px] rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/35 px-2.5 text-[13px] font-medium text-[#192D32] focus:border-[#202D48] focus:bg-white focus:outline-none"
                      />
                    </div>
                  ) : (
                    <span className="rounded-full border border-[#A7CBD0] bg-[#D5EDF0] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#466168]">
                      Closed
                    </span>
                  )}
                </div>
              ))}
            </div>

            {hoursMsg && (
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-[13px] font-medium ${
                  hoursMsg.type === 'ok'
                    ? 'border-[#0F7648]/35 bg-[#0F7648]/10 text-[#0F7648]'
                    : 'border-[#B42318]/40 bg-[#B42318]/8 text-[#B42318]'
                }`}
              >
                {hoursMsg.text}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={hoursSaving}>
                Save hours
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </div>
  );
}
