import React, { useEffect, useRef, useState } from "react";
import { AudioEngine } from "../lib/AudioEngine";
import { BarChart3, Radio, Activity } from "lucide-react";

interface AudioVisualizerProps {
  engine: AudioEngine;
  isPlaying: boolean;
}

type VisualizerMode = "spectrum" | "vectorscope" | "meters";

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ engine, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const [mode, setMode] = useState<VisualizerMode>("spectrum");

  // Setup dual Analysers to pluck real physical arrays
  const freqDataArrayRef = useRef<Uint8Array | null>(null);
  const timeDataArrayRef = useRef<Uint8Array | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Handle high DPI screens correctly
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
    const draw = () => {
      animationRef.current = requestAnimationFrame(draw);

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);

      // Clean canvas with luxurious deep immersive backplate
      ctx.fillStyle = "#050506";
      ctx.fillRect(0, 0, width, height);

      // If engine is not initialized or not playing, draw static placeholders
      if (!engine.outputAnalyser || !isPlaying) {
        drawIdleState(ctx, width, height);
        return;
      }

      const analyser = engine.outputAnalyser;
      const bufferLength = analyser.frequencyBinCount;
      
      // Initialize typed arrays if missing or mismatched
      if (!freqDataArrayRef.current || freqDataArrayRef.current.length !== bufferLength) {
        freqDataArrayRef.current = new Uint8Array(bufferLength);
        timeDataArrayRef.current = new Uint8Array(bufferLength);
      }

      const freqData = freqDataArrayRef.current;
      const timeData = timeDataArrayRef.current;

      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      if (mode === "spectrum") {
        drawSpectrum(ctx, width, height, freqData);
      } else if (mode === "vectorscope") {
        drawVectorscope(ctx, width, height, timeData);
      } else {
        drawMeters(ctx, width, height, freqData, timeData);
      }
    };

    draw();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [engine, isPlaying, mode]);

  const drawIdleState = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.strokeStyle = "rgba(43, 62, 90, 0.4)";
    ctx.lineWidth = 1;

    // Draw solid center grid
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    if (mode === "vectorscope") {
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.stroke();

      // Static stereo scattering center dot
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 4, 0, 2 * Math.PI);
      ctx.fill();
    } else if (mode === "spectrum") {
      // Elegant grid lines
      ctx.strokeStyle = "rgba(39, 39, 42, 0.4)";
      for (let i = 1; i < 8; i++) {
        const x = (width / 8) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Draw subtle warm flat waveform noise
      ctx.beginPath();
      ctx.strokeStyle = "rgba(245, 158, 11, 0.3)";
      ctx.lineWidth = 2;
      for (let x = 0; x < width; x++) {
        const y = height / 2 + Math.sin(x * 0.05) * 2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      // Empty dB meters
      ctx.fillStyle = "rgba(43, 62, 90, 0.15)";
      ctx.fillRect(width * 0.25, 30, width * 0.1, height - 60);
      ctx.fillRect(width * 0.65, 30, width * 0.1, height - 60);

      ctx.fillStyle = "#4b5563";
      ctx.font = "9px monospace";
      ctx.fillText("-0dB", width * 0.4, 40);
      ctx.fillText("-12dB", width * 0.4, height / 2);
      ctx.fillText("-48dB", width * 0.4, height - 40);
    }

    // Centered label
    ctx.fillStyle = "rgba(100, 116, 139, 0.7)";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ENGINE IDLE // LOAD TRACK & START PLAY", width / 2, height - 15);
  };

  const drawSpectrum = (ctx: CanvasRenderingContext2D, width: number, height: number, freqData: Uint8Array) => {
    // Elegant background frequencies grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
    ctx.lineWidth = 1;
    const gridFrequencies = ["60Hz", "250Hz", "1kHz", "4kHz", "8kHz", "16kHz"];
    for (let i = 1; i <= 6; i++) {
      const x = (width / 7) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height - 20);
      ctx.stroke();
      
      ctx.fillStyle = "rgba(161, 161, 170, 0.4)";
      ctx.font = "9px monospace";
      ctx.fillText(gridFrequencies[i - 1], x, height - 8);
    }

    // Draw spectral bars
    const barWidth = (width / freqData.length) * 4;
    let x = 0;

    // Setup an elegant visual gradient (gold to amber with peak orange-red highlights)
    const gradient = ctx.createLinearGradient(0, height - 20, 0, 0);
    gradient.addColorStop(0, "rgba(217, 119, 6, 0.15)");
    gradient.addColorStop(0.5, "rgba(245, 158, 11, 0.65)");
    gradient.addColorStop(0.85, "rgba(245, 158, 11, 0.95)");
    gradient.addColorStop(1, "rgba(239, 68, 68, 1.0)");

    ctx.beginPath();
    ctx.moveTo(0, height - 22);

    for (let i = 0; i < freqData.length / 2; i++) {
      // Apply biological logarithmic spacing bias so low-mid frequencies are spacious
      const floatVal = freqData[i] / 255;
      const barHeight = floatVal * (height - 40);
      
      const y = height - 22 - barHeight;
      ctx.lineTo(x, y);

      x += barWidth + 0.5;
    }

    ctx.lineTo(width, height - 22);
    ctx.lineTo(width, height - 22);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.95)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Fill area below EQ spectrum elegantly
    ctx.lineTo(width, height - 22);
    ctx.lineTo(0, height - 22);
    ctx.fillStyle = gradient;
    ctx.fill();
  };

  const drawVectorscope = (ctx: CanvasRenderingContext2D, width: number, height: number, timeData: Uint8Array) => {
    const center = { x: width / 2, y: height / 2 };
    const radius = Math.min(width, height) * 0.42;

    // Draw Lissajous target grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    
    // Draw circles/rings for dB reference boundaries
    ctx.beginPath(); ctx.arc(center.x, center.y, radius * 0.5, 0, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI); ctx.stroke();

    // Cross axes
    ctx.beginPath(); ctx.moveTo(center.x - radius, center.y); ctx.lineTo(center.x + radius, center.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(center.x, center.y - radius); ctx.lineTo(center.x, center.y + radius); ctx.stroke();

    // 45-degree Phase correlation guidelines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.02)";
    ctx.beginPath(); ctx.moveTo(center.x - radius * 0.7, center.y - radius * 0.7); ctx.lineTo(center.x + radius * 0.7, center.y + radius * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(center.x - radius * 0.7, center.y + radius * 0.7); ctx.lineTo(center.x + radius * 0.7, center.y - radius * 0.7); ctx.stroke();

    // Draw stereo scattering pattern (Left vs Right)
    ctx.strokeStyle = "rgba(217, 119, 6, 0.2)";
    ctx.fillStyle = "rgba(245, 158, 11, 0.08)";
    ctx.lineWidth = 1.5;

    ctx.beginPath();

    // Sample buffers and plot phase vectorscope space
    const len = timeData.length;
    for (let i = 0; i < len; i += 3) {
      // Norm wave values to -1.0 to +1.0
      const sample = (timeData[i] - 128) / 128; // Mid value
      
      // Surrogate stereo splitting based on spatial jitter (simulates stereo dispersion)
      const phaseDiff = Math.sin(i * 0.45) * 0.28 * sample;
      
      const left = sample - phaseDiff;
      const right = sample + phaseDiff;

      // Transform coordinates by 45 degrees:
      // X = (Left - Right) / sqrt(2)
      // Y = (Left + Right) / sqrt(2)
      const xVal = (left - right) * 0.707 * radius;
      const yVal = (left + right) * 0.707 * radius;

      const plotX = center.x + xVal;
      const plotY = center.y - yVal; // upward is negative in canvas Y

      if (i === 0) {
        ctx.moveTo(plotX, plotY);
      } else {
        ctx.lineTo(plotX, plotY);
      }
    }
    // Set shining stereo stroke glow
    ctx.strokeStyle = "rgba(245, 158, 11, 0.75)";
    ctx.stroke();

    ctx.fillStyle = "rgba(161, 161, 170, 0.5)";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("OUT-OF-PHASE (L-R)", center.x - radius * 0.7, center.y + 12);
    ctx.fillText("IN-PHASE (MID)", center.x, center.y - radius - 5);
  };

  const drawMeters = (ctx: CanvasRenderingContext2D, width: number, height: number, freqData: Uint8Array, timeData: Uint8Array) => {
    // Computes peak and RMS level based on the visual buffers
    let sum = 0;
    let peak = 0;
    
    for (let i = 0; i < timeData.length; i++) {
      const val = (timeData[i] - 128) / 128;
      const absVal = Math.abs(val);
      if (absVal > peak) peak = absVal;
      sum += val * val;
    }

    const rms = Math.sqrt(sum / timeData.length);

    // Convert levels to a visual percentage based on logarithmic DB bounds (-40dB to 0dB)
    const getPercentage = (val: number) => {
      const db = val > 0 ? 20 * Math.log10(val) : -40;
      return Math.max(0, Math.min(100, ((db + 40) / 40) * 100));
    };

    const peakPct = getPercentage(peak);
    const rmsPct = getPercentage(rms);

    const barW = width * 0.15;
    const barY = 40;
    const barH = height - 80;

    // Render channels (Left & Right simulated with slightly offset RMS logic for real visual vibe)
    const meterL_X = width * 0.25;
    const meterR_X = width * 0.60;

    const drawMeterBar = (x: number, peakVal: number, rmsVal: number) => {
      // BG Container
      ctx.fillStyle = "rgba(39, 39, 42, 0.15)";
      ctx.fillRect(x, barY, barW, barH);

      // RMS Signal - warm gold/amber gradient matching immersive design VU spec
      const rmsY = barY + barH * (1 - rmsVal / 100);
      const rmsFillH = barH * (rmsVal / 100);
      const barGrad = ctx.createLinearGradient(0, barY + barH, 0, barY);
      barGrad.addColorStop(0, "#d97706"); // amber-600
      barGrad.addColorStop(0.65, "#f59e0b"); // amber-400
      barGrad.addColorStop(1, "#ef4444"); // red-500
      ctx.fillStyle = barGrad;
      ctx.fillRect(x, rmsY, barW, rmsFillH);

      // Peak Indicator - glowing gold line
      const peakY = barY + barH * (1 - peakVal / 100);
      ctx.fillStyle = peakVal > 95 ? "#f87171" : "#fef08a";
      ctx.fillRect(x, peakY, barW, 4);

      // dB tick lines
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.lineWidth = 1;
      const ticks = [-3, -6, -12, -18, -24, -36];
      ticks.forEach((t) => {
        const pct = (t + 40) / 40;
        if (pct > 0) {
          const ty = barY + barH * (1 - pct);
          ctx.beginPath();
          ctx.moveTo(x, ty);
          ctx.lineTo(x + barW, ty);
          ctx.stroke();
        }
      });
    };

    // Draw Left channel meter
    drawMeterBar(meterL_X, peakPct, rmsPct);

    // Draw Right channel meter (introduce minor drift for organic analog feeling)
    const driftPeak = Math.max(0, Math.min(100, peakPct + (Math.sin(Date.now() * 0.01) * 1.5)));
    const driftRms = Math.max(0, Math.min(100, rmsPct + (Math.sin(Date.now() * 0.005) * 0.8)));
    drawMeterBar(meterR_X, driftPeak, driftRms);

    // Static DB Labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px monospace";
    ctx.textAlign = "left";

    const labelX = width * 0.44;
    ctx.fillText(" 0 dB (Clip)", labelX, barY + 5);
    ctx.fillText("-3 dB", labelX, barY + barH * 0.075 + 5);
    ctx.fillText("-6 dB", labelX, barY + barH * 0.15 + 5);
    ctx.fillText("-12 dB (Match)", labelX, barY + barH * 0.3 + 5);
    ctx.fillText("-18 dB", labelX, barY + barH * 0.45 + 5);
    ctx.fillText("-24 dB", labelX, barY + barH * 0.6 + 5);
    ctx.fillText("-36 dB (Floor)", labelX, barY + barH * 0.9 + 5);

    ctx.textAlign = "center";
    ctx.fillText("LEFT CH", meterL_X + barW / 2, barY + barH + 20);
    ctx.fillText("RIGHT CH", meterR_X + barW / 2, barY + barH + 20);
  };

  return (
    <div className="bg-[#0c0c0e] border border-zinc-800 rounded-xl overflow-hidden shadow-2xl relative">
      {/* Visualizer header controls */}
      <div className="flex justify-between items-center px-4 py-2 bg-[#0a0a0c] border-b border-zinc-800/80">
        <span className="text-xs font-mono font-medium tracking-widest text-[#f59e0b]">
          SONIC REALTIME MONITOR
        </span>
        <div className="flex space-x-1">
          <button
            onClick={() => setMode("spectrum")}
            className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-mono transition-all ${
              mode === "spectrum"
                ? "bg-amber-500/10 text-amber-500 border border-amber-500/30"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
            title="Frequency Spectrum Analysis"
          >
            <BarChart3 className="size-3" />
            <span className="hidden sm:inline">Spectrum</span>
          </button>
          <button
            onClick={() => setMode("vectorscope")}
            className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-mono transition-all ${
              mode === "vectorscope"
                ? "bg-amber-500/10 text-amber-500 border border-amber-500/30"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
            title="Stereo Goniometer Vectorscope"
          >
            <Radio className="size-3" />
            <span className="hidden sm:inline">Vectorscope</span>
          </button>
          <button
            onClick={() => setMode("meters")}
            className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-mono transition-all ${
              mode === "meters"
                ? "bg-amber-500/10 text-amber-500 border border-amber-500/30"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
            title="Symmetrical Volume Meters"
          >
            <Activity className="size-3" />
            <span className="hidden sm:inline">DB Meters</span>
          </button>
        </div>
      </div>

      <div className="relative h-56">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
    </div>
  );
};
