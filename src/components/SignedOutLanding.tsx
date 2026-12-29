import { FileSpreadsheet, RefreshCw, ShieldCheck, SlidersHorizontal, ArrowLeftRight } from 'lucide-react';
import { DEFAULT_SPREADSHEET_ID } from '../types/pricing';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onSwitchGoogleAccount?: () => void;
  rememberedGoogleEmail?: string | null;
  isSigningIn: boolean;
  notice: string | null;
  outletAccountLabel?: string;
  onSwitchOutletUser?: () => void;
}

export function SignedOutLanding({
  onSignIn,
  onSwitchGoogleAccount,
  rememberedGoogleEmail,
  isSigningIn,
  notice,
  outletAccountLabel,
  onSwitchOutletUser,
}: SignedOutLandingProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Minimal clean top bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            HargaOutlet
          </div>
          <div className="flex items-center gap-4">
            {outletAccountLabel && (
              <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
                User: <strong className="font-medium text-slate-800">{outletAccountLabel}</strong>
              </span>
            )}
            {onSwitchOutletUser && (
              <button
                type="button"
                onClick={onSwitchOutletUser}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg px-3 py-1.5 bg-white hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Ganti User
              </button>
            )}
            <a
              href={`https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit?gid=0#gid=0`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Buka Spreadsheet
            </a>
          </div>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 flex items-center justify-center px-6 py-12 lg:py-20">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left column: Value proposition */}
          <div className="lg:col-span-7 space-y-6">
            <div className="text-xs font-medium text-teal-700 tracking-wide">
              Google Sheets · Pusat · TRK · SDK
            </div>

            <h1
              className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Tentukan harga jual setiap outlet dengan sinkronisasi otomatis.
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Hubungkan akun Google Anda untuk membaca data produk dan modal langsung dari spreadsheet Anda, menghitung rekomendasi harga jual dengan margin terukur, dan memperbarui hasilnya kembali ke sheet <strong className="font-semibold text-slate-900">Pusat</strong>, <strong className="font-semibold text-slate-900">TRK</strong>, dan <strong className="font-semibold text-slate-900">SDK</strong>.
            </p>

            {/* Clean capability list separated by hairlines (no cards within cards) */}
            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="space-y-1.5">
                <RefreshCw className="w-4 h-4 text-teal-700" strokeWidth={1.75} />
                <h2 className="text-sm font-semibold text-slate-900">Sinkronisasi Otomatis</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pembaruan berkala langsung dari Google Sheets API setiap interval yang dipilih.
                </p>
              </div>
              <div className="space-y-1.5">
                <SlidersHorizontal className="w-4 h-4 text-teal-700" strokeWidth={1.75} />
                <h2 className="text-sm font-semibold text-slate-900">Aturan per Outlet</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Atur target markup, gross margin, biaya ongkir, komisi channel, pajak, dan pembulatan.
                </p>
              </div>
              <div className="space-y-1.5">
                <ArrowLeftRight className="w-4 h-4 text-teal-700" strokeWidth={1.75} />
                <h2 className="text-sm font-semibold text-slate-900">Perbandingan Lintas Outlet</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bandingkan selisih harga dan konsistensi margin di antara Pusat, TRK, dan SDK.
                </p>
              </div>
            </div>
          </div>

          {/* Right column: Single flat connect panel */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5 text-teal-700" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">
                    Hubungkan Google Sheets
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Akses hanya digunakan untuk membaca dan memperbarui data spreadsheet harga outlet pilihan Anda.
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                {outletAccountLabel && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Akun Dashboard</span>
                    <span className="font-medium text-teal-800">{outletAccountLabel}</span>
                  </div>
                )}
                {rememberedGoogleEmail && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">Akun Google</span>
                    <span className="font-medium text-slate-800 truncate max-w-[200px]">
                      {rememberedGoogleEmail}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">ID Spreadsheet Target</span>
                  <span className="font-mono text-slate-700 truncate max-w-[180px]" title={DEFAULT_SPREADSHEET_ID}>
                    {DEFAULT_SPREADSHEET_ID.slice(0, 10)}…{DEFAULT_SPREADSHEET_ID.slice(-6)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Sheet Outlet</span>
                  <span className="font-medium text-slate-900">Pusat · TRK · SDK</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Layanan Terhubung</span>
                  <span className="font-medium text-slate-900">Google Sheets &amp; Drive</span>
                </div>
              </div>

              {notice && (
                <div
                  role="alert"
                  className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-3 leading-relaxed"
                >
                  {notice}
                </div>
              )}

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button w-full"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn
                      ? 'Menghubungkan…'
                      : rememberedGoogleEmail
                      ? 'Lanjutkan dengan Google'
                      : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              {onSwitchGoogleAccount && !isSigningIn && (
                <button
                  type="button"
                  onClick={onSwitchGoogleAccount}
                  className="w-full text-center text-xs font-medium text-slate-500 hover:text-teal-700 transition-colors"
                >
                  Gunakan akun Google lain
                </button>
              )}

              <div className="flex items-start gap-2 text-[11px] text-slate-500 leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  Token akses hanya disimpan di memori sesi ini dan perubahan ke Google Sheets selalu meminta konfirmasi Anda terlebih dahulu.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
