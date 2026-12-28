import { Database, Terminal } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { Card } from './Card';

export function SetupNotice() {
  return (
    <div className="min-h-dvh bg-dot-grid px-4 py-12 flex items-center justify-center">
      <Card className="w-full max-w-lg space-y-5 border-[#202D48]">
        <BrandMark subtitle="Setup Required" />
        <div className="space-y-2">
          <h1 className="font-display text-xl font-bold tracking-tight text-[#192D32]">
            Connect your Supabase project
          </h1>
          <p className="text-sm text-[#466168] leading-relaxed">
            Trimly uses Supabase PostgreSQL for live availability, overlap-protected bookings, and owner
            authentication. Add your project credentials to a local{' '}
            <code className="rounded bg-[#D5EDF0] px-1.5 py-0.5 text-[#192D32]">.env</code> file
            to launch the app.
          </p>
        </div>

        <div className="rounded-xl border border-[#202D48] bg-[#202D48] p-4 space-y-2 text-[13px] text-white">
          <div className="flex items-center gap-2 font-medium text-[#F5FA16]">
            <Terminal className="h-4 w-4" />
            Required environment variables
          </div>
          <pre className="overflow-x-auto text-xs text-[#D5EDF0] leading-relaxed">
{`VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_PUBLIC_BOOKING_URL=http://localhost:5173`}
          </pre>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/70 p-3.5 text-[12px] text-[#192D32]">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#202D48]" />
          <span>
            Run <code className="font-semibold">supabase/migrations/20261228000100_init_trimly.sql</code> and{' '}
            <code className="font-semibold">supabase/seed.sql</code> in your Supabase SQL editor, then restart Vite.
            See <code className="font-semibold">README.md</code> for full instructions.
          </span>
        </div>
      </Card>
    </div>
  );
}
