import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  Navigation,
  Phone,
  Scissors,
  User,
} from 'lucide-react';
import { BrandMark } from '../components/ui/BrandMark';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { TextAreaField, TextField } from '../components/ui/Field';
import { EmptyState, ErrorState, SkeletonRow } from '../components/ui/StateBlock';
import { SetupNotice } from '../components/ui/SetupNotice';
import { StepIndicator, type BookingStep } from '../components/booking/StepIndicator';
import { BookingSummaryPanel } from '../components/booking/BookingSummaryPanel';
import { DateTimeStep } from '../components/booking/DateTimeStep';
import { ConfirmationView } from '../components/booking/ConfirmationView';
import { ENV, isSupabaseConfigured } from '../lib/config';
import {
  fetchAvailableSlots,
  fetchSalonPublic,
  submitGuestBooking,
} from '../lib/api';
import {
  formatDateLong,
  formatTimeRangeIst,
  formatWallTime,
  getBookingDates,
  getDayOfWeek,
  getTodayIst,
} from '../lib/datetime';
import { cn, formatDuration, formatInr, safeExternalUrl } from '../lib/format';
import {
  customerDetailsSchema,
  formatPhoneDisplay,
  generateIdempotencyKey,
  normalizeIndianPhone,
} from '../lib/validation';
import type {
  AvailabilityResult,
  ConfirmedBooking,
  SalonPublicPayload,
  Service,
  TimeSlot,
} from '../types/trimly';

