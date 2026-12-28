import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { BrandMark } from '../components/ui/BrandMark';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { TextField } from '../components/ui/Field';
import { SetupNotice } from '../components/ui/SetupNotice';
import { isSupabaseConfigured } from '../lib/config';
import { signInOwner } from '../lib/api';

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setLoading(true);
    const res = await signInOwner(email, password);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    navigate('/owner', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-dot-grid text-[#192D32] flex flex-col">
      <header className="border-b border-[#A7CBD0] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="rounded-xl">
            <BrandMark subtitle="Owner Portal" compact />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/70 px-3 py-1.5 text-xs font-semibold text-[#192D32] hover:border-[#202D48] hover:bg-[#B8DDE1] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Booking page
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card padded={false} className="w-full max-w-md overflow-hidden border-[#202D48] animate-trimly-enter">
          <div className="bg-[#202D48] bg-dot-grid-navy px-6 py-7 text-center space-y-2.5">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5FA16] text-[#192D32]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              Salon Owner Sign In
            </h1>
            <p className="text-sm text-[#D5EDF0]">
              Manage today&rsquo;s schedule, walk-ins, blocked time, and QR code.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-7" noValidate>
            <TextField
              id="owner-email"
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="owner@trimlystudio.in"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <TextField
              id="owner-password"
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#B42318]/40 bg-[#B42318]/8 px-3.5 py-2.5 text-[13px] font-medium text-[#B42318]"
              >
                {error}
              </div>
            )}

            <Button type="submit" size="lg" fullWidth loading={loading}>
              {loading ? 'Signing in...' : 'Sign in to dashboard'}
            </Button>

            <p className="pt-1 text-center text-[12px] text-[#466168]">
              Restricted to authorized salon owners. See <code className="font-semibold">README.md</code> for setup.
            </p>
          </form>
        </Card>
      </main>
    </div>
  );
}
