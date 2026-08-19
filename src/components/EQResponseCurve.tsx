import React, { useEffect, useRef } from "react";

interface EQSettings {
  lowCutFreq: number;
  bassGain: number;
  presenceGain: number;
  airGain: number;
}

interface EQResponseCurveProps {
  settings: EQSettings;
}

export const EQResponseCurve: React.FC<EQResponseCurveProps> = ({ settings }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const getThemeAccent = () => {
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    if (theme === "warm") return { main: "#ea580c", hex: "#ea580c", light: "#fb923c", rgba: (a: number) => `rgba(234, 88, 12, ${a})` };
    if (theme === "oled") return { main: "#06b6d4", hex: "#06b6d4", light: "#22d3ee", rgba: (a: number) => `rgba(6, 182, 212, ${a})` };
    if (theme === "light") return { main: "#2563eb", hex: "#2563eb", light: "#3b82f6", rgba: (a: number) => `rgba(37, 99, 235, ${a})` };
    return { main: "#f59e0b", hex: "#f59e0b", light: "#fbbf24", rgba: (a: number) => `rgba(245, 158, 11, ${a})` };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const accent = getThemeAccent();

    // Clear background
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    ctx.fillStyle = isLight ? "#ffffff" : "#070709";
    ctx.fillRect(0, 0, width, height);

    // Grid frequencies and dB ticks
    const freqGrid = [
      { f: 30, label: "30Hz" },
      { f: 100, label: "100" },
      { f: 300, label: "300" },
      { f: 1000, label: "1k" },
      { f: 3000, label: "3k" },
      { f: 10000, label: "10k" },
      { f: 20000, label: "20kHz" }
    ];

    const dbGrid = [-12, -6, 0, 6, 12];

    const minFreq = 20;
    const maxFreq = 20000;
    const logMin = Math.log10(minFreq);
    const logMax = Math.log10(maxFreq);

    const freqToX = (f: number) => {
      const logF = Math.log10(Math.max(minFreq, Math.min(maxFreq, f)));
      return ((logF - logMin) / (logMax - logMin)) * width;
    };

    const maxDb = 15;
    const minDb = -15;

    const dbToY = (db: number) => {
      const clamped = Math.max(minDb, Math.min(maxDb, db));
      return height / 2 - (clamped / maxDb) * (height / 2 - 16);
    };

    // Draw grid lines
    ctx.strokeStyle = isLight ? "rgba(226, 232, 240, 0.8)" : "rgba(255, 255, 255, 0.04)";
    ctx.lineWidth = 1;

    freqGrid.forEach(g => {
      const x = freqToX(g.f);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      ctx.fillStyle = isLight ? "#64748b" : "rgba(161, 161, 170, 0.4)";
      ctx.font = "8px monospace";
      ctx.textAlign = "center";
      ctx.fillText(g.label, x, height - 4);
    });

    dbGrid.forEach(db => {
      const y = dbToY(db);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
      ctx.fillStyle = isLight ? "#64748b" : "rgba(161, 161, 170, 0.4)";
      ctx.font = "8px monospace";
      ctx.textAlign = "left";
      ctx.fillText(`${db > 0 ? "+" : ""}${db}dB`, 6, y - 3);
    });

    // 0 dB Center line
    const zeroY = dbToY(0);
    ctx.strokeStyle = accent.rgba(0.25);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, zeroY); ctx.lineTo(width, zeroY); ctx.stroke();

    // Calculate response magnitude curve across frequency points
    const pointsCount = Math.floor(width);
    const curvePoints: { x: number; y: number; db: number }[] = [];

    for (let i = 0; i < pointsCount; i++) {
      const x = i;
      const logF = logMin + (x / width) * (logMax - logMin);
      const freq = Math.pow(10, logF);

      // Low cut (high pass) response
      let lowCutDb = 0;
      if (settings.lowCutFreq > 20) {
        if (freq < settings.lowCutFreq) {
          const ratio = freq / settings.lowCutFreq;
          lowCutDb = 12 * Math.log2(Math.max(0.01, ratio));
        }
      }

      // Low Shelf (Bass gain around 100Hz)
      let bassDb = 0;
      if (settings.bassGain !== 0) {
        const f0 = 100;
        const ratio = freq / f0;
        bassDb = settings.bassGain / (1 + Math.pow(ratio, 2));
      }

      // Peaking EQ (Presence gain around 2500Hz)
      let presenceDb = 0;
      if (settings.presenceGain !== 0) {
        const f0 = 2500;
        const q = 0.9;
        const ratio = freq / f0;
        const denom = Math.pow(1 - Math.pow(ratio, 2), 2) + Math.pow(ratio / q, 2);
        presenceDb = (settings.presenceGain / Math.sqrt(denom)) * 0.4;
      }

      // High Shelf (Air gain around 12000Hz)
      let airDb = 0;
      if (settings.airGain !== 0) {
        const f0 = 12000;
        const ratio = f0 / freq;
        airDb = settings.airGain / (1 + Math.pow(ratio, 2));
      }

      const totalDb = Math.max(-14, Math.min(14, lowCutDb + bassDb + presenceDb + airDb));
      const y = dbToY(totalDb);

      curvePoints.push({ x, y, db: totalDb });
    }

    // Draw Gradient Fill under response curve
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, accent.rgba(0.35));
    gradient.addColorStop(0.5, accent.rgba(0.12));
    gradient.addColorStop(1, accent.rgba(0.01));

    ctx.beginPath();
    ctx.moveTo(0, zeroY);
    curvePoints.forEach(pt => ctx.lineTo(pt.x, pt.y));
    ctx.lineTo(width, zeroY);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Draw Main Response Line
    ctx.shadowColor = accent.main;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = accent.light;
    ctx.lineWidth = 2;
    ctx.beginPath();
    curvePoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Draw Node Control Markers
    const nodes = [
      { name: "CUT", f: settings.lowCutFreq, db: 0, label: `${settings.lowCutFreq}Hz` },
      { name: "BASS", f: 100, db: settings.bassGain, label: `${settings.bassGain > 0 ? "+" : ""}${settings.bassGain.toFixed(1)}dB` },
      { name: "PRES", f: 2500, db: settings.presenceGain, label: `${settings.presenceGain > 0 ? "+" : ""}${settings.presenceGain.toFixed(1)}dB` },
      { name: "AIR", f: 12000, db: settings.airGain, label: `${settings.airGain > 0 ? "+" : ""}${settings.airGain.toFixed(1)}dB` }
    ];

    nodes.forEach(n => {
      const nx = freqToX(n.f);
      const ny = dbToY(n.db);

      ctx.fillStyle = accent.main;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(nx, ny, 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isLight ? "#0f172a" : "#f4f4f5";
      ctx.font = "bold 8px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${n.name} (${n.label})`, nx, ny < 24 ? ny + 14 : ny - 8);
    });

  }, [settings]);

  return (
    <div className="bg-[#070709] border border-zinc-800/80 rounded-xl overflow-hidden p-3 space-y-2">
      <div className="flex justify-between items-center px-1">
        <span className="text-[10px] font-mono font-bold tracking-widest text-amber-500 uppercase flex items-center space-x-1.5">
          <span>PARAMETRIC EQ RESPONSE CURVE</span>
        </span>
        <span className="text-[9px] font-mono text-zinc-500">
          20Hz - 20kHz &bull; ±15dB RANGE
        </span>
      </div>
      <div className="relative w-full h-28 bg-[#050508] rounded-lg overflow-hidden border border-zinc-900">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
    </div>
  );
};
