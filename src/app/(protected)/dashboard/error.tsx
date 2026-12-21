"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="dashboard-error" role="alert">
    <span className="eyebrow">DASHBOARD TIDAK DAPAT DIMUAT</span>
    <h1>Sesi belum bisa ditampilkan.</h1>
    <p>Periksa koneksi aplikasi, lalu muat ulang workspace. Data simulasi sesi ini tidak disimpan ke server.</p>
    <Button variant="primary" onClick={reset}><RotateCcw size={17} />Muat Ulang Dashboard</Button>
  </main>;
}
