import { cn } from '../../lib/format';

type BadgeTone = 'neutral' | 'platinum' | 'volt' | 'navy' | 'success' | 'warning' | 'danger';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[#D5EDF0] text-[#192D32] border-[#9ABEC3]',
  platinum: 'bg-[#202D48] text-white border-[#202D48]',
  navy: 'bg-[#202D48] text-white border-[#202D48]',
  volt: 'bg-[#F5FA16] text-[#192D32] border-[#202D48]',
  success: 'bg-[#0F7648]/12 text-[#0F7648] border-[#0F7648]/30',
  warning: 'bg-[#F5FA16] text-[#192D32] border-[#192D32]/50',
  danger: 'bg-[#B42318]/10 text-[#B42318] border-[#B42318]/30',
};

export function Badge({ tone = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.08em] uppercase whitespace-nowrap',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
