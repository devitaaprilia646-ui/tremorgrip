"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase/client";

type AuthContextValue = {
  loading: boolean;
  user: User | null;
  isConfigured: boolean;
  authError: string;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }
    return onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const email = nextUser.email?.toLowerCase();
      const db = getFirebaseDb();
      try {
        if (nextUser.providerData.some((provider) => provider.providerId === "google.com") && !nextUser.emailVerified) {
          setUser(null);
          await signOut(auth);
          setAuthError("Akun Google harus memiliki email terverifikasi.");
          return;
        }
        const allowed = email && db && (await getDoc(doc(db, "allowedTherapists", email))).exists();
        if (!allowed) {
          setUser(null);
          await signOut(auth);
          setAuthError("Akun ini belum terdaftar sebagai terapis resmi klinik. Hubungi administrator.");
          return;
        }
        setAuthError("");
        setUser(nextUser);
      } catch {
        setUser(null);
        await signOut(auth);
        setAuthError("Otorisasi akun tidak dapat diverifikasi. Periksa koneksi atau hubungi administrator.");
      } finally {
        setLoading(false);
      }
    }, () => {
      setUser(null);
      setLoading(false);
    });
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    loading,
    user,
    authError,
    isConfigured: isFirebaseConfigured,
    signInWithEmail: async (email, password) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("Firebase belum dikonfigurasi.");
      setAuthError("");
      await signInWithEmailAndPassword(auth, email, password);
    },
    signInWithGoogle: async () => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("Firebase belum dikonfigurasi.");
      setAuthError("");
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      try {
        await signInWithPopup(auth, provider);
      } catch (cause) {
        const code = typeof cause === "object" && cause && "code" in cause ? String(cause.code) : "";
        const messages: Record<string, string> = {
          "auth/popup-closed-by-user": "Jendela masuk Google ditutup sebelum proses selesai.",
          "auth/popup-blocked": "Popup Google diblokir browser. Izinkan popup lalu coba lagi.",
          "auth/account-exists-with-different-credential": "Email ini sudah memakai metode masuk lain. Masuk dengan metode sebelumnya atau hubungi administrator.",
        };
        throw new Error(messages[code] ?? "Tidak dapat masuk dengan Google. Coba lagi atau hubungi administrator.");
      }
    },
    signOutUser: async () => {
      const auth = getFirebaseAuth();
      if (auth) await signOut(auth);
    },
  }), [authError, loading, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  return value;
}
