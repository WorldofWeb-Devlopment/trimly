import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/format';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  tone?: 'white' | 'tint' | 'navy' | 'volt';
}

export function Card({ padded = true, tone = 'white', className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border transition-colors duration-150',
        tone === 'white' && 'border-[#A7CBD0] bg-white',
        tone === 'tint' && 'border-[#9ABEC3] bg-[#B8DDE1]/55',
        tone === 'navy' && 'border-[#2E4063] bg-[#202D48] text-white',
        tone === 'volt' && 'border-[#202D48] bg-[#F5FA16]/25 text-[#192D32]',
        padded && 'p-5',
        className,
      )}
      {...props}
    />
  );
}
