"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/AuthProvider";

export default function AppNav() {
  const { user, signOutUser } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const toggleTheme = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    setDark(next);
  };
  const logout = async () => {
    await signOutUser();
    router.replace("/login");
  };

  return <nav className="app-nav" aria-label="Navigasi utama">
    <div className="app-nav-links">
      <Link href="/dashboard" aria-current={pathname === "/dashboard" ? "page" : undefined}>Dashboard</Link>
      <Link href="/patients" aria-current={pathname === "/patients" ? "page" : undefined}>Pasien</Link>
      <Link href="/history" aria-current={pathname.startsWith("/history") || pathname.startsWith("/sessions/") ? "page" : undefined}>Riwayat</Link>
    </div>
    <div className="app-nav-user"><span title={user?.email ?? undefined}>{user?.email}</span>
      <Button variant="quiet" className="nav-action theme-toggle" onClick={toggleTheme} aria-label={dark ? "Aktifkan tema terang" : "Aktifkan tema gelap"}>{dark ? <Sun size={18} /> : <Moon size={18} />}<span>{dark ? "Terang" : "Gelap"}</span></Button>
      <Button variant="secondary" className="nav-action" onClick={logout}>Logout</Button>
    </div>
  </nav>;
}
