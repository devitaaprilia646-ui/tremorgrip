"use client";

import { m } from "motion/react";

export default function ProtectedTemplate({ children }: { children: React.ReactNode }) {
  return <m.div className="page-transition" initial={{ opacity: 0.96 }} animate={{ opacity: 1 }} transition={{ duration: 0.12, ease: "easeOut" }}>{children}</m.div>;
}
