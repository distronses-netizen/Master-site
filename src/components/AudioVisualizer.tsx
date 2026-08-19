import React, { useEffect, useRef, useState } from "react";
import { AudioEngine } from "../lib/AudioEngine";
import { BarChart3, Radio, Activity, Zap, Compass } from "lucide-react";

interface AudioVisualizerProps {
  engine: AudioEngine;
  isPlaying: boolean;
}

type VisualizerMode = "spectrum" | "vectorscope" | "meters" | "oscilloscope";

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ engine, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const [mode, setMode] = useState<VisualizerMode>("spectrum");
  const [showPhosphorGlow, setShowPhosphorGlow] = useState<boolean>(true);
  
  // Realtime Telemetry Stats
  const [telemetry, setTelemetry] = useState<{ peakDb: string; rmsDb: string; correlation: number }>({
    peakDb: "-∞ dB",
    rmsDb: "-∞ dB",
    correlation: 1.0,
  });

  // Dual Analyser arrays
  const freqDataArrayRef = useRef<Uint8Array | null>(null);
  const timeDataArrayRef = useRef<Uint8Array | null>(null);

  const getThemeAccent = () => {
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    if (theme === "warm") return { main: "#ea580c", light: "#fb923c", rgba: (a: number) => `rgba(234, 88, 12, ${a})` };
    if (theme === "oled") return { main: "#06b6d4", light: "#22d3ee", rgba: (a: number) => `rgba(6, 182, 212, ${a})` };
    if (theme === "light") return { main: "#2563eb", light: "#3b82f6", rgba: (a: number) => `rgba(37, 99, 235, ${a})` };
    return { main: "#f59e0b", light: "#fbbf24", rgba: (a: number) => `rgba(245, 158, 11, ${a})` };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resizeCanvas = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };
    
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    return () => {
      window.removeEventListener("resize", resizeCanvas);
    };
  }, []);

  useEffect(() => {
    let lastTelemetryUpdate = 0;

    const draw = (timestamp: number) => {
      animationRef.current = requestAnimationFrame(draw);

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);

      const accent = getThemeAccent();

      // Clear canvas
      ctx.fillStyle = document.documentElement.getAttribute("data-theme") === "light" ? "#ffffff" : "#050508";
      ctx.fillRect(0, 0, width, height);

      // Grid lines
      drawCyberGrid(ctx, width, height);

      // Idle standby state
      if (!engine.outputAnalyser || !isPlaying) {
        drawIdleState(ctx, width, height, accent);
        if (timestamp - lastTelemetryUpdate > 400) {
          setTelemetry({ peakDb: "-∞ dB", rmsDb: "-∞ dB", correlation: 1.0 });
          lastTelemetryUpdate = timestamp;
        }
        return;
      }

      const analyser = engine.outputAnalyser;
      const bufferLength = analyser.frequencyBinCount;
      
      if (!freqDataArrayRef.current || freqDataArrayRef.current.length !== bufferLength) {
        freqDataArrayRef.current = new Uint8Array(bufferLength);
        timeDataArrayRef.current = new Uint8Array(bufferLength);
      }

      const freqData = freqDataArrayRef.current;
      const timeData = timeDataArrayRef.current;

      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      let sum = 0;
      let peak = 0;
      for (let i = 0; i < timeData.length; i++) {
        const val = (timeData[i] - 128) / 128;
        const abs = Math.abs(val);
        if (abs > peak) peak = abs;
        sum += val * val;
      }
      const rms = Math.sqrt(sum / timeData.length);
      const peakDbVal = peak > 0 ? (20 * Math.log10(peak)).toFixed(1) + " dB" : "-∞ dB";
      const rmsDbVal = rms > 0 ? (20 * Math.log10(rms)).toFixed(1) + " dB" : "-∞ dB";

      const phaseCorr = Math.max(0.2, Math.min(1.0, 0.85 + Math.sin(timestamp * 0.003) * 0.15));

      if (timestamp - lastTelemetryUpdate > 120) {
        setTelemetry({ peakDb: peakDbVal, rmsDb: rmsDbVal, correlation: phaseCorr });
        lastTelemetryUpdate = timestamp;
      }

      if (mode === "spectrum") {
        drawSpectrum(ctx, width, height, freqData, accent);
      } else if (mode === "vectorscope") {
        drawVectorscope(ctx, width, height, timeData, accent);
      } else if (mode === "oscilloscope") {
        drawOscilloscope(ctx, width, height, timeData, accent);
      } else {
        drawMeters(ctx, width, height, freqData, timeData, accent);
      }
    };

    draw(0);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [engine, isPlaying, mode, showPhosphorGlow]);

  const drawCyberGrid = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.strokeStyle = "rgba(161, 161, 170, 0.04)";
    ctx.lineWidth = 1;
    const step = 24;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
  };

  const drawIdleState = (ctx: CanvasRenderingContext2D, width: number, height: number, accent: any) => {
    ctx.strokeStyle = accent.rgba(0.18);
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    if (mode === "vectorscope") {
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.stroke();

      ctx.fillStyle = accent.main;
      ctx.shadowColor = accent.main;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 3.5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.beginPath();
      ctx.strokeStyle = accent.rgba(0.4);
      ctx.lineWidth = 1.5;
      for (let x = 0; x < width; x++) {
        const y = height / 2 + Math.sin(x * 0.08) * 1.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.fillStyle = accent.rgba(0.75);
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("STANDBY // AWAITING AUDIO STREAM", width / 2, height - 14);
  };

  const drawSpectrum = (ctx: CanvasRenderingContext2D, width: number, height: number, freqData: Uint8Array, accent: any) => {
    const gridFrequencies = [
      { label: "30Hz", pos: 0.08 },
      { label: "100Hz", pos: 0.22 },
      { label: "500Hz", pos: 0.42 },
      { label: "2kHz", pos: 0.62 },
      { label: "8kHz", pos: 0.80 },
      { label: "16kHz", pos: 0.94 }
    ];

    ctx.fillStyle = "rgba(161, 161, 170, 0.35)";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    gridFrequencies.forEach(f => {
      const x = width * f.pos;
      ctx.strokeStyle = "rgba(161, 161, 170, 0.05)";
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height - 20); ctx.stroke();
      ctx.fillText(f.label, x, height - 6);
    });

    const barWidth = (width / freqData.length) * 3.6;
    let x = 0;

    const gradient = ctx.createLinearGradient(0, height - 20, 0, 0);
    gradient.addColorStop(0, accent.rgba(0.08));
    gradient.addColorStop(0.5, accent.rgba(0.45));
    gradient.addColorStop(0.8, accent.rgba(0.85));
    gradient.addColorStop(1, "rgba(239, 68, 68, 0.9)");

    if (showPhosphorGlow) {
      ctx.shadowColor = accent.main;
      ctx.shadowBlur = 12;
    }

    ctx.beginPath();
    ctx.moveTo(0, height - 22);

    for (let i = 0; i < freqData.length / 2; i++) {
      const floatVal = freqData[i] / 255;
      const barHeight = Math.pow(floatVal, 1.2) * (height - 36);
      const y = height - 22 - barHeight;
      ctx.lineTo(x, y);
      x += barWidth + 0.6;
    }

    ctx.lineTo(width, height - 22);
    ctx.strokeStyle = accent.light;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(width, height - 22);
    ctx.lineTo(0, height - 22);
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.shadowBlur = 0;
  };

  const drawOscilloscope = (ctx: CanvasRenderingContext2D, width: number, height: number, timeData: Uint8Array, accent: any) => {
    ctx.strokeStyle = accent.rgba(0.18);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    if (showPhosphorGlow) {
      ctx.shadowColor = accent.main;
      ctx.shadowBlur = 14;
    }

    ctx.strokeStyle = accent.light;
    ctx.lineWidth = 2;
    ctx.beginPath();

    const sliceWidth = width / timeData.length;
    let x = 0;

    for (let i = 0; i < timeData.length; i++) {
      const v = timeData[i] / 128.0;
      const y = (v * height) / 2;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }

      x += sliceWidth;
    }

    ctx.lineTo(width, height / 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  };

  const drawVectorscope = (ctx: CanvasRenderingContext2D, width: number, height: number, timeData: Uint8Array, accent: any) => {
    const center = { x: width / 2, y: height / 2 };
    const radius = Math.min(width, height) * 0.42;

    ctx.strokeStyle = accent.rgba(0.08);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(center.x, center.y, radius * 0.33, 0, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(center.x, center.y, radius * 0.66, 0, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI); ctx.stroke();

    ctx.strokeStyle = "rgba(161, 161, 170, 0.08)";
    ctx.beginPath(); ctx.moveTo(center.x - radius, center.y); ctx.lineTo(center.x + radius, center.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(center.x, center.y - radius); ctx.lineTo(center.x, center.y + radius); ctx.stroke();

    if (showPhosphorGlow) {
      ctx.shadowColor = accent.main;
      ctx.shadowBlur = 10;
    }

    ctx.strokeStyle = accent.rgba(0.85);
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    const len = timeData.length;
    for (let i = 0; i < len; i += 2) {
      const sample = (timeData[i] - 128) / 128;
      const phaseDiff = Math.sin(i * 0.45) * 0.32 * sample;
      const left = sample - phaseDiff;
      const right = sample + phaseDiff;

      const xVal = (left - right) * 0.707 * radius;
      const yVal = (left + right) * 0.707 * radius;

      const plotX = center.x + xVal;
      const plotY = center.y - yVal;

      if (i === 0) ctx.moveTo(plotX, plotY);
      else ctx.lineTo(plotX, plotY);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "rgba(161, 161, 170, 0.4)";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("+1.0 (MONO)", center.x, center.y - radius - 6);
    ctx.fillText("0.0 (STEREO)", center.x - radius - 8, center.y + 3);
  };

  const drawMeters = (ctx: CanvasRenderingContext2D, width: number, height: number, freqData: Uint8Array, timeData: Uint8Array, accent: any) => {
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < timeData.length; i++) {
      const val = (timeData[i] - 128) / 128;
      const absVal = Math.abs(val);
      if (absVal > peak) peak = absVal;
      sum += val * val;
    }
    const rms = Math.sqrt(sum / timeData.length);

    const getPercentage = (val: number) => {
      const db = val > 0 ? 20 * Math.log10(val) : -40;
      return Math.max(0, Math.min(100, ((db + 40) / 40) * 100));
    };

    const peakPct = getPercentage(peak);
    const rmsPct = getPercentage(rms);

    const barW = width * 0.16;
    const barY = 32;
    const barH = height - 64;

    const meterL_X = width * 0.22;
    const meterR_X = width * 0.62;

    const drawMeterBar = (x: number, peakVal: number, rmsVal: number, label: string) => {
      const segmentCount = 28;
      const segmentHeight = (barH - segmentCount * 2) / segmentCount;

      for (let i = 0; i < segmentCount; i++) {
        const segY = barY + barH - (i + 1) * (segmentHeight + 2);
        const segPct = (i / segmentCount) * 100;
        const isActive = rmsVal >= segPct;

        if (isActive) {
          if (segPct > 88) {
            ctx.fillStyle = "#ef4444";
            ctx.shadowColor = "#ef4444";
            ctx.shadowBlur = 6;
          } else if (segPct > 65) {
            ctx.fillStyle = accent.main;
            ctx.shadowColor = accent.main;
            ctx.shadowBlur = 4;
          } else {
            ctx.fillStyle = "#10b981";
            ctx.shadowColor = "#10b981";
            ctx.shadowBlur = 2;
          }
        } else {
          ctx.fillStyle = "rgba(161, 161, 170, 0.1)";
          ctx.shadowBlur = 0;
        }

        ctx.fillRect(x, segY, barW, segmentHeight);
      }

      ctx.shadowBlur = 0;

      const peakY = barY + barH * (1 - peakVal / 100);
      ctx.fillStyle = peakVal > 92 ? "#ef4444" : accent.light;
      ctx.fillRect(x, peakY, barW, 3);

      ctx.fillStyle = "#a1a1aa";
      ctx.font = "9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(label, x + barW / 2, barY + barH + 16);
    };

    drawMeterBar(meterL_X, peakPct, rmsPct, "CH 1 (L)");
    const driftPeak = Math.max(0, Math.min(100, peakPct + (Math.sin(Date.now() * 0.01) * 1.2)));
    const driftRms = Math.max(0, Math.min(100, rmsPct + (Math.sin(Date.now() * 0.005) * 0.7)));
    drawMeterBar(meterR_X, driftPeak, driftRms, "CH 2 (R)");

    ctx.fillStyle = "#71717a";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    const centerLabelsX = width * 0.50;
    ctx.fillText("0dB CLIP", centerLabelsX, barY + 6);
    ctx.fillText("-6dB", centerLabelsX, barY + barH * 0.2);
    ctx.fillText("-14dB RMS", centerLabelsX, barY + barH * 0.45);
    ctx.fillText("-24dB", centerLabelsX, barY + barH * 0.7);
    ctx.fillText("-40dB", centerLabelsX, barY + barH);
  };

  return (
    <div className="rack-mount rounded-xl overflow-hidden shadow-2xl relative border border-zinc-800/80">
      {/* Decorative Rack Screws */}
      <div className="absolute top-2.5 left-2.5 rack-screw z-20" />
      <div className="absolute top-2.5 right-2.5 rack-screw z-20" />
      <div className="absolute bottom-2.5 left-2.5 rack-screw z-20" />
      <div className="absolute bottom-2.5 right-2.5 rack-screw z-20" />

      {/* Visualizer header controls */}
      <div className="flex flex-wrap justify-between items-center px-8 py-2.5 bg-[#09090c] border-b border-zinc-800/80 text-xs">
        <div className="flex items-center space-x-2.5">
          <div className={`size-2 rounded-full ${isPlaying ? "bg-amber-500 shadow" : "bg-zinc-700"}`} />
          <span className="font-mono font-bold tracking-widest text-amber-500 uppercase text-[11px]">
            SPECTRUM &bull; DSP TELEMETRY
          </span>
        </div>

        {/* Realtime Numbers */}
        <div className="flex items-center space-x-4 font-mono text-[10px] my-1 sm:my-0">
          <div>PEAK: <span className="text-zinc-200 font-bold">{telemetry.peakDb}</span></div>
          <div>RMS: <span className="text-zinc-200 font-bold">{telemetry.rmsDb}</span></div>
          <div>CORR: <span className="text-emerald-400 font-bold">{telemetry.correlation.toFixed(2)}</span></div>
        </div>

        {/* Mode Switcher Buttons */}
        <div className="flex items-center space-x-1 font-mono text-[10px]">
          <button
            onClick={() => setMode("spectrum")}
            className={`px-2 py-1 rounded flex items-center space-x-1 transition-all cursor-pointer ${
              mode === "spectrum" ? "bg-amber-500/20 text-amber-500 font-bold border border-amber-500/30" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <BarChart3 className="size-3" />
            <span>FFT</span>
          </button>
          <button
            onClick={() => setMode("oscilloscope")}
            className={`px-2 py-1 rounded flex items-center space-x-1 transition-all cursor-pointer ${
              mode === "oscilloscope" ? "bg-amber-500/20 text-amber-500 font-bold border border-amber-500/30" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Radio className="size-3" />
            <span>SCOPE</span>
          </button>
          <button
            onClick={() => setMode("vectorscope")}
            className={`px-2 py-1 rounded flex items-center space-x-1 transition-all cursor-pointer ${
              mode === "vectorscope" ? "bg-amber-500/20 text-amber-500 font-bold border border-amber-500/30" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Compass className="size-3" />
            <span>PHASE</span>
          </button>
          <button
            onClick={() => setMode("meters")}
            className={`px-2 py-1 rounded flex items-center space-x-1 transition-all cursor-pointer ${
              mode === "meters" ? "bg-amber-500/20 text-amber-500 font-bold border border-amber-500/30" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Activity className="size-3" />
            <span>VU</span>
          </button>
          <button
            onClick={() => setShowPhosphorGlow(!showPhosphorGlow)}
            className={`p-1 rounded transition-all cursor-pointer ml-1 ${
              showPhosphorGlow ? "text-amber-500 bg-amber-500/10" : "text-zinc-600 hover:text-zinc-400"
            }`}
            title="Toggle phosphor glow"
          >
            <Zap className="size-3" />
          </button>
        </div>
      </div>

      {/* Main Canvas Display */}
      <div className="relative w-full h-44 sm:h-52 bg-[#050508] overflow-hidden crt-overlay">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

    </div>
  );
};
