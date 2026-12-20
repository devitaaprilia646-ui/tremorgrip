"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Activity, Eye, EyeOff, Moon, Sun } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/AuthProvider";
import { missingFirebaseEnvVars } from "@/lib/firebase/client";

const loginSchema = z.object({ email: z.string().trim().email("Masukkan alamat email yang valid."), password: z.string().min(1, "Masukkan kata sandi.") });
const authMessages: Record<string, string> = {
  "auth/invalid-credential": "Email atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.",
  "auth/user-not-found": "Akun tidak ditemukan. Periksa email atau hubungi administrator.",
  "auth/wrong-password": "Kata sandi tidak sesuai. Coba lagi.",
  "auth/invalid-email": "Format email tidak valid.",
  "auth/too-many-requests": "Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba lagi.",
  "auth/network-request-failed": "Tidak dapat terhubung ke Firebase. Periksa koneksi internet.",
  "auth/user-disabled": "Akun ini dinonaktifkan. Hubungi administrator.",
};

export default function LoginPage() {
  const { loading, user, isConfigured, authError, signInWithEmail, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [dark, setDark] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    if (!loading && user) router.replace("/dashboard");
    if (authError) { setBusy(false); setGoogleBusy(false); }
  }, [loading, user, authError, router]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      setFieldErrors({ email: result.error.flatten().fieldErrors.email?.[0], password: result.error.flatten().fieldErrors.password?.[0] });
      document.getElementById(result.error.flatten().fieldErrors.email?.length ? "email" : "password")?.focus();
      return;
    }
    setFieldErrors({});
    if (!isConfigured) {
      setError("Firebase belum dikonfigurasi. Isi variabel NEXT_PUBLIC_FIREBASE_* pada .env.local.");
      return;
    }
    setBusy(true);
    try {
      await signInWithEmail(result.data.email, result.data.password);
    } catch (cause) {
      const code = typeof cause === "object" && cause && "code" in cause ? String(cause.code) : "";
      setError(authMessages[code] ?? "Tidak dapat masuk. Periksa kredensial dan coba lagi.");
      setBusy(false);
    }
  };

  const toggleTheme = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    setDark(next);
  };

  const onGoogleSignIn = async () => {
    setError("");
    if (!isConfigured) {
      setError("Firebase belum dikonfigurasi. Isi variabel NEXT_PUBLIC_FIREBASE_* pada .env.local.");
      return;
    }
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tidak dapat masuk dengan Google. Coba lagi.");
      setGoogleBusy(false);
    }
  };

  return <main className="login-page">
    <Button variant="quiet" className="login-theme" onClick={toggleTheme} aria-label={dark ? "Aktifkan tema terang" : "Aktifkan tema gelap"}>{dark ? <Sun size={18} /> : <Moon size={18} />}<span>{dark ? "Terang" : "Gelap"}</span></Button>
    <section className="login-card" aria-labelledby="login-title">
      <div className="login-brand"><span className="brand-mark" aria-hidden="true"><Activity size={22} /></span><div><strong>TREMOR-GRIP</strong><span>Workspace terapi genggaman</span></div></div>
      <p className="eyebrow">AKSES TERAPIS</p><h1 id="login-title">Masuk ke workspace</h1>
      <p className="login-intro">Gunakan akun terapis untuk mengelola pasien dan menjalankan sesi.</p>
      {!isConfigured && <div className="config-notice" role="status"><strong>Firebase belum dikonfigurasi</strong><span>Isi variabel berikut di Environment Variables Vercel (atau .env.local), lalu deploy ulang: {missingFirebaseEnvVars.join(", ")}.</span></div>}
      {(error || authError) && <p className="login-error" role="alert">{error || authError}</p>}
      <form onSubmit={onSubmit} noValidate>
        <div className="form-field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "email-error" : undefined} />{fieldErrors.email && <span id="email-error" className="field-error">{fieldErrors.email}</span>}</div>
        <div className="form-field"><label htmlFor="password">Kata sandi</label><div className="password-field"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? "password-error" : undefined} /><button type="button" className="password-toggle" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>{fieldErrors.password && <span id="password-error" className="field-error">{fieldErrors.password}</span>}</div>
        <Button variant="primary" type="submit" className="login-submit" disabled={busy || loading || !!user}>{busy || loading || user ? "Memeriksa akun…" : "Masuk"}</Button>
      </form>
      <div className="login-divider" role="separator" aria-label="atau"><span aria-hidden="true">atau</span></div>
      <Button variant="secondary" className="google-submit" onClick={() => void onGoogleSignIn()} disabled={busy || googleBusy || loading || !!user || !isConfigured}>
        <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.8 1.2-4 2-6.8 2-5.2 0-9.6-3.5-11.2-8.2H5.9v5.3A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.8 27.9a12 12 0 0 1 0-7.8v-5.3H5.9a20 20 0 0 0 0 18.4l6.9-5.3Z"/><path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.9-5.9A19.6 19.6 0 0 0 24 4 20 20 0 0 0 5.9 14.8l6.9 5.3C14.4 15.4 18.8 11.9 24 11.9Z"/></svg>
        {googleBusy || loading || user ? "Memeriksa akun…" : "Masuk dengan Google"}
      </Button>
    </section>
    <footer className="login-footer">TREMOR-GRIP membantu pemantauan latihan genggaman; bukan alat diagnosis medis atau penentu tingkat keparahan tremor.</footer>
  </main>;
}
