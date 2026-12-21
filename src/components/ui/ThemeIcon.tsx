import { Moon, Sun } from "lucide-react";

export function ThemeIcon({ dark }: { dark: boolean }) {
  return <span className={`theme-icon ${dark ? "is-dark" : "is-light"}`} aria-hidden="true">{dark ? <Sun size={18} strokeWidth={2} /> : <Moon size={18} strokeWidth={2} />}</span>;
}
