import { cn } from '../../lib/format';

interface BrandMarkProps {
  subtitle?: string;
  compact?: boolean;
  tone?: 'light' | 'dark';
  className?: string;
}

export function BrandMark({ subtitle, compact = false, tone = 'light', className }: BrandMarkProps) {
  const isDark = tone === 'dark';

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex items-center justify-center rounded-xl border transition-transform duration-150',
          isDark
            ? 'border-[#334870] bg-[#162036]'
            : 'border-[#202D48] bg-[#202D48]',
          compact ? 'h-8 w-8' : 'h-9 w-9',
        )}
      >
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
          <path d="M5 6H19M12 6V18" stroke="#F5FA16" strokeWidth="2.4" strokeLinecap="square" />
          <path d="M8.5 18H15.5" stroke="#D5EDF0" strokeWidth="1.6" strokeLinecap="square" />
        </svg>
      </span>
      <div className="min-w-0">
        <div
          className={cn(
            'font-display text-[16px] font-bold tracking-[0.12em] uppercase leading-none',
            isDark ? 'text-white' : 'text-[#192D32]',
          )}
        >
          Trimly
        </div>
        {subtitle && (
          <div
            className={cn(
              'mt-1 truncate text-[11px] font-medium tracking-[0.06em] uppercase leading-none',
              isDark ? 'text-[#B8DDE1]' : 'text-[#466168]',
            )}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
