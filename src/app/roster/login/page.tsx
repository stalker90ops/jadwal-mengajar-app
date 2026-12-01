"use client";

import { useState } from "react";
import { CalendarCheck2, KeyRound, ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";

const IS_DEV = process.env.NODE_ENV !== "production";

type AuthMode = "LOGIN" | "FORGOT_EMAIL" | "FORGOT_OTP";

export default function AdminLogin() {
  const [mode, setMode] = useState<AuthMode>("LOGIN");
  const [email, setEmail] = useState(IS_DEV ? "admin-jadwal@smknegeri2parepare.sch.id" : "");
  const [password, setPassword] = useState(IS_DEV ? "password123" : "");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (res.ok) {
        window.location.href = "/roster";
      } else {
        const data = await res.json();
        setError(data.error || "Login gagal");
      }
    } catch {
      setError("Terjadi kesalahan jaringan");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMsg(data.message || "Kode OTP telah dikirim ke email Anda.");
        setMode("FORGOT_OTP");
      } else {
        setError(data.error || "Gagal mengirim kode OTP.");
      }
    } catch {
      setError("Terjadi kesalahan jaringan saat mengirim OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password baru tidak cocok.");
      return;
    }

    if (newPassword.length < 6) {
      setError("Password baru minimal 6 karakter.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMsg(data.message || "Password berhasil diubah. Silakan login.");
        setPassword("");
        setOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setMode("LOGIN");
      } else {
        setError(data.error || "Gagal mereset password.");
      }
    } catch {
      setError("Terjadi kesalahan jaringan saat mereset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex flex-col items-center justify-center p-4">
      <div className="bg-white p-8 rounded-2xl shadow-2xl max-w-md w-full border border-slate-100">
        <div className="flex flex-col items-center mb-6">
          <div className="bg-blue-600 p-3.5 rounded-2xl mb-3 shadow-lg shadow-blue-600/30">
            {mode === "LOGIN" ? (
              <CalendarCheck2 className="w-9 h-9 text-white" />
            ) : mode === "FORGOT_EMAIL" ? (
              <Mail className="w-9 h-9 text-white" />
            ) : (
              <ShieldCheck className="w-9 h-9 text-white" />
            )}
          </div>
          <h2 className="text-2xl font-bold text-slate-800 text-center">
            {mode === "LOGIN"
              ? "Login Admin Kurikulum"
              : mode === "FORGOT_EMAIL"
              ? "Lupa Password Admin"
              : "Verifikasi OTP & Password Baru"}
          </h2>
          <p className="text-slate-500 text-sm mt-1 text-center">
            {mode === "LOGIN"
              ? "Kelola Data Guru, Mapel, Ruangan, Hari Aktif & Penyusunan Jadwal"
              : mode === "FORGOT_EMAIL"
              ? "Masukkan email admin yang terdaftar untuk menerima kode OTP"
              : `Masukkan kode OTP 6 digit yang dikirim ke ${email}`}
          </p>
        </div>

        {IS_DEV && mode === "LOGIN" && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 mb-5 text-xs text-blue-800 flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Akses Default Kurikulum:</p>
              <p>
                Email: <code className="font-mono bg-white px-1 py-0.5 rounded">admin-jadwal@smknegeri2parepare.sch.id</code>
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4 border border-red-200 text-center font-medium">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="bg-emerald-50 text-emerald-700 p-3 rounded-lg text-sm mb-4 border border-emerald-200 text-center font-medium">
            {successMsg}
          </div>
        )}

        {mode === "LOGIN" && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email Kurikulum / Operator
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                placeholder="admin-jadwal@smknegeri2parepare.sch.id"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setSuccessMsg("");
                    setMode("FORGOT_EMAIL");
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  Lupa Password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-lg transition-colors shadow-md disabled:opacity-70"
            >
              {loading ? "Memverifikasi..." : "Masuk ke Panel Kurikulum"}
            </button>
          </form>
        )}

        {mode === "FORGOT_EMAIL" && (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email Admin Terdaftar
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                placeholder="admin-jadwal@smknegeri2parepare.sch.id"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-lg transition-colors shadow-md disabled:opacity-70"
            >
              {loading ? "Mengirim Kode OTP..." : "Kirim Kode OTP ke Email"}
            </button>
            <button
              type="button"
              onClick={() => {
                setError("");
                setSuccessMsg("");
                setMode("LOGIN");
              }}
              className="w-full text-sm text-slate-600 hover:text-slate-900 font-medium py-1.5"
            >
              Kembali ke Login
            </button>
          </form>
        )}

        {mode === "FORGOT_OTP" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Kode OTP (6 Digit)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800 text-center font-mono text-lg tracking-[0.4em]"
                placeholder="000000"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Password Baru
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                placeholder="Minimal 6 karakter"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Konfirmasi Password Baru
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                placeholder="Ulangi password baru"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-lg transition-colors shadow-md disabled:opacity-70"
            >
              {loading ? "Menyimpan..." : "Verifikasi OTP & Simpan Password"}
            </button>
            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSendOtp()}
                className="text-blue-600 hover:underline font-semibold"
              >
                Kirim Ulang OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setSuccessMsg("");
                  setMode("LOGIN");
                }}
                className="text-slate-600 hover:text-slate-900 font-medium"
              >
                Kembali ke Login
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600 font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Jadwal Publik (Guru & Siswa)
          </Link>
        </div>
      </div>
    </div>
  );
}
