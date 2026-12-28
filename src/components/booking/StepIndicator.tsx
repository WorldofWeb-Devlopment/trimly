import { Check } from 'lucide-react';
import { cn } from '../../lib/format';

export type BookingStep = 'service' | 'slot' | 'details' | 'review';

const STEPS: Array<{ id: BookingStep; code: string; label: string }> = [
  { id: 'service', code: '01', label: 'Service' },
  { id: 'slot', code: '02', label: 'Time' },
  { id: 'details', code: '03', label: 'Details' },
  { id: 'review', code: '04', label: 'Review' },
];

interface StepIndicatorProps {
  current: BookingStep;
  canJumpTo: (step: BookingStep) => boolean;
  onJump: (step: BookingStep) => void;
}

export function StepIndicator({ current, canJumpTo, onJump }: StepIndicatorProps) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);

  return (
    <nav aria-label="Booking progress" className="w-full">
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((step, idx) => {
          const isActive = step.id === current;
          const isDone = idx < currentIdx;
          const clickable = canJumpTo(step.id) && !isActive;

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onJump(step.id)}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  'group flex w-full flex-col gap-1.5 text-left transition-colors',
                  clickable ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                <span
                  className={cn(
                    'block h-[3px] w-full rounded-full transition-colors duration-200',
                    isActive && 'bg-[#202D48]',
                    isDone && 'bg-[#F5FA16] border border-[#202D48]/30',
                    !isActive && !isDone && 'bg-[#A7CBD0]',
                  )}
                />
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-[10px] font-semibold tracking-[0.08em] uppercase',
                    isActive && 'text-[#202D48]',
                    isDone && 'text-[#192D32] group-hover:text-[#202D48]',
                    !isActive && !isDone && 'text-[#5C7980]',
                  )}
                >
                  {isDone ? (
                    <Check className="h-3 w-3 shrink-0 text-[#0F7648]" aria-hidden="true" />
                  ) : (
                    <span className="font-mono text-[10px] opacity-75">{step.code}</span>
                  )}
                  <span>{step.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
