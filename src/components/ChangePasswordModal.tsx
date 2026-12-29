import { useState } from 'react';
import { X, RotateCcw } from 'lucide-react';
import {
  OUTLET_ACCOUNT_LIST,
  hasCustomPassword,
  resetOutletPasswordToDefault,
  updateOutletPassword,
  verifyOutletCredentials,
  type OutletAccount,
  type OutletAccountId,
} from '../lib/outletAuth';

interface ChangePasswordModalProps {
  currentAccount: OutletAccount;
  onSuccess: (message: string) => void;
  onClose: () => void;
}

export function ChangePasswordModal({
  currentAccount,
  onSuccess,
  onClose,
}: ChangePasswordModalProps) {
  const isAdmin = currentAccount.role === 'admin';
  const [targetId, setTargetId] = useState<OutletAccountId>(currentAccount.id);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const requireCurrent = !isAdmin || targetId === currentAccount.id;
  const customActive = hasCustomPassword(targetId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 4) {
      setError('Password baru minimal 4 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setIsSaving(true);
    try {
      if (requireCurrent) {
        const verified = await verifyOutletCredentials(currentAccount.username, currentPassword);
        if (!verified) {
          setError('Password saat ini tidak sesuai.');
          return;
        }
      }

      await updateOutletPassword(targetId, newPassword);
      onSuccess(`Password user ${targetId} berhasil diperbarui.`);
      onClose();
    } catch {
      setError('Gagal memperbarui password. Silakan coba lagi.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = () => {
    resetOutletPasswordToDefault(targetId);
    onSuccess(`Password user ${targetId} dikembalikan ke default.`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-pw-title"
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="change-pw-title" className="text-base font-semibold text-slate-900">
              Ganti Password User
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? 'Sebagai pusat, Anda dapat mengelola password akun outlet.'
                : `Perbarui password untuk akun ${currentAccount.username}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {isAdmin && (
            <div className="space-y-1.5">
              <label htmlFor="target-outlet-account" className="block text-xs font-medium text-slate-700">
                Akun Outlet Target
              </label>
              <select
                id="target-outlet-account"
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value as OutletAccountId);
                  setError(null);
                  setCurrentPassword('');
                }}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {OUTLET_ACCOUNT_LIST.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.username} — {acc.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {requireCurrent && (
            <div className="space-y-1.5">
              <label htmlFor="current-pw" className="block text-xs font-medium text-slate-700">
                Password Saat Ini
              </label>
              <input
                id="current-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full text-xs font-mono border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="new-pw" className="block text-xs font-medium text-slate-700">
              Password Baru
            </label>
            <input
              id="new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 4 karakter"
              required
              className="w-full text-xs font-mono border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-pw" className="block text-xs font-medium text-slate-700">
              Konfirmasi Password Baru
            </label>
            <input
              id="confirm-pw"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password baru"
              required
              className="w-full text-xs font-mono border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          {error && (
            <div role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {isAdmin && customActive && (
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Kembalikan {targetId} ke password default
            </button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50/60 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-50"
          >
            {isSaving ? 'Menyimpan…' : 'Simpan Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