export function CustomerBookingPage() {
  const { slug } = useParams<{ slug?: string }>();
  const targetSlug = slug || ENV.defaultSalonSlug || undefined;

  const [payload, setPayload] = useState<SalonPublicPayload | null>(null);
  const [loadingSalon, setLoadingSalon] = useState(true);
  const [salonError, setSalonError] = useState<string | null>(null);

  const [step, setStep] = useState<BookingStep>('service');
  const [selectedService, setSelectedService] = useState<Service | null>(null);

  const todayIst = useMemo(() => getTodayIst(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayIst);
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string; notes?: string }>({});

  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedBooking | null>(null);

  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  const loadSalon = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoadingSalon(false);
      return;
    }
    setLoadingSalon(true);
    setSalonError(null);
    const res = await fetchSalonPublic(targetSlug);
    if (!res.ok) {
      setSalonError(res.message);
      setPayload(null);
    } else {
      setPayload({
        salon: res.salon,
        barber: res.barber,
        opening_hours: res.opening_hours,
        services: res.services,
      });
    }
    setLoadingSalon(false);
  }, [targetSlug]);

  useEffect(() => {
    void loadSalon();
  }, [loadSalon]);

  const dates = useMemo(() => {
    return getBookingDates(payload?.salon.booking_horizon_days ?? 14, todayIst);
  }, [payload?.salon.booking_horizon_days, todayIst]);

  const loadSlots = useCallback(async () => {
    if (!payload || !selectedService || !selectedDate) return;
    setLoadingSlots(true);
    setSlotsError(null);
    const res = await fetchAvailableSlots(payload.salon.slug, selectedService.id, selectedDate);
    if (!res.ok) {
      setSlotsError(res.message);
      setAvailability(null);
    } else {
      setAvailability(res);
      setSelectedSlot((prev) =>
        prev && res.slots.some((s) => s.start_at === prev.start_at) ? prev : null,
      );
    }
    setLoadingSlots(false);
  }, [payload, selectedService, selectedDate]);

  useEffect(() => {
    if (step === 'slot' && payload && selectedService) {
      void loadSlots();
    }
  }, [step, payload, selectedService, selectedDate, loadSlots]);

  const resetIdempotencyKey = () => {
    idempotencyKeyRef.current = generateIdempotencyKey();
  };

  const handleSelectService = (service: Service) => {
    if (selectedService?.id !== service.id) {
      setSelectedService(service);
      setSelectedSlot(null);
      setConflictMessage(null);
      resetIdempotencyKey();
    }
  };

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    setSelectedSlot(null);
    setConflictMessage(null);
    resetIdempotencyKey();
  };

  const handleSelectSlot = (slot: TimeSlot) => {
    setSelectedSlot(slot);
    setConflictMessage(null);
    setSubmitError(null);
    resetIdempotencyKey();
  };

  const handleTryNextDay = () => {
    const idx = dates.indexOf(selectedDate);
    if (idx >= 0 && idx < dates.length - 1) {
      handleSelectDate(dates[idx + 1]);
    }
  };

  const handleDetailsNext = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customerDetailsSchema.safeParse({
      name: customerName,
      phone: customerPhone,
      notes: customerNotes,
    });
    if (!parsed.success) {
      const nextErr: { name?: string; phone?: string; notes?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'name' && !nextErr.name) nextErr.name = issue.message;
        if (key === 'phone' && !nextErr.phone) nextErr.phone = issue.message;
        if (key === 'notes' && !nextErr.notes) nextErr.notes = issue.message;
      }
      setFieldErrors(nextErr);
      return;
    }
    setFieldErrors({});
    setCustomerName(parsed.data.name);
    setSubmitError(null);
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmBooking = async () => {
    if (!payload || !selectedService || !selectedSlot) return;
    setSubmitting(true);
    setSubmitError(null);

    const res = await submitGuestBooking({
      salonSlug: payload.salon.slug,
      serviceId: selectedService.id,
      startAt: selectedSlot.start_at,
      customerName,
      customerPhone,
      notes: customerNotes,
      idempotencyKey: idempotencyKeyRef.current,
    });

    setSubmitting(false);

    if (res.ok) {
      setConfirmedBooking(res.booking);
      setConflictMessage(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (res.code === 'SLOT_UNAVAILABLE') {
      setConflictMessage(res.message);
      setSelectedSlot(null);
      resetIdempotencyKey();
      if (res.latest_slots) {
        setAvailability({
          ok: true,
          date: selectedDate,
          is_open: true,
          reason: res.latest_slots.length === 0 ? 'NO_SLOTS' : null,
          slots: res.latest_slots,
        });
      }
      setStep('slot');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (res.code === 'VALIDATION_ERROR') {
      if (res.field === 'customer_name') {
        setFieldErrors({ name: res.message });
        setStep('details');
      } else if (res.field === 'customer_phone') {
        setFieldErrors({ phone: res.message });
        setStep('details');
      } else {
        setSubmitError(res.message);
      }
      return;
    }

    setSubmitError(res.message);
  };

  const handleBookAnother = () => {
    setConfirmedBooking(null);
    setSelectedService(null);
    setSelectedSlot(null);
    setSelectedDate(todayIst);
    setConflictMessage(null);
    setSubmitError(null);
    setStep('service');
    resetIdempotencyKey();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const canJumpTo = (target: BookingStep) => {
    if (target === 'service') return true;
    if (target === 'slot') return Boolean(selectedService);
    if (target === 'details') return Boolean(selectedService && selectedSlot);
    if (target === 'review')
      return Boolean(
        selectedService &&
          selectedSlot &&
          customerName.trim().length >= 2 &&
          normalizeIndianPhone(customerPhone) !== null,
      );
    return false;
  };

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  const todayHours = payload?.opening_hours.find((h) => h.day_of_week === getDayOfWeek(todayIst));
  const directionsHref = safeExternalUrl(payload?.salon.directions_url);

  return (
    <div className="min-h-dvh bg-dot-grid text-[#192D32] flex flex-col">
      {/* Clean customer-only navigation (no Owner Portal link) */}
      <header className="sticky top-0 z-30 border-b border-[#A7CBD0] bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="rounded-xl">
            <BrandMark subtitle={payload?.salon.city} compact />
          </Link>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#A7CBD0] bg-[#D5EDF0] px-3 py-1 text-[10px] font-semibold tracking-[0.1em] uppercase text-[#192D32]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0F7648]" aria-hidden="true" />
            Direct Booking
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-28 sm:px-6 sm:py-8 lg:pb-12">
        {loadingSalon ? (
          <div className="max-w-2xl space-y-4">
            <div className="h-32 animate-pulse rounded-xl border border-[#A7CBD0] bg-[#B8DDE1]/65" />
            <SkeletonRow count={3} />
          </div>
        ) : salonError || !payload ? (
          <div className="mx-auto max-w-lg py-8">
            <ErrorState
              title="Salon unavailable"
              message={salonError ?? 'We could not find this salon booking page.'}
              onRetry={() => void loadSalon()}
            />
          </div>
        ) : confirmedBooking ? (
          <ConfirmationView booking={confirmedBooking} onBookAnother={handleBookAnother} />
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            {/* Primary flow column */}
            <div className="space-y-6 lg:col-span-7">
              {/* Salon header card */}
              <section className="rounded-xl border border-[#A7CBD0] bg-white p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={todayHours?.is_open ? 'success' : 'neutral'}>
                    {todayHours?.is_open
                      ? `Open today · ${formatWallTime(todayHours.open_time)} – ${formatWallTime(todayHours.close_time)}`
                      : 'Closed today'}
                  </Badge>
                  {payload.barber && (
                    <Badge tone="navy">
                      <User className="h-3 w-3 text-[#F5FA16]" aria-hidden="true" />
                      {payload.barber.name}
                    </Badge>
                  )}
                </div>

                <div>
                  <h1 className="font-display text-3xl font-bold tracking-tight text-[#192D32] sm:text-4xl">
                    {payload.salon.name}
                  </h1>
                  {payload.salon.tagline && (
                    <p className="mt-1.5 text-[15px] text-[#466168]">{payload.salon.tagline}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#D5EDF0] pt-3.5 text-[13px] text-[#466168]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0 text-[#202D48]" aria-hidden="true" />
                    <span>
                      {payload.salon.address}, {payload.salon.city}
                      {payload.salon.landmark ? ` (${payload.salon.landmark})` : ''}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {directionsHref && (
                      <a
                        href={directionsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#A7CBD0] bg-[#D5EDF0]/70 px-2.5 py-1 text-[12px] font-semibold text-[#192D32] hover:border-[#202D48] hover:bg-[#F5FA16] transition-colors"
                      >
                        <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                        Directions
                      </a>
                    )}
                    {payload.salon.phone && (
                      <a
                        href={`tel:${payload.salon.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#A7CBD0] bg-[#D5EDF0]/70 px-2.5 py-1 text-[12px] font-semibold text-[#192D32] hover:border-[#202D48] hover:bg-[#B8DDE1] transition-colors tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {payload.salon.phone}
                      </a>
                    )}
                  </div>
                </div>
              </section>

              <StepIndicator
                current={step}
                canJumpTo={canJumpTo}
                onJump={(target) => {
                  setStep(target);
                  setSubmitError(null);
                }}
              />

              {/* Step 1: Service */}
              {step === 'service' && (
                <section className="space-y-4 animate-trimly-enter">
                  <div className="flex items-baseline justify-between border-b border-[#A7CBD0] pb-2">
                    <h2 className="font-display text-[17px] font-bold text-[#192D32]">
                      Choose a service
                    </h2>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#466168]">
                      Prices in INR
                    </span>
                  </div>

                  {payload.services.length === 0 ? (
                    <EmptyState
                      icon={<Scissors className="h-5 w-5" />}
                      title="No services published yet"
                      description="Check back shortly or call the salon directly to book."
                    />
                  ) : (
                    <div className="space-y-3" role="radiogroup" aria-label="Salon services">
                      {payload.services.map((service, index) => {
                        const selected = selectedService?.id === service.id;
                        return (
                          <button
                            key={service.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => handleSelectService(service)}
                            className={cn(
                              'group relative w-full overflow-hidden rounded-xl border p-4 text-left transition-all duration-150 cursor-pointer sm:p-5',
                              selected
                                ? 'border-[#202D48] bg-white ring-1 ring-[#202D48]'
                                : 'border-[#A7CBD0] bg-white hover:border-[#202D48] hover:-translate-y-[1px]',
                            )}
                          >
                            {/* Precision yellow selection stripe */}
                            <span
                              aria-hidden="true"
                              className={cn(
                                'absolute inset-y-0 left-0 w-1.5 transition-colors',
                                selected ? 'bg-[#F5FA16]' : 'bg-transparent group-hover:bg-[#B8DDE1]',
                              )}
                            />
                            <div className="flex items-start justify-between gap-4 pl-1.5">
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[10px] font-semibold text-[#647F86]">
                                    0{index + 1}
                                  </span>
                                  <span className="font-display text-[17px] font-bold text-[#192D32]">
                                    {service.name}
                                  </span>
                                </div>
                                {service.description && (
                                  <p className="text-[13px] leading-relaxed text-[#466168]">
                                    {service.description}
                                  </p>
                                )}
                                <div className="pt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#D5EDF0]/80 px-2.5 py-0.5 text-[12px] font-semibold text-[#192D32] tabular-nums">
                                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                  {formatDuration(service.duration_minutes)}
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <div className="font-display text-[19px] font-bold text-[#202D48] tabular-nums">
                                  {formatInr(service.price_inr)}
                                </div>
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    'mt-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full border transition-colors',
                                    selected
                                      ? 'border-[#202D48] bg-[#F5FA16]'
                                      : 'border-[#7EAAB0] bg-[#D5EDF0]/40',
                                  )}
                                >
                                  {selected && <span className="h-2 w-2 rounded-full bg-[#202D48]" />}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="hidden lg:flex justify-end pt-2">
                    <Button
                      size="lg"
                      disabled={!selectedService}
                      onClick={() => setStep('slot')}
                    >
                      Choose date &amp; time
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </section>
              )}

              {/* Step 2: Date & Time */}
              {step === 'slot' && selectedService && (
                <section className="space-y-5">
                  <DateTimeStep
                    dates={dates}
                    todayIst={todayIst}
                    openingHours={payload.opening_hours}
                    selectedDate={selectedDate}
                    onSelectDate={handleSelectDate}
                    availability={availability}
                    loading={loadingSlots}
                    error={slotsError}
                    onRetry={() => void loadSlots()}
                    selectedSlot={selectedSlot}
                    onSelectSlot={handleSelectSlot}
                    conflictMessage={conflictMessage}
                    onTryNextDay={handleTryNextDay}
                    hasNextDay={dates.indexOf(selectedDate) < dates.length - 1}
                  />

                  <div className="hidden lg:flex items-center justify-between pt-2">
                    <Button variant="ghost" onClick={() => setStep('service')}>
                      <ArrowLeft className="h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      size="lg"
                      disabled={!selectedSlot}
                      onClick={() => setStep('details')}
                    >
                      Continue to details
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </section>
              )}

              {/* Step 3: Guest Details */}
              {step === 'details' && (
                <form onSubmit={handleDetailsNext} noValidate className="space-y-5 animate-trimly-enter">
                  <Card className="space-y-4">
                    <div className="border-b border-[#D5EDF0] pb-3.5">
                      <h2 className="font-display text-[17px] font-bold text-[#192D32]">
                        Your details
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#466168]">
                        No account needed. We only use this to confirm your chair.
                      </p>
                    </div>

                    <TextField
                      id="customer-name"
                      label="Full name"
                      placeholder="e.g. Rohan Sharma"
                      autoComplete="name"
                      required
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                      }}
                      error={fieldErrors.name}
                    />

                    <TextField
                      id="customer-phone"
                      label="Mobile number"
                      type="tel"
                      inputMode="tel"
                      placeholder="98450 12345"
                      autoComplete="tel"
                      hint="10-digit Indian mobile number"
                      required
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                      }}
                      error={fieldErrors.phone}
                    />

                    <TextAreaField
                      id="customer-notes"
                      label="Styling note (optional)"
                      placeholder="Skin fade on sides, keep length on top..."
                      maxLength={200}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      error={fieldErrors.notes}
                    />
                  </Card>

                  <div className="flex items-center justify-between gap-3">
                    <Button variant="ghost" onClick={() => setStep('slot')}>
                      <ArrowLeft className="h-4 w-4" />
                      Back
                    </Button>
                    <Button type="submit" size="lg">
                      Review booking
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </form>
              )}

              {/* Step 4: Review & Confirm */}
              {step === 'review' && selectedService && selectedSlot && (
                <section className="space-y-5 animate-trimly-enter">
                  <Card padded={false} className="overflow-hidden border-[#202D48]">
                    <div className="bg-[#202D48] px-5 py-4 text-white">
                      <h2 className="font-display text-[17px] font-bold">Review your booking</h2>
                      <p className="mt-0.5 text-[13px] text-[#D5EDF0]">
                        Double-check your time before confirming.
                      </p>
                    </div>

                    <div className="p-5 space-y-4 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
                            <Scissors className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-semibold text-[#192D32]">{selectedService.name}</div>
                            <div className="text-[12px] text-[#466168] tabular-nums">
                              {formatDuration(selectedService.duration_minutes)} · {formatInr(selectedService.price_inr)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStep('service')}
                          className="text-xs font-semibold text-[#202D48] underline underline-offset-2 cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="border-t border-[#D5EDF0] pt-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
                            <Calendar className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-semibold text-[#192D32]">{formatDateLong(selectedDate)}</div>
                            <div className="mt-0.5 inline-flex items-center rounded-md bg-[#F5FA16] border border-[#202D48]/30 px-2 py-0.5 text-[12px] font-semibold text-[#192D32] tabular-nums">
                              {formatTimeRangeIst(selectedSlot.start_at, selectedSlot.end_at)} (IST)
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStep('slot')}
                          className="text-xs font-semibold text-[#202D48] underline underline-offset-2 cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="border-t border-[#D5EDF0] pt-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
                            <User className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-semibold text-[#192D32]">{customerName}</div>
                            <div className="text-[12px] text-[#466168] tabular-nums">
                              {formatPhoneDisplay(customerPhone)}
                            </div>
                            {customerNotes.trim() && (
                              <div className="mt-1 text-[12px] text-[#466168] italic">
                                &ldquo;{customerNotes.trim()}&rdquo;
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStep('details')}
                          className="text-xs font-semibold text-[#202D48] underline underline-offset-2 cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="border-t border-[#D5EDF0] pt-4 flex items-start gap-3">
                        <div className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#D5EDF0] text-[#192D32]">
                          <MapPin className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-[#192D32]">{payload.salon.name}</div>
                          <div className="text-[12px] text-[#466168]">
                            {payload.salon.address}, {payload.salon.city}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#A7CBD0] bg-[#D5EDF0]/70 px-5 py-4 flex items-baseline justify-between">
                      <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#466168]">
                        Total (pay at salon)
                      </span>
                      <span className="font-display text-2xl font-bold tracking-tight text-[#202D48] tabular-nums">
                        {formatInr(selectedService.price_inr)}
                      </span>
                    </div>
                  </Card>

                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#B42318]/40 bg-white px-4 py-3 text-[13px] font-medium text-[#B42318]"
                    >
                      {submitError}
                    </div>
                  )}

                  <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <Button variant="ghost" onClick={() => setStep('details')} disabled={submitting}>
                      <ArrowLeft className="h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      size="lg"
                      loading={submitting}
                      onClick={() => void handleConfirmBooking()}
                      className="sm:min-w-[230px]"
                    >
                      {submitting ? 'Confirming...' : `Confirm Booking · ${formatInr(selectedService.price_inr)}`}
                    </Button>
                  </div>
                </section>
              )}
            </div>

            {/* Desktop summary sidebar */}
            <aside className="hidden lg:block lg:col-span-5">
              <BookingSummaryPanel
                salon={payload.salon}
                barber={payload.barber}
                selectedService={selectedService}
                selectedDate={step === 'service' ? null : selectedDate}
                selectedSlot={selectedSlot}
                customerName={customerName}
                customerPhone={customerPhone}
              />
            </aside>
          </div>
        )}
      </main>

      {/* Mobile sticky action bar for step 1 & step 2 */}
      {!loadingSalon && payload && !confirmedBooking && (step === 'service' || step === 'slot') && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#202D48]/20 bg-white px-4 py-3 lg:hidden">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            {step === 'service' ? (
              <>
                <div className="min-w-0">
                  <div className="truncate font-display text-[14px] font-bold text-[#192D32]">
                    {selectedService ? selectedService.name : 'Select a service'}
                  </div>
                  <div className="text-[12px] text-[#466168] tabular-nums">
                    {selectedService
                      ? `${formatInr(selectedService.price_inr)} · ${formatDuration(selectedService.duration_minutes)}`
                      : 'Tap a service to continue'}
                  </div>
                </div>
                <Button
                  disabled={!selectedService}
                  onClick={() => {
                    setStep('slot');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStep('service');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <div className="min-w-0 flex-1 text-center">
                  <div className="truncate font-display text-[13px] font-bold text-[#192D32] tabular-nums">
                    {selectedSlot ? selectedSlot.label : 'Pick a time'}
                  </div>
                </div>
                <Button
                  disabled={!selectedSlot}
                  onClick={() => {
                    setStep('details');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
