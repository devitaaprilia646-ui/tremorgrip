"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LiveTelemetry } from "@/lib/schemas/sensor";

type Point = Pick<LiveTelemetry, "ax" | "ay" | "az">;
const series = [
  { key: "ax", label: "X", token: "--axis-x" },
  { key: "ay", label: "Y", token: "--axis-y" },
  { key: "az", label: "Z", token: "--axis-z" },
] as const;

function LiveChart({ points }: { points: Point[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState({ ax: true, ay: true, az: true });
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || paused) return;
    let frame = 0;
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.floor(rect.width * ratio));
      const height = Math.max(1, Math.floor(rect.height * ratio));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      context.clearRect(0, 0, width, height);
      const style = getComputedStyle(document.documentElement);
      context.strokeStyle = style.getPropertyValue("--chart-grid").trim();
      context.lineWidth = ratio;
      for (let row = 1; row <= 3; row += 1) {
        const y = (height * row) / 4;
        context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
      }
      const keys = ["ax", "ay", "az"] as const;
      keys.forEach((key) => {
        if (!visible[key]) return;
        context.strokeStyle = style.getPropertyValue(key === "ax" ? "--axis-x" : key === "ay" ? "--axis-y" : "--axis-z").trim();
        context.lineWidth = 2 * ratio;
        context.beginPath();
        points.forEach((point, index) => {
          const x = (index / Math.max(points.length - 1, 1)) * width;
          const y = height / 2 - Math.max(-1.1, Math.min(1.1, point[key])) * (height * 0.39);
          if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
        });
        context.stroke();
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [points, visible, paused]);

  return <section className="chart-panel glass-canvas-card" aria-labelledby="chart-title">
    <div className="chart-heading">
      <div><span className="eyebrow">MONITOR SENSOR</span><h3 id="chart-title">Akselerasi langsung</h3></div>
      <div className="chart-actions"><span className="chart-window">30 detik · 5 Hz</span><Button variant="quiet" className="chart-pause" aria-pressed={paused} onClick={() => setPaused((current) => !current)}>{paused ? <Play size={15} /> : <Pause size={15} />}{paused ? "Lanjutkan grafik" : "Jeda grafik"}</Button></div>
    </div>
    <canvas ref={canvasRef} className="live-canvas" width="960" height="280" aria-label="Grafik akselerasi X, Y, dan Z yang diperbarui langsung" role="img" />
    <div className="chart-legend" aria-label="Pilih sumbu grafik">
      {series.map(({ key, label, token }) => <button key={key} className={`legend-button ${visible[key] ? "is-visible" : ""}`} type="button" aria-pressed={visible[key]} onClick={() => setVisible((current) => ({ ...current, [key]: !current[key] }))}>
        <span className="legend-line" style={{ backgroundColor: `var(${token})` }} />{label}{visible[key] ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
      </button>)}
    </div>
  </section>;
}

export default memo(LiveChart);
