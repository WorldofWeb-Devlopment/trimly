import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { cn } from '../../lib/format';

export interface ToastItem {
  id: string;
  tone: 'success' | 'error';
  message: string;
}

interface ToastViewportProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:top-5 sm:right-6"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm font-medium animate-trimly-enter shadow-lg',
            toast.tone === 'success'
              ? 'border-[#202D48] bg-[#202D48] text-white'
              : 'border-[#B42318] bg-white text-[#192D32]',
          )}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F5FA16]" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]" aria-hidden="true" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className={cn(
              'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors cursor-pointer',
              toast.tone === 'success'
                ? 'text-[#B8DDE1] hover:bg-[#2A3B5E] hover:text-white'
                : 'text-[#466168] hover:bg-[#D5EDF0] hover:text-[#192D32]',
            )}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
