import { AuthGuard } from "@/components/auth/AuthGuard";
import AppNav from "@/components/layout/AppNav";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return <AuthGuard><div className="dashboard-shell protected-shell"><header className="app-header"><div className="brand-lockup"><div className="brand-mark" aria-hidden="true">TG</div><div><h1>TREMOR-GRIP</h1><span>Workspace sesi terapi</span></div></div><AppNav /></header>{children}</div></AuthGuard>;
}
