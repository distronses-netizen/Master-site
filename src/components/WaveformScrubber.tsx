import React, { useEffect, useRef, useState } from "react";

interface WaveformScrubberProps {
  buffer: AudioBuffer | null;
  currentTime: number;
  duration: number;
  onSeek: (progressPct: number) => void;
}

export const WaveformScrubber: React.FC<WaveformScrubberProps> = ({
  buffer,
  currentTime,
  duration,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const getThemeAccent = () => {
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    if (theme === "warm") return { main: "#ea580c", hex: "#ea580c", light: "#fb923c", rgba: (a: number) => `rgba(234, 88, 12, ${a})` };
    if (theme === "oled") return { main: "#06b6d4", hex: "#06b6d4", light: "#22d3ee", rgba: (a: number) => `rgba(6, 182, 212, ${a})` };
    if (theme === "light") return { main: "#2563eb", hex: "#2563eb", light: "#3b82f6", rgba: (a: number) => `rgba(37, 99, 235, ${a})` };
    return { main: "#f59e0b", hex: "#f59e0b", light: "#fbbf24", rgba: (a: number) => `rgba(245, 158, 11, ${a})` };
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return "00:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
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
    const isLight = document.documentElement.getAttribute("data-theme") === "light";

    // Clear background
    ctx.fillStyle = isLight ? "#ffffff" : "#08080a";
    ctx.fillRect(0, 0, width, height);

    if (!buffer) {
      // Draw placeholder flat wave line
      ctx.strokeStyle = isLight ? "rgba(203, 213, 225, 0.8)" : "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      ctx.fillStyle = isLight ? "#64748b" : "rgba(161, 161, 170, 0.5)";
      ctx.font = "10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("NO TRACK LOADED // WAVEFORM OVERVIEW EMPTY", width / 2, height / 2 + 3);
      return;
    }

    // Downsample buffer channel data to canvas width
    const channelData = buffer.getChannelData(0);
    const step = Math.ceil(channelData.length / width);
    const amp = height / 2 - 8;

    const peaks: { max: number; min: number }[] = [];
    for (let i = 0; i < width; i++) {
      let min = 1.0;
      let max = -1.0;
      for (let j = 0; j < step; j++) {
        const datum = channelData[i * step + j] || 0;
        if (datum < min) min = datum;
        if (datum > max) max = datum;
      }
      peaks.push({ max, min });
    }

    const progressPct = duration > 0 ? Math.min(1.0, Math.max(0, currentTime / duration)) : 0;
    const progressX = progressPct * width;

    // Draw Unplayed Waveform (Muted Gray/Zinc)
    ctx.fillStyle = isLight ? "#cbd5e1" : "rgba(255, 255, 255, 0.2)";
    peaks.forEach((p, x) => {
      if (x > progressX) {
        const top = (1 - p.max) * amp + 4;
        const bottom = (1 - p.min) * amp + 4;
        ctx.fillRect(x, top, 1.2, Math.max(1, bottom - top));
      }
    });

    // Draw Played Waveform (Theme Accent Glow)
    ctx.fillStyle = accent.main;
    ctx.shadowColor = accent.main;
    ctx.shadowBlur = 6;
    peaks.forEach((p, x) => {
      if (x <= progressX) {
        const top = (1 - p.max) * amp + 4;
        const bottom = (1 - p.min) * amp + 4;
        ctx.fillRect(x, top, 1.2, Math.max(1, bottom - top));
      }
    });
    ctx.shadowBlur = 0;

    // Draw Playhead Marker Line
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(progressX, 0);
    ctx.lineTo(progressX, height);
    ctx.stroke();

    ctx.fillStyle = accent.main;
    ctx.beginPath();
    ctx.arc(progressX, 4, 4, 0, 2 * Math.PI);
    ctx.fill();

    // Draw Hover Cursor Line
    if (hoverX !== null) {
      ctx.strokeStyle = accent.rgba(0.6);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(hoverX, 0);
      ctx.lineTo(hoverX, height);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Time Ruler Ticks along bottom
    const totalSecs = duration || 180;
    const ticksCount = 6;
    ctx.fillStyle = isLight ? "#64748b" : "rgba(161, 161, 170, 0.4)";
    ctx.font = "8px monospace";
    ctx.textAlign = "center";

    for (let t = 0; t <= ticksCount; t++) {
      const tx = (t / ticksCount) * width;
      const tSecs = (t / ticksCount) * totalSecs;
      ctx.fillText(formatTime(tSecs), tx, height - 2);
    }

  }, [buffer, currentTime, duration, hoverX]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!buffer || !duration) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    onSeek(pct);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!buffer || !duration) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    setHoverX(x);
    setHoverTime(pct * duration);
  };

  const handleMouseLeave = () => {
    setHoverX(null);
    setHoverTime(null);
  };

  return (
    <div className="bg-[#070709] border border-zinc-800/80 rounded-xl p-3 space-y-2">
      <div className="flex justify-between items-center px-1 font-mono text-[10px]">
        <div className="flex items-center space-x-2 text-zinc-300 font-bold">
          <span className="text-amber-500 uppercase">WAVEFORM OVERVIEW</span>
          <span>&bull;</span>
          <span className="text-zinc-100">{formatTime(currentTime)}</span>
          <span className="text-zinc-500">/ {formatTime(duration)}</span>
        </div>

        {hoverTime !== null && (
          <div className="text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            JUMP TO: {formatTime(hoverTime)}
          </div>
        )}
      </div>

      <div className="relative w-full h-16 bg-[#050508] rounded-lg overflow-hidden border border-zinc-900 cursor-pointer">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="w-full h-full block"
        />
      </div>
    </div>
  );
};
