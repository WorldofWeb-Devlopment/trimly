import { AlertCircle, CalendarX2 } from 'lucide-react';
import { Button } from './Button';

export function SkeletonRow({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-20 w-full animate-pulse rounded-xl border border-[#A7CBD0] bg-[#B8DDE1]/60"
        />
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({ title, description, actionLabel, onAction, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#7EAAB0] bg-white px-6 py-10 text-center">
      <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#A7CBD0] bg-[#D5EDF0] text-[#192D32]">
        {icon ?? <CalendarX2 className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="font-display text-[16px] font-semibold text-[#192D32]">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-[#466168]">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-[#B42318]/40 bg-white px-6 py-8 text-center"
    >
      <div className="mb-2.5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#B42318]/10 text-[#B42318]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-[15px] font-semibold text-[#192D32]">{title}</h3>
      <p className="mt-1 max-w-md text-[13px] text-[#466168]">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      )}
    </div>
  );
}
