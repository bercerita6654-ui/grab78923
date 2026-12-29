import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Store, ArrowRight } from 'lucide-react';
import {
  OUTLET_ACCOUNT_LIST,
  verifyOutletCredentialsSync,
  type OutletAccount,
} from '../lib/outletAuth';

interface OutletLoginScreenProps {
  onLoginSuccess: (account: OutletAccount) => void | Promise<void>;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15_000;

export function OutletLoginScreen({ onLoginSuccess }: OutletLoginScreenProps) {
  const [username, setUsername] = useState('pusat');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (lockoutUntil <= Date.now()) {
      setCooldownSec(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setCooldownSec(remaining);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  const handleSelectQuickUser = (name: string) => {
    setUsername(name);
    setError(null);
    passwordInputRef.current?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSec > 0) return;

    if (!username.trim()) {
      setError('Masukkan nama user terlebih dahulu.');
      return;
    }
    if (!password) {
      setError('Masukkan password terlebih dahulu.');
      return;
    }

    setError(null);
    // Verify synchronously so the browser preserves the click gesture when opening the Google popup
    const account = verifyOutletCredentialsSync(username, password);
    if (!account) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (nextAttempts >= MAX_ATTEMPTS) {
        setLockoutUntil(Date.now() + LOCKOUT_MS);
        setFailedAttempts(0);
        setError('Terlalu banyak percobaan gagal. Silakan tunggu 15 detik sebelum mencoba lagi.');
      } else {
        setError('Nama user atau password tidak sesuai.');
      }
      setPassword('');
      return;
    }

    setFailedAttempts(0);
    setLockoutUntil(0);
    setPassword('');
    setIsSubmitting(true);
    Promise.resolve(onLoginSuccess(account))
      .catch(() => {
        setError('Terjadi kendala saat menghubungkan akun. Silakan coba lagi.');
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean single-row header */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Harga Jual di GrabMerchant
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap">
            Pusat · TRK · SDK
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Context */}
          <div className="lg:col-span-6 space-y-5">
            <div className="text-xs font-medium text-teal-700 tracking-wide">
              Dashboard Harga Jual Multi-Outlet
            </div>
            <h1
              className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              Masuk sesuai akun outlet Anda.
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">
              Akses tabel harga jual, aturan margin, dan sinkronisasi Google Sheets secara terpisah untuk masing-masing cabang.
            </p>

            <div className="pt-4 border-t border-slate-200 space-y-2.5 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-800">pusat</span>
                <span>Akses khusus data & harga outlet Pusat</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-800">TRK</span>
                <span>Akses khusus data & harga outlet TRK</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-800">SDK</span>
                <span>Akses khusus data & harga outlet SDK</span>
              </div>
            </div>
          </div>

          {/* Right: Login card */}
          <div className="lg:col-span-6">
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-5"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-teal-700" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Login Dashboard
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pilih outlet atau ketik nama user Anda.
                  </p>
                </div>
              </div>

              {/* Quick outlet selector buttons (fills username only) */}
              <div className="grid grid-cols-3 gap-2">
                {OUTLET_ACCOUNT_LIST.map((acc) => {
                  const selected =
                    username.trim().toLowerCase() === acc.username.toLowerCase();
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectQuickUser(acc.username)}
                      className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      {acc.username}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="outlet-username"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nama User
                  </label>
                  <input
                    id="outlet-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError(null);
                    }}
                    placeholder="pusat / TRK / SDK"
                    className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="outlet-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      id="outlet-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError(null);
                      }}
                      placeholder="Masukkan password"
                      className="w-full text-sm font-mono border border-slate-200 rounded-lg pl-3.5 pr-10 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || cooldownSec > 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cooldownSec > 0
                  ? `Tunggu ${cooldownSec} detik…`
                  : isSubmitting
                  ? 'Memverifikasi & Menyinkronkan…'
                  : 'Masuk & Sinkronkan'}
                {cooldownSec === 0 && !isSubmitting && (
                  <ArrowRight className="w-4 h-4" />
                )}
              </button>

              <p className="text-[11px] text-slate-500 leading-relaxed text-center">
                Setelah login berhasil, sinkronisasi Google Sheets akan berjalan otomatis tanpa perlu klik ulang.
              </p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
