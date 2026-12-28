import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/format';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'navy';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-[#F5FA16] text-[#192D32] border border-[#202D48] hover:bg-[#E9EE0D] active:translate-y-[1px] disabled:bg-[#B8DDE1] disabled:border-[#9ABEC3] disabled:text-[#5B777D]',
  secondary:
    'bg-white text-[#192D32] border border-[#A7CBD0] hover:bg-[#B8DDE1]/50 hover:border-[#202D48] active:bg-[#B8DDE1] disabled:opacity-50',
  navy:
    'bg-[#202D48] text-white border border-[#202D48] hover:bg-[#2A3B5E] active:translate-y-[1px] disabled:opacity-50',
  ghost:
    'bg-transparent text-[#466168] border border-transparent hover:text-[#192D32] hover:bg-[#B8DDE1]/60 disabled:opacity-40',
  danger:
    'bg-white text-[#B42318] border border-[#B42318]/35 hover:bg-[#B42318]/8 hover:border-[#B42318] disabled:opacity-40',
};

const sizeClasses: Record<Size, string> = {
  sm: 'min-h-[38px] px-3.5 text-[13px] rounded-xl',
  md: 'min-h-[44px] px-4 text-sm rounded-xl',
  lg: 'min-h-[50px] px-6 text-[15px] rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold tracking-[0.01em] transition-all duration-150 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
