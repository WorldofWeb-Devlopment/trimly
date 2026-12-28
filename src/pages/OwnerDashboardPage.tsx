import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  LogOut,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/ui/BrandMark';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState, ErrorState, SkeletonRow } from '../components/ui/StateBlock';
import { SetupNotice } from '../components/ui/SetupNotice';
import { ToastViewport, type ToastItem } from '../components/ui/Toast';
import { AddBookingModal } from '../components/owner/AddBookingModal';
import { AddBlockModal } from '../components/owner/AddBlockModal';
import { BookingActionMenu, type BookingAction } from '../components/owner/BookingActionMenu';
import {
  BookingConfirmModal,
  BookingDetailsModal,
  RescheduleRebookModal,
  type ConfirmActionType,
} from '../components/owner/BookingModals';
import { ServicesTab } from '../components/owner/ServicesTab';
import { SettingsTab } from '../components/owner/SettingsTab';
import { ShareTab } from '../components/owner/ShareTab';
import { isSupabaseConfigured } from '../lib/config';
import { getSupabaseClient } from '../lib/supabase';
import {
  archiveBooking,
  deleteBookingPermanently,
  fetchOwnerDashboard,
  fetchOwnerSalons,
  rebookBooking,
  rescheduleBooking,
  restoreBooking,
  searchOwnerReservations,
  signOutOwner,
  updateReservationStatus,
} from '../lib/api';
import {
  addDays,
  formatDateLabel,
  formatDateLong,
  formatIsoDateLong,
  formatTimeRangeIst,
  getTodayIst,
} from '../lib/datetime';
import { cn, formatDuration, formatInr } from '../lib/format';
import { formatPhoneDisplay, generateIdempotencyKey } from '../lib/validation';
import type { OwnerReservation, OwnerSalonBundle } from '../types/trimly';

type DashboardTab = 'schedule' | 'services' | 'share' | 'settings';
type BookingFilter = 'all' | 'confirmed' | 'completed' | 'cancelled' | 'archived';

const SOURCE_LABELS: Record<OwnerReservation['source'], string> = {
  online: 'Online',
  walk_in: 'Walk-in',
  phone: 'Phone',
  owner_block: 'Blocked',
};

function getStatusBadge(
  item: OwnerReservation,
): { tone: 'success' | 'navy' | 'volt' | 'danger' | 'warning' | 'neutral'; label: string } {
  if (item.entry_type === 'block') {
    return item.status === 'active'
      ? { tone: 'volt', label: 'Blocked' }
      : { tone: 'neutral', label: 'Removed' };
  }
  if (item.archived_at) {
    return { tone: 'neutral', label: `Archived · ${item.status}` };
  }
  switch (item.status) {
    case 'confirmed':
      return { tone: 'navy', label: 'Confirmed' };
    case 'completed':
      return { tone: 'success', label: 'Completed' };
    case 'cancelled':
      return { tone: 'danger', label: 'Cancelled' };
    default:
      return { tone: 'neutral', label: item.status };
  }
}

