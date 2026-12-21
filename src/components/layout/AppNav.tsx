"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ThemeIcon } from "@/components/ui/ThemeIcon";
import { useAuth } from "@/components/auth/AuthProvider";

export default function AppNav() {
  const { user, signOutUser } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [pill, setPill] = useState({ left: 0, width: 0 });
  const trackRef = useRef<HTMLDivElement>(null);
  const linksRef = useRef<(HTMLAnchorElement | null)[]>([]);
  const activeIndex = pathname === "/dashboard" ? 0 : pathname === "/patients" ? 1 : 2;
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  useLayoutEffect(() => {
    const track = trackRef.current;
    const link = linksRef.current[activeIndex];
    if (!track || !link) return;
    const update = () => setPill({ left: link.offsetLeft, width: link.offsetWidth });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(track);
    linksRef.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, [activeIndex]);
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
    <div className="app-nav-links" ref={trackRef}>
      <span aria-hidden="true" className="nav-active-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} />
      <Link ref={(node) => { linksRef.current[0] = node; }} href="/dashboard" aria-current={pathname === "/dashboard" ? "page" : undefined}><span>Dashboard</span></Link>
      <Link ref={(node) => { linksRef.current[1] = node; }} href="/patients" aria-current={pathname === "/patients" ? "page" : undefined}><span>Pasien</span></Link>
      <Link ref={(node) => { linksRef.current[2] = node; }} href="/history" aria-current={pathname.startsWith("/history") || pathname.startsWith("/sessions/") ? "page" : undefined}><span>Riwayat</span></Link>
    </div>
    <div className="app-nav-user"><span title={user?.email ?? undefined}>{user?.email}</span>
      <Button variant="quiet" className="nav-action theme-toggle" onClick={toggleTheme} aria-label={dark ? "Aktifkan tema terang" : "Aktifkan tema gelap"}><ThemeIcon dark={dark} /><span>{dark ? "Terang" : "Gelap"}</span></Button>
      <Button variant="secondary" className="nav-action" onClick={logout}>Logout</Button>
    </div>
  </nav>;
}