export function OwnerDashboardPage() {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [userEmail, setUserEmail] = useState<string>('');

  const [bundle, setBundle] = useState<OwnerSalonBundle | null>(null);
  const [salonError, setSalonError] = useState<string | null>(null);
  const [loadingSalon, setLoadingSalon] = useState(true);

  const [activeTab, setActiveTab] = useState<DashboardTab>('schedule');
  const [statusFilter, setStatusFilter] = useState<BookingFilter>('all');
  const todayIst = useMemo(() => getTodayIst(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayIst);

  const [reservations, setReservations] = useState<OwnerReservation[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<OwnerReservation[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Modals & action state
  const [addBookingOpen, setAddBookingOpen] = useState(false);
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const [detailsItem, setDetailsItem] = useState<OwnerReservation | null>(null);
  const [confirmState, setConfirmState] = useState<{ action: ConfirmActionType; item: OwnerReservation } | null>(null);
  const [timeModalState, setTimeModalState] = useState<{ mode: 'reschedule' | 'rebook'; item: OwnerReservation } | null>(null);
  const [timeModalError, setTimeModalError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pushToast = useCallback((tone: ToastItem['tone'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadOwnerBundle = useCallback(async () => {
    setLoadingSalon(true);
    setSalonError(null);
    const res = await fetchOwnerSalons();
    if (!res.ok) {
      setSalonError(res.message);
      setBundle(null);
    } else if (res.salons.length === 0) {
      setSalonError('No salon is linked to this owner account yet.');
      setBundle(null);
    } else {
      setBundle(res.salons[0]);
    }
    setLoadingSalon(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthChecked(true);
      setLoadingSalon(false);
      return;
    }

    const supabase = getSupabaseClient();
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (!data.session) {
        navigate('/owner/login', { replace: true });
        return;
      }
      setUserEmail(data.session.user.email ?? '');
      setAuthChecked(true);
      void loadOwnerBundle();
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (!session) {
        navigate('/owner/login', { replace: true });
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate, loadOwnerBundle]);

  const loadDashboard = useCallback(async () => {
    if (!bundle) return;
    setLoadingSchedule(true);
    setScheduleError(null);
    const res = await fetchOwnerDashboard(bundle.salon.id, selectedDate);
    if (!res.ok) {
      setScheduleError(res.message);
    } else {
      setReservations(res.reservations);
    }
    setLoadingSchedule(false);
  }, [bundle, selectedDate]);

  useEffect(() => {
    if (bundle && activeTab === 'schedule') {
      void loadDashboard();
    }
  }, [bundle, selectedDate, activeTab, loadDashboard]);

  // Debounced cross-date search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!bundle || activeTab !== 'schedule') return;
    if (trimmed.length < 2) {
      setSearchResults(null);
      setSearchError(null);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(() => {
      void searchOwnerReservations(bundle.salon.id, trimmed).then((res) => {
        if (cancelled) return;
        setSearching(false);
        if (res.ok) {
          setSearchResults(res.reservations);
        } else {
          setSearchError(res.message);
          setSearchResults([]);
        }
      });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bundle, activeTab, searchQuery]);

  const refreshAfterAction = useCallback(async () => {
    await loadDashboard();
    if (bundle && searchQuery.trim().length >= 2) {
      const sRes = await searchOwnerReservations(bundle.salon.id, searchQuery.trim());
      if (sRes.ok) setSearchResults(sRes.reservations);
    }
  }, [bundle, searchQuery, loadDashboard]);

  const isSearchMode = searchQuery.trim().length >= 2;
  const sourceList = useMemo(
    () => (isSearchMode ? (searchResults ?? []) : reservations),
    [isSearchMode, searchResults, reservations],
  );

  // Dynamic tab counts (archived bookings are excluded from main schedule counts)
  const filterCounts = useMemo(() => {
    const bookings = sourceList.filter((r) => r.entry_type === 'booking');
    const nonArchivedBookings = bookings.filter((r) => !r.archived_at);
    const archivedBookings = bookings.filter((r) => Boolean(r.archived_at));
    const blocks = sourceList.filter((r) => r.entry_type === 'block');

    return {
      all: nonArchivedBookings.length + blocks.length,
      confirmed: nonArchivedBookings.filter((r) => r.status === 'confirmed').length,
      completed: nonArchivedBookings.filter((r) => r.status === 'completed').length,
      cancelled: nonArchivedBookings.filter((r) => r.status === 'cancelled').length,
      archived: archivedBookings.length,
    };
  }, [sourceList]);

  const displayedReservations = useMemo(() => {
    return sourceList.filter((item) => {
      if (statusFilter === 'archived') {
        return item.entry_type === 'booking' && Boolean(item.archived_at);
      }
      if (item.archived_at) return false;
      if (statusFilter === 'all') return true;
      return item.entry_type === 'booking' && item.status === statusFilter;
    });
  }, [sourceList, statusFilter]);

  // Revenue stats: archived COMPLETED bookings retain revenue history!
  const analytics = useMemo(() => {
    const allBookings = reservations.filter((r) => r.entry_type === 'booking');
    const nonCancelledBookings = allBookings.filter((r) => r.status !== 'cancelled');
    const completedBookings = allBookings.filter((r) => r.status === 'completed');
    const archivedCompletedInr = completedBookings
      .filter((r) => Boolean(r.archived_at))
      .reduce((sum, r) => sum + (r.price_inr ?? 0), 0);
    const confirmedBookings = allBookings.filter((r) => r.status === 'confirmed' && !r.archived_at);
    const cancelledBookings = allBookings.filter((r) => r.status === 'cancelled');
    const activeBlocks = reservations.filter(
      (r) => r.entry_type === 'block' && r.status === 'active',
    );
    const projectedInr = nonCancelledBookings.reduce((sum, r) => sum + (r.price_inr ?? 0), 0);
    const completedInr = completedBookings.reduce((sum, r) => sum + (r.price_inr ?? 0), 0);

    const activeNonArchived = nonCancelledBookings.filter((r) => !r.archived_at);
    const onlineCount = activeNonArchived.filter((r) => r.source === 'online').length;
    const walkInCount = activeNonArchived.filter((r) => r.source === 'walk_in').length;
    const phoneCount = activeNonArchived.filter((r) => r.source === 'phone').length;
    const totalForBar = Math.max(1, activeNonArchived.length);

    return {
      totalBookings: nonCancelledBookings.length,
      confirmed: confirmedBookings.length,
      completed: completedBookings.length,
      cancelled: cancelledBookings.length,
      blocks: activeBlocks.length,
      projectedInr,
      completedInr,
      archivedCompletedInr,
      onlinePct: Math.round((onlineCount / totalForBar) * 100),
      walkInPct: Math.round((walkInCount / totalForBar) * 100),
      phonePct: Math.round((phoneCount / totalForBar) * 100),
      onlineCount,
      walkInCount,
      phoneCount,
      completionPct: nonCancelledBookings.length
        ? Math.round((completedBookings.length / nonCancelledBookings.length) * 100)
        : 0,
    };
  }, [reservations]);

  const handleActionSelect = (action: BookingAction, item: OwnerReservation) => {
    if (action === 'view') {
      setDetailsItem(item);
      return;
    }
    if (action === 'reschedule' || action === 'rebook') {
      setTimeModalError(null);
      setTimeModalState({ mode: action, item });
      return;
    }
    setConfirmState({ action, item });
  };

  const handleExecuteConfirm = async () => {
    if (!confirmState) return;
    const { action, item } = confirmState;
    const refLabel = item.booking_code || item.booking_ref || 'booking';
    setActionBusy(true);

    let ok = false;
    let errorMsg = '';
    let successMsg = '';

    if (action === 'complete') {
      const res = await updateReservationStatus(item.id, 'completed');
      ok = res.ok;
      errorMsg = res.ok ? '' : res.message;
      successMsg = `${refLabel} marked as completed. Revenue updated.`;
    } else if (action === 'cancel') {
      const res = await updateReservationStatus(item.id, 'cancelled');
      ok = res.ok;
      errorMsg = res.ok ? '' : res.message;
      successMsg = `${refLabel} cancelled. Time slot is now open for booking.`;
    } else if (action === 'remove_block') {
      const res = await updateReservationStatus(item.id, 'removed');
      ok = res.ok;
      errorMsg = res.ok ? '' : res.message;
      successMsg = 'Blocked window removed. Time slot reopened.';
    } else if (action === 'archive') {
      const res = await archiveBooking(item.id);
      ok = res.ok;
      errorMsg = res.ok ? '' : res.message;
      successMsg = `${refLabel} moved to Archived.`;
    } else if (action === 'restore') {
      const res = await restoreBooking(item.id);
      ok = res.ok;
      errorMsg = res.ok ? '' : res.message;
      successMsg = `${refLabel} restored to the active schedule.`;
    } else if (action === 'delete') {
      const res = await deleteBookingPermanently(item.id);
      ok = res.ok;
      errorMsg = res.ok ? '' : res.message;
      successMsg = `${refLabel} permanently deleted.`;
    }

    setActionBusy(false);

    if (!ok) {
      pushToast('error', errorMsg || 'Action failed. Please try again.');
      return;
    }

    setConfirmState(null);
    pushToast('success', successMsg);
    await refreshAfterAction();
  };

  const handleTimeModalSubmit = async (newStartIso: string) => {
    if (!timeModalState) return;
    const { mode, item } = timeModalState;
    setActionBusy(true);
    setTimeModalError(null);

    if (mode === 'reschedule') {
      const res = await rescheduleBooking(item.id, newStartIso);
      setActionBusy(false);
      if (!res.ok) {
        setTimeModalError(res.message);
        pushToast('error', res.message);
        return;
      }
      setTimeModalState(null);
      pushToast('success', `${item.booking_code || item.booking_ref} rescheduled.`);
      await refreshAfterAction();
    } else {
      const res = await rebookBooking(item.id, newStartIso, generateIdempotencyKey());
      setActionBusy(false);
      if (!res.ok) {
        setTimeModalError(res.message);
        pushToast('error', res.message);
        return;
      }
      setTimeModalState(null);
      pushToast('success', `Rebooked as ${res.booking_code || res.booking_ref}.`);
      await refreshAfterAction();
    }
  };

  const handleSignOut = async () => {
    await signOutOwner();
    navigate('/owner/login', { replace: true });
  };

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  if (!authChecked || loadingSalon) {
    return (
      <div className="min-h-dvh bg-dot-grid px-4 py-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="h-12 w-48 animate-pulse rounded-xl bg-[#B8DDE1]" />
          <SkeletonRow count={4} />
        </div>
      </div>
    );
  }

  if (salonError || !bundle) {
    return (
      <div className="min-h-dvh bg-dot-grid px-4 py-16 flex flex-col items-center justify-center gap-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Owner access unavailable"
            message={salonError ?? 'No salon found for this account.'}
            onRetry={() => void loadOwnerBundle()}
          />
        </div>
        <Button variant="ghost" onClick={() => void handleSignOut()}>
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>
    );
  }

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: 'schedule', label: 'Schedule', icon: <Calendar className="h-4 w-4" /> },
    { id: 'services', label: 'Services', icon: <Scissors className="h-4 w-4" /> },
    { id: 'share', label: 'Share & QR', icon: <QrCode className="h-4 w-4" /> },
    { id: 'settings', label: 'Hours & Salon', icon: <Settings className="h-4 w-4" /> },
  ];

  const filterTabs: Array<{ id: BookingFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Bookings', count: filterCounts.all },
    { id: 'confirmed', label: 'Confirmed', count: filterCounts.confirmed },
    { id: 'completed', label: 'Completed', count: filterCounts.completed },
    { id: 'cancelled', label: 'Cancelled', count: filterCounts.cancelled },
    { id: 'archived', label: 'Archived', count: filterCounts.archived },
  ];

  return (
    <div className="min-h-dvh bg-dot-grid text-[#192D32] flex flex-col lg:flex-row">
      {/* Desktop Midnight Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-dot-grid-navy border-r border-[#162036] lg:sticky lg:top-0 lg:h-dvh">
        <div className="px-5 py-6 border-b border-[#30446B]">
          <Link to="/owner" className="block rounded-xl">
            <BrandMark tone="dark" subtitle={bundle.salon.name} />
          </Link>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Dashboard sections">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'w-full flex items-center gap-3 min-h-[44px] rounded-xl px-3.5 text-sm font-semibold transition-all duration-150 cursor-pointer',
                  active
                    ? 'bg-[#F5FA16] text-[#192D32]'
                    : 'text-[#D5EDF0] hover:bg-[#2A3B5E] hover:text-white',
                )}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#30446B] space-y-3">
          {(bundle.salon.salon_code || bundle.barber?.barber_code || bundle.owner_code) && (
            <div className="rounded-xl border border-[#30446B] bg-[#162036] p-3 space-y-1 text-[11px] font-mono text-[#B8DDE1]">
              {bundle.salon.salon_code && (
                <div className="flex justify-between">
                  <span className="text-[#8DA8C9]">SALON</span>
                  <span className="text-[#F5FA16] font-semibold">{bundle.salon.salon_code}</span>
                </div>
              )}
              {bundle.barber?.barber_code && (
                <div className="flex justify-between">
                  <span className="text-[#8DA8C9]">BARBER</span>
                  <span className="text-white">{bundle.barber.barber_code}</span>
                </div>
              )}
              {bundle.owner_code && (
                <div className="flex justify-between">
                  <span className="text-[#8DA8C9]">OWNER</span>
                  <span className="text-white">{bundle.owner_code}</span>
                </div>
              )}
            </div>
          )}

          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#3B517B] bg-[#2A3B5E] px-3 text-xs font-semibold text-white hover:border-[#F5FA16] hover:text-[#F5FA16] transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Booking Page
          </Link>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            title={userEmail ? `Sign out (${userEmail})` : 'Sign out'}
            className="w-full inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-medium text-[#B8DDE1] hover:bg-[#162036] hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Midnight Navy Topbar */}
      <header className="sticky top-0 z-30 bg-[#202D48] text-white border-b border-[#162036] lg:hidden">
        <div className="flex h-15 items-center justify-between gap-3 px-4">
          <Link to="/owner" className="rounded-xl shrink-0">
            <BrandMark tone="dark" subtitle={bundle.salon.name} compact />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#3B517B] bg-[#2A3B5E] px-3 text-xs font-semibold text-white"
            >
              View Booking Page
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3B517B] bg-[#162036] text-[#D5EDF0]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        <nav
          aria-label="Dashboard sections mobile"
          className="flex gap-1.5 overflow-x-auto border-t border-[#30446B] px-3 py-2"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold transition-colors cursor-pointer',
                activeTab === t.id
                  ? 'bg-[#F5FA16] text-[#192D32]'
                  : 'text-[#D5EDF0] hover:bg-[#2A3B5E]',
              )}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'schedule' && (
            <div className="space-y-5 animate-trimly-enter">
              {/* Heading + Primary Actions */}
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-[#A7CBD0] pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#466168]">
                    Operations Console · Asia/Kolkata
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#192D32] sm:text-3xl">
                    {formatDateLabel(selectedDate, todayIst)} — {formatDateLong(selectedDate)}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button variant="secondary" onClick={() => setAddBlockOpen(true)}>
                    <Ban className="h-4 w-4" />
                    Block time
                  </Button>
                  <Button
                    onClick={() => setAddBookingOpen(true)}
                    disabled={bundle.services.length === 0}
                  >
                    <Plus className="h-4 w-4" />
                    Add booking
                  </Button>
                </div>
              </div>

              {/* Calendar Switcher + Search */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center rounded-xl border border-[#202D48] bg-white p-1">
                    <button
                      type="button"
                      aria-label="Previous day"
                      onClick={() => setSelectedDate((d) => addDays(d, -1))}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#192D32] hover:bg-[#D5EDF0] cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <input
                      type="date"
                      aria-label="Selected schedule date"
                      value={selectedDate}
                      onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                      className="h-9 bg-transparent px-2.5 font-display text-sm font-bold text-[#192D32] focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label="Next day"
                      onClick={() => setSelectedDate((d) => addDays(d, 1))}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#192D32] hover:bg-[#D5EDF0] cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  {selectedDate !== todayIst && (
                    <Button variant="navy" size="sm" onClick={() => setSelectedDate(todayIst)}>
                      Today
                    </Button>
                  )}

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void loadDashboard()}
                    aria-label="Refresh schedule"
                  >
                    <RefreshCw className={cn('h-4 w-4', loadingSchedule && 'animate-spin')} />
                  </Button>
                </div>

                <div className="relative flex-1 lg:max-w-md">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#466168]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search bookings by Booking ID, reference, customer name, or mobile number"
                    placeholder="Search TRM-BKG-0001, ref, name, or mobile..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#A7CBD0] bg-white pl-10 pr-10 text-sm text-[#192D32] placeholder:text-[#647F86] transition-colors focus:border-[#202D48] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#466168] hover:bg-[#D5EDF0] hover:text-[#192D32] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* KPI Stats Grid */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card tone="navy" className="p-4 border-[#202D48]">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B8DDE1]">
                    Expected Revenue
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold text-[#F5FA16] tabular-nums sm:text-3xl">
                    {formatInr(analytics.projectedInr)}
                  </div>
                  <div className="mt-1 text-[11px] text-[#D5EDF0] tabular-nums">
                    {formatInr(analytics.completedInr)} collected
                    {analytics.archivedCompletedInr > 0
                      ? ` (incl. ${formatInr(analytics.archivedCompletedInr)} archived)`
                      : ''}
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#466168]">
                    Total Bookings
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold text-[#192D32] tabular-nums sm:text-3xl">
                    {analytics.totalBookings}
                  </div>
                  <div className="mt-1 text-[11px] text-[#466168] tabular-nums">
                    {analytics.confirmed} confirmed · {analytics.cancelled} cancelled
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#466168]">
                    Completion Rate
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold text-[#192D32] tabular-nums sm:text-3xl">
                    {analytics.completionPct}%
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D5EDF0]">
                    <div
                      className="h-full rounded-full bg-[#0F7648] transition-all duration-300"
                      style={{ width: `${analytics.completionPct}%` }}
                    />
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#466168]">
                    Blocked Windows
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold text-[#192D32] tabular-nums sm:text-3xl">
                    {analytics.blocks}
                  </div>
                  <div className="mt-1 text-[11px] text-[#466168]">
                    Barber: {bundle.barber?.name ?? '—'}
                  </div>
                </Card>
              </div>

              {/* Channel Mix */}
              {!isSearchMode && analytics.onlineCount + analytics.walkInCount + analytics.phoneCount > 0 && (
                <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#466168]">
                      Channel Mix
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-[12px] font-semibold text-[#192D32] tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#202D48]" />
                        Online {analytics.onlineCount}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#F5FA16] border border-[#202D48]" />
                        Walk-in {analytics.walkInCount}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#7EAAB0]" />
                        Phone {analytics.phoneCount}
                      </span>
                    </div>
                  </div>
                  <div className="flex h-2.5 w-full sm:max-w-xs overflow-hidden rounded-full border border-[#A7CBD0] bg-[#D5EDF0]">
                    {analytics.onlinePct > 0 && (
                      <div className="bg-[#202D48]" style={{ width: `${analytics.onlinePct}%` }} />
                    )}
                    {analytics.walkInPct > 0 && (
                      <div className="bg-[#F5FA16]" style={{ width: `${analytics.walkInPct}%` }} />
                    )}
                    {analytics.phonePct > 0 && (
                      <div className="bg-[#7EAAB0]" style={{ width: `${analytics.phonePct}%` }} />
                    )}
                  </div>
                </Card>
              )}

              {/* Status Filter Tabs with Dynamic Counts */}
              <div
                role="tablist"
                aria-label="Filter bookings by status"
                className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1"
              >
                {filterTabs.map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.id)}
                      className={cn(
                        'inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-all duration-150 cursor-pointer',
                        active
                          ? 'border-[#202D48] bg-[#202D48] text-white'
                          : 'border-[#A7CBD0] bg-white text-[#192D32] hover:border-[#202D48] hover:bg-[#B8DDE1]/40',
                      )}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={cn(
                          'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
                          active
                            ? 'bg-[#F5FA16] text-[#192D32]'
                            : 'bg-[#D5EDF0] text-[#192D32]',
                        )}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isSearchMode && (
                <div className="flex items-center justify-between text-[13px] font-medium text-[#192D32]">
                  <span>
                    {searching
                      ? `Searching across all dates for "${searchQuery.trim()}"...`
                      : `${displayedReservations.length} matching ${displayedReservations.length === 1 ? 'record' : 'records'} for "${searchQuery.trim()}"`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-semibold text-[#202D48] underline underline-offset-2 cursor-pointer"
                  >
                    Back to schedule
                  </button>
                </div>
              )}

              {/* Appointments List (Table on Desktop, Cards on Mobile) */}
              {(isSearchMode ? searching : loadingSchedule) ? (
                <SkeletonRow count={4} />
              ) : (isSearchMode ? searchError : scheduleError) ? (
                <ErrorState
                  title={isSearchMode ? 'Search unavailable' : 'Could not load schedule'}
                  message={(isSearchMode ? searchError : scheduleError) ?? 'Unable to load bookings.'}
                  onRetry={() => void refreshAfterAction()}
                />
              ) : displayedReservations.length === 0 ? (
                <EmptyState
                  title={
                    statusFilter === 'archived'
                      ? 'No archived bookings'
                      : isSearchMode
                        ? `No bookings match "${searchQuery.trim()}"`
                        : statusFilter === 'all'
                          ? `No appointments for ${formatDateLabel(selectedDate, todayIst)}`
                          : `No ${statusFilter} bookings`
                  }
                  description={
                    statusFilter === 'archived'
                      ? 'Completed or cancelled bookings you archive will appear here safely.'
                      : isSearchMode
                        ? 'Try a Booking ID (TRM-BKG-0001), booking reference, customer name, or mobile number.'
                        : 'Switch filter tabs or pick another date to inspect more bookings.'
                  }
                  actionLabel={
                    statusFilter !== 'all'
                      ? 'Show all bookings'
                      : isSearchMode
                        ? 'Clear search'
                        : 'Add walk-in or phone booking'
                  }
                  onAction={() => {
                    if (statusFilter !== 'all') setStatusFilter('all');
                    else if (isSearchMode) setSearchQuery('');
                    else if (bundle.services.length > 0) setAddBookingOpen(true);
                  }}
                />
              ) : (
                <>
                  {/* Desktop Appointment Management Table (overflow-visible so dropdown never clips) */}
                  <div className="hidden xl:block rounded-xl border border-[#202D48] bg-white overflow-visible">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#A7CBD0] bg-[#D5EDF0]/70 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#192D32]">
                          <th className="py-3.5 px-4 rounded-tl-xl">Time (IST)</th>
                          <th className="py-3.5 px-4">IDs</th>
                          <th className="py-3.5 px-4">Customer / Block</th>
                          <th className="py-3.5 px-4">Service &amp; Amount</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right rounded-tr-xl">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D5EDF0] text-sm">
                        {displayedReservations.map((item) => {
                          const statusBadge = getStatusBadge(item);
                          const isMuted =
                            (item.status === 'cancelled' || item.status === 'removed') &&
                            !item.archived_at;
                          const barberLabel = item.barber_name || bundle.barber?.name;

                          return (
                            <tr
                              key={item.id}
                              className={cn(
                                'transition-colors hover:bg-[#D5EDF0]/30',
                                item.entry_type === 'block' && item.status === 'active' && 'bg-[#F5FA16]/20',
                                isMuted && 'opacity-65',
                              )}
                            >
                              <td className="py-4 px-4 align-top whitespace-nowrap">
                                {isSearchMode && (
                                  <div className="text-[11px] font-semibold uppercase text-[#466168]">
                                    {formatIsoDateLong(item.start_at)}
                                  </div>
                                )}
                                <div className="font-display text-[14px] font-bold text-[#192D32] tabular-nums">
                                  {formatTimeRangeIst(item.start_at, item.end_at)}
                                </div>
                                {barberLabel && (
                                  <div className="mt-0.5 text-[11px] text-[#466168] inline-flex items-center gap-1">
                                    <User className="h-3 w-3" />
                                    {barberLabel}
                                  </div>
                                )}
                              </td>

                              <td className="py-4 px-4 align-top whitespace-nowrap">
                                {item.entry_type === 'booking' ? (
                                  <div className="space-y-1 font-mono text-[11px]">
                                    {item.booking_code && (
                                      <div className="inline-block rounded-md border border-[#202D48] bg-[#202D48] px-2 py-0.5 font-semibold text-[#F5FA16]">
                                        {item.booking_code}
                                      </div>
                                    )}
                                    {item.booking_ref && (
                                      <div className="text-[#466168]">Ref: {item.booking_ref}</div>
                                    )}
                                    {item.customer_code && (
                                      <div className="text-[#647F86]">{item.customer_code}</div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-mono text-[#647F86]">BLOCK</span>
                                )}
                              </td>

                              <td className="py-4 px-4 align-top">
                                {item.entry_type === 'booking' ? (
                                  <div className="space-y-0.5">
                                    <div className="font-semibold text-[#192D32]">
                                      {item.customer_name}
                                    </div>
                                    {item.customer_phone && (
                                      <a
                                        href={`tel:${item.customer_phone}`}
                                        className="inline-flex items-center gap-1 text-[12px] text-[#466168] hover:text-[#202D48] tabular-nums"
                                      >
                                        <Phone className="h-3 w-3" />
                                        {formatPhoneDisplay(item.customer_phone)}
                                      </a>
                                    )}
                                    {item.notes && (
                                      <div className="text-[11px] text-[#466168] italic">
                                        &ldquo;{item.notes}&rdquo;
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div>
                                    <div className="font-semibold text-[#192D32]">Time blocked</div>
                                    <div className="text-[12px] text-[#466168]">
                                      {item.block_reason || 'Unavailable for customers'}
                                    </div>
                                  </div>
                                )}
                              </td>

                              <td className="py-4 px-4 align-top whitespace-nowrap">
                                {item.entry_type === 'booking' ? (
                                  <div className="space-y-0.5">
                                    <div className="font-medium text-[#192D32]">
                                      {item.service_name}
                                    </div>
                                    <div className="text-[12px] text-[#466168] tabular-nums">
                                      <span className="font-display font-bold text-[#202D48]">
                                        {item.price_inr !== null ? formatInr(item.price_inr) : '—'}
                                      </span>
                                      {' · '}
                                      {item.duration_minutes ? formatDuration(item.duration_minutes) : '—'}
                                    </div>
                                    {item.service_code && (
                                      <div className="font-mono text-[10px] text-[#647F86]">
                                        {item.service_code}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[12px] text-[#647F86]">—</span>
                                )}
                              </td>

                              <td className="py-4 px-4 align-top whitespace-nowrap">
                                <div className="flex flex-col items-start gap-1">
                                  <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                                  {item.entry_type === 'booking' && (
                                    <Badge tone="neutral">{SOURCE_LABELS[item.source]}</Badge>
                                  )}
                                </div>
                              </td>

                              <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-2">
                                  {item.entry_type === 'booking' &&
                                    !item.archived_at &&
                                    item.status === 'confirmed' && (
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => handleActionSelect('complete', item)}
                                      >
                                        Complete
                                      </Button>
                                    )}
                                  {item.entry_type === 'booking' && item.archived_at && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => handleActionSelect('restore', item)}
                                    >
                                      Restore
                                    </Button>
                                  )}
                                  {item.entry_type === 'block' && item.status === 'active' && (
                                    <Button
                                      variant="danger"
                                      size="sm"
                                      onClick={() => handleActionSelect('remove_block', item)}
                                    >
                                      Remove block
                                    </Button>
                                  )}
                                  {item.entry_type === 'booking' && (
                                    <BookingActionMenu
                                      item={item}
                                      onAction={handleActionSelect}
                                      align="right"
                                    />
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile / Tablet Card Layout with Three-Dot Action Menu */}
                  <div className="space-y-3 xl:hidden">
                    {displayedReservations.map((item) => {
                      const statusBadge = getStatusBadge(item);
                      const isMuted =
                        (item.status === 'cancelled' || item.status === 'removed') &&
                        !item.archived_at;
                      const salonLabel = item.salon_name || bundle.salon.name;
                      const barberLabel = item.barber_name || bundle.barber?.name;

                      return (
                        <Card
                          key={item.id}
                          tone={item.entry_type === 'block' && item.status === 'active' ? 'volt' : 'white'}
                          className={cn('space-y-3', isMuted && 'opacity-65')}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1.5 min-w-0">
                              {isSearchMode && (
                                <div className="text-[11px] font-semibold uppercase text-[#466168]">
                                  {formatIsoDateLong(item.start_at)}
                                </div>
                              )}
                              <div className="flex items-center gap-1.5 font-display text-[15px] font-bold text-[#192D32] tabular-nums">
                                <Clock className="h-4 w-4 text-[#202D48]" />
                                {formatTimeRangeIst(item.start_at, item.end_at)}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                                {item.entry_type === 'booking' && (
                                  <Badge tone="neutral">{SOURCE_LABELS[item.source]}</Badge>
                                )}
                              </div>
                            </div>

                            <BookingActionMenu
                              item={item}
                              onAction={handleActionSelect}
                              align="right"
                            />
                          </div>

                          {item.entry_type === 'booking' ? (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-[16px] font-bold text-[#192D32]">
                                  {item.customer_name}
                                </span>
                                {item.booking_code && (
                                  <span className="rounded-md bg-[#202D48] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#F5FA16]">
                                    {item.booking_code}
                                  </span>
                                )}
                                {item.booking_ref && (
                                  <span className="rounded-md border border-[#A7CBD0] bg-[#D5EDF0] px-2 py-0.5 font-mono text-[11px] text-[#192D32]">
                                    Ref: {item.booking_ref}
                                  </span>
                                )}
                              </div>
                              <div className="text-[13px] text-[#192D32]">
                                {item.service_name}
                                {' · '}
                                <span className="font-display font-bold text-[#202D48] tabular-nums">
                                  {item.price_inr !== null ? formatInr(item.price_inr) : '—'}
                                </span>
                                {' · '}
                                <span className="text-[#466168] tabular-nums">
                                  {item.duration_minutes ? formatDuration(item.duration_minutes) : '—'}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#466168]">
                                {barberLabel && <span>{barberLabel}</span>}
                                <span>· {salonLabel}</span>
                                {item.customer_code && (
                                  <span className="font-mono">· {item.customer_code}</span>
                                )}
                              </div>
                              {item.customer_phone && (
                                <a
                                  href={`tel:${item.customer_phone}`}
                                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#202D48] tabular-nums"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                  {formatPhoneDisplay(item.customer_phone)}
                                </a>
                              )}
                              {item.notes && (
                                <p className="text-[12px] text-[#466168] italic">
                                  Note: &ldquo;{item.notes}&rdquo;
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="font-display text-[15px] font-bold text-[#192D32]">
                                Time blocked
                              </div>
                              <div className="text-[13px] text-[#466168]">
                                {item.block_reason || 'Unavailable for customer bookings'}
                              </div>
                            </div>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'services' && (
            <ServicesTab
              salonId={bundle.salon.id}
              services={bundle.services}
              onChanged={loadOwnerBundle}
            />
          )}

          {activeTab === 'share' && <ShareTab salon={bundle.salon} />}

          {activeTab === 'settings' && (
            <SettingsTab
              salon={bundle.salon}
              barber={bundle.barber}
              ownerCode={bundle.owner_code}
              openingHours={bundle.opening_hours}
              onChanged={loadOwnerBundle}
            />
          )}
        </div>
      </main>

      <AddBookingModal
        open={addBookingOpen}
        onClose={() => setAddBookingOpen(false)}
        salonId={bundle.salon.id}
        services={bundle.services}
        defaultDate={selectedDate}
        onCreated={() => {
          pushToast('success', 'Booking added to schedule.');
          void refreshAfterAction();
        }}
      />

      <AddBlockModal
        open={addBlockOpen}
        onClose={() => setAddBlockOpen(false)}
        salonId={bundle.salon.id}
        defaultDate={selectedDate}
        onCreated={() => {
          pushToast('success', 'Time window blocked.');
          void refreshAfterAction();
        }}
      />

      <BookingDetailsModal
        open={Boolean(detailsItem)}
        item={detailsItem}
        salonName={bundle.salon.name}
        barberName={bundle.barber?.name}
        onClose={() => setDetailsItem(null)}
      />

      <BookingConfirmModal
        open={Boolean(confirmState)}
        action={confirmState?.action ?? null}
        item={confirmState?.item ?? null}
        busy={actionBusy}
        onClose={() => !actionBusy && setConfirmState(null)}
        onConfirm={handleExecuteConfirm}
      />

      <RescheduleRebookModal
        open={Boolean(timeModalState)}
        mode={timeModalState?.mode ?? 'reschedule'}
        item={timeModalState?.item ?? null}
        busy={actionBusy}
        error={timeModalError}
        onClose={() => {
          if (!actionBusy) {
            setTimeModalState(null);
            setTimeModalError(null);
          }
        }}
        onSubmit={handleTimeModalSubmit}
      />

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
