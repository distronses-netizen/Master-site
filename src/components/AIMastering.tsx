import React, { useState, useEffect, useRef } from "react";
import { AudioEngine } from "../lib/AudioEngine";
import { MasteringChainSettings, AudioAnalytics, AIResponse, MasteringStyle } from "../types";
import { AudioVisualizer } from "./AudioVisualizer";
import { 
  Sparkles, Play, Pause, Square, Music, UploadCloud, RefreshCw, 
  HelpCircle, CheckCircle, ArrowRight, BookOpen, Download, AlertCircle, Zap
} from "lucide-react";

interface AIMasteringProps {
  engine: AudioEngine;
  onTrackLoaded?: (buffer: AudioBuffer, file: File, analytics: AudioAnalytics) => void;
  loadedBuffer: AudioBuffer | null;
  loadedFile: File | null;
  loadedAnalytics: AudioAnalytics | null;
}

export const AIMastering: React.FC<AIMasteringProps> = ({
  engine,
  onTrackLoaded,
  loadedBuffer,
  loadedFile,
  loadedAnalytics
}) => {
  const [style, setStyle] = useState<MasteringStyle>("warm_punch");
  const [genre, setGenre] = useState<string>("Electronic");
  const [isBypassed, setIsBypassed] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // AI Pipeline States
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisStep, setAnalysisStep] = useState<string>("");
  const [aiResponse, setAiResponse] = useState<AIResponse | null>(null);
  
  // Export States
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (loadedBuffer) {
      setIsPlaying(engine.getPlaybackState());
      setIsBypassed(engine.getBypassedState());
    }
  }, [loadedBuffer]);

  // Sync auto-ended signals
  useEffect(() => {
    engine.setOnPlaybackEnded(() => {
      setIsPlaying(false);
      setPlaybackTime(0);
    });
  }, [engine]);

  // Synchronize timer clock ticks
  useEffect(() => {
    if (isPlaying) {
      timerRef.current = window.setInterval(() => {
        setPlaybackTime(engine.getCurrentTime());
      }, 250);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, engine]);

  // Transport controllers
  const handlePlay = () => {
    if (!loadedBuffer) return;
    try {
      engine.initContext();
      engine.play();
      setIsPlaying(true);
    } catch (err: any) {
      console.error("Audio playback startup error:", err);
      alert("Audio context activation blocked by your browser. Please click/interact with the page first or make sure audio settings are enabled.");
    }
  };

  const handlePause = () => {
    engine.pause();
    setIsPlaying(false);
  };

  const handleStop = () => {
    engine.stop();
    setIsPlaying(false);
    setPlaybackTime(0);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!loadedBuffer) return;
    const pct = parseFloat(e.target.value) / 100;
    engine.seek(pct);
    setPlaybackTime(engine.getCurrentTime());
  };

  const toggleBypass = () => {
    const nextBypass = !isBypassed;
    setIsBypassed(nextBypass);
    engine.setBypass(nextBypass);
  };

  // Upload handlers
  const processUploadedFile = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      alert("Please upload a valid audio mix file.");
      return;
    }

    engine.stop();
    setIsPlaying(false);
    setPlaybackTime(0);
    setAiResponse(null);

    try {
      const audioCtx = engine.initContext();
      const arrayBuffer = await file.arrayBuffer();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      engine.setAudioBuffer(decodedBuffer);
      
      const analytics = AudioEngine.analyzeBuffer(decodedBuffer);

      if (onTrackLoaded) {
        onTrackLoaded(decodedBuffer, file, analytics);
      }
    } catch (err: any) {
      console.error("Master Audio decode error:", err);
      alert("Error decoding file: " + err.message);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processUploadedFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processUploadedFile(e.dataTransfer.files[0]);
    }
  };

  // Engage calculations on Gemini
  const calculatedAIMaster = async () => {
    if (!loadedBuffer || !loadedAnalytics || isAnalyzing) return;
    setIsAnalyzing(true);
    setAiResponse(null);

    // Progressive workflow timeline descriptions
    const steps = [
      "Profiling raw spectral energy distribution...",
      "Measuring transient dynamic ranges & crest ratios...",
      "Evaluating stereo field phase angles...",
      "Summoning Gemini audio models...",
      "Engaging brickwall limiting safety checks..."
    ];

    let stepIndex = 0;
    setAnalysisStep(steps[0]);

    const stepInterval = setInterval(() => {
      stepIndex++;
      if (stepIndex < steps.length) {
        setAnalysisStep(steps[stepIndex]);
      }
    }, 1100);

    try {
      const response = await fetch("/api/ai-master", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          style,
          genre,
          filename: loadedFile?.name || "Uploaded Mix",
          analysis: loadedAnalytics
        })
      });

      if (!response.ok) {
        throw new Error("Target API server rejected processing request.");
      }

      const responseData: AIResponse = await response.json();
      
      clearInterval(stepInterval);
      setAnalysisStep("Mastering completed successfully!");

      setTimeout(() => {
        setAiResponse(responseData);
        // Load the calculated AI settings into the audio engine!
        engine.updateSettings(responseData);
        setIsBypassed(false);
        engine.setBypass(false); // Enable the master processing right away!
        setIsAnalyzing(false);
      }, 500);

    } catch (error: any) {
      clearInterval(stepInterval);
      console.error("Failing AI computation:", error);
      alert("AI Master generation failed: " + error.message);
      setIsAnalyzing(false);
    }
  };

  // Export MASTERED WAV
  const handleExportWav = async () => {
    if (!loadedBuffer || isExporting || !aiResponse) return;
    setIsExporting(true);
    setExportProgress(10);
    
    try {
      engine.pause();
      setIsPlaying(false);
      
      setExportProgress(35);
      const masteredBuffer = await engine.renderMaster(loadedBuffer, aiResponse);
      
      setExportProgress(75);
      const wavBlob = AudioEngine.exportWAV(masteredBuffer);
      
      setExportProgress(95);
      const downloadUrl = URL.createObjectURL(wavBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      const loadedBaseName = loadedFile ? loadedFile.name.substring(0, loadedFile.name.lastIndexOf('.')) : "ai_track";
      downloadLink.download = `${loadedBaseName}_AIMastered_${style}.wav`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      URL.revokeObjectURL(downloadUrl);
      
      setExportProgress(100);
      setTimeout(() => setIsExporting(false), 500);
    } catch (err: any) {
      console.error("Render compilation failure:", err);
      alert("Master Compilation failed: " + err.message);
      setIsExporting(false);
    }
  };

  const duration = loadedBuffer ? loadedBuffer.duration : 0;
  const currentPct = duration > 0 ? (playbackTime / duration) * 100 : 0;

  const formatTime = (time: number) => {
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    const ms = Math.floor((time % 1) * 100);
    return `${min.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6 text-left">
      {!loadedBuffer ? (
        <div 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-250 ${
            isDragging 
              ? "border-amber-500 bg-amber-500/10 opacity-90 scale-98 shadow-[0_0_20px_rgba(245,158,11,0.2)]" 
              : "border-zinc-800 hover:border-zinc-700 bg-zinc-950/40 hover:bg-zinc-950/60"
          }`}
        >
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileInputChange} 
            accept="audio/*" 
            className="hidden" 
          />
          <div className="flex flex-col items-center space-y-4">
            <div className="p-4 rounded-full bg-amber-500/10 stroke-amber-500 border border-amber-500/30 text-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.25)]">
              <Sparkles className="size-8 text-amber-500 animate-pulse" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-medium text-zinc-100 font-sans">Analyze your mix with AI</h3>
              <p className="text-sm text-zinc-400 max-w-sm mx-auto">
                Upload your raw mix track, configure your desired targets, and leverage cloud acoustic models to calculate specialized DSP profiles automatically.
              </p>
              <p className="text-xs font-mono text-amber-500">LOGARITHMIC FREQUENCY SCAN & DYNAMIC TRANSITION POLISHING</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main workspace section */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Audio Visualization section */}
            <AudioVisualizer engine={engine} isPlaying={isPlaying} />

            {/* Transport Console Deck */}
            <div className="bg-[#0a0a0c] border border-zinc-800/80 rounded-xl p-5 shadow-2xl space-y-4">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                
                {/* Active song metadata */}
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                    <Music className="size-4 text-amber-500" />
                  </div>
                  <div>
                    <p className="text-xs font-mono text-zinc-100 font-bold truncate max-w-[200px] sm:max-w-xs" title={loadedFile?.name}>
                      {loadedFile?.name}
                    </p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      {loadedBuffer.sampleRate}Hz // {loadedBuffer.numberOfChannels}CH Stereo // {genre} Vibe
                    </p>
                  </div>
                </div>

                {/* Main transport block */}
                <div className="flex items-center space-x-3 w-full md:w-auto justify-between sm:justify-start">
                  
                  {/* Play & Pause Transport buttons */}
                  <div className="flex items-center space-x-1 bg-zinc-950 p-1.5 rounded-lg border border-zinc-850">
                    {isPlaying ? (
                      <button 
                        onClick={handlePause}
                        className="p-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 transition-all cursor-pointer"
                      >
                        <Pause className="size-4 fill-zinc-100 text-zinc-100" />
                      </button>
                    ) : (
                      <button 
                        onClick={handlePlay}
                        className="p-2 rounded-md bg-amber-500 hover:bg-amber-400 text-black font-extrabold transition-all cursor-pointer"
                      >
                        <Play className="size-4 fill-black text-black" />
                      </button>
                    )}
                    <button 
                      onClick={handleStop}
                      className="p-2 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
                      title="Stop playback"
                    >
                      <Square className="size-4 fill-zinc-500 text-zinc-500" />
                    </button>
                  </div>

                  {aiResponse && (
                    <button 
                      onClick={toggleBypass}
                      className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-mono font-bold text-xs tracking-wider border transition cursor-pointer ${
                        isBypassed 
                          ? "bg-red-950/50 text-red-500 border-red-900" 
                          : "bg-amber-500/10 text-amber-500 border border-amber-500/30 hover:bg-amber-500/20"
                      }`}
                    >
                      <Sparkles className={`size-3.5 ${isBypassed ? "" : "fill-amber-500 text-amber-500 animate-spin"}`} />
                      <span>{isBypassed ? "A: BYPASS MIX" : "B: AI MASTERED"}</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      engine.stop();
                      setIsPlaying(false);
                      if (fileInputRef.current) fileInputRef.current.click();
                    }}
                    className="p-2.5 rounded-lg border border-zinc-850 bg-zinc-950 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
                    title="Upload different file"
                  >
                    <RefreshCw className="size-4" />
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileInputChange} 
                      accept="audio/*" 
                      className="hidden" 
                    />
                  </button>
                </div>
              </div>

              {/* Timeline seek bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[10px] font-mono text-zinc-500">
                  <span>{formatTime(playbackTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
                <div className="flex items-center space-x-2 h-2 group">
                  <input 
                    type="range"
                    min="0"
                    max="100"
                    step="0.05"
                    value={currentPct}
                    onChange={handleSeek}
                    className="w-full h-1 bg-zinc-900 hover:h-1.5 rounded-lg appearance-none cursor-pointer accent-[#f59e0b] transition outline-none"
                  />
                </div>
              </div>
            </div>

            {/* AI Mastering Setup & Options Console */}
            <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl space-y-6">
              <div className="border-b border-zinc-800/50 pb-3 flex items-center space-x-2">
                <Sparkles className="size-4 text-amber-500" />
                <span className="text-xs font-mono font-bold text-zinc-100 tracking-widest uppercase">
                  Acoustic Design Target Setup
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Select Target Vibe */}
                <div className="space-y-4">
                  <label className="text-xs font-mono font-bold text-zinc-400 block uppercase">
                    Select Mastering Profile
                  </label>
                  <div className="space-y-2">
                    <button
                      onClick={() => setStyle("warm_punch")}
                      className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                        style === "warm_punch"
                          ? "bg-amber-500/10 border-amber-500 text-amber-500"
                          : "bg-[#0c0c0e] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                      }`}
                    >
                      <p className="text-xs font-bold font-mono uppercase tracking-wide">Warm & Punchy Analog</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-sans">
                        Prioritizes warm low-end weight, controls dynamic harshness, and applies transient tape glue. Ideal for Rock, hiphop, acoustic.
                      </p>
                    </button>

                    <button
                      onClick={() => setStyle("modern_loud")}
                      className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                        style === "modern_loud"
                          ? "bg-amber-500/10 border-amber-500 text-amber-500"
                          : "bg-[#0c0c0e] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                      }`}
                    >
                      <p className="text-xs font-bold font-mono uppercase tracking-wide">Modern Aggressive Loud</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-sans">
                        Drives aggressive commercial saturation and high air brilliance with fast attack dynamics and limiter boosts. Ideal for Pop, EDM, Dance.
                      </p>
                    </button>

                    <button
                      onClick={() => setStyle("air_clarity")}
                      className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                        style === "air_clarity"
                          ? "bg-amber-500/10 border-amber-500 text-amber-500"
                          : "bg-[#0c0c0e] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                      }`}
                    >
                      <p className="text-xs font-bold font-mono uppercase tracking-wide">Crystalline Audiophile Air</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-sans">
                        Emphasizes broad side stereo fields, soft knee compression, and premium top end shine. Ideal for Jazz, Classical, Ambient.
                      </p>
                    </button>

                    <button
                      onClick={() => setStyle("dynamic_streaming")}
                      className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                        style === "dynamic_streaming"
                          ? "bg-amber-500/10 border-amber-500 text-amber-500"
                          : "bg-[#0c0c0e] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                      }`}
                    >
                      <p className="text-xs font-bold font-mono uppercase tracking-wide">Streaming Balanced Compliant</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-sans">
                        Targets standard -14 LUFS volume with a safe limiter ceiling (-1.0dB) to satisfy platform transcoders. Ideal for streaming releases & speech.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Genre descriptor metadata */}
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-zinc-400 block uppercase">
                      Identify Sonic Genre
                    </label>
                    <input 
                      type="text" 
                      value={genre} 
                      onChange={(e) => setGenre(e.target.value)}
                      placeholder="e.g., Progressive Tech House, Indie Folk"
                      className="w-full bg-[#0c0c0e] border border-zinc-800 rounded-lg p-3 text-xs text-zinc-100 font-mono outline-none focus:border-amber-500 focus:shadow-[0_0_10px_rgba(245,158,11,0.2)] transition-all"
                    />
                    <p className="text-[10px] text-zinc-500">
                      Providing specific genre styles equips Gemini with context to formulate appropriate reference spectral targets.
                    </p>
                  </div>

                  {/* Engage mastering trigger block */}
                  <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/15 text-xs space-y-3">
                    <div className="flex items-start space-x-2.5">
                      <Zap className="size-4 shrink-0 text-amber-500 mt-0.5" />
                      <p className="text-zinc-400 font-sans leading-relaxed">
                        Gemini will interpret your track's headroom, dynamics, and phase compatibility, then construct an optimal mastering blueprint for real-time play.
                      </p>
                    </div>

                    {isAnalyzing ? (
                      <div className="bg-[#0c0c0e] p-3.5 rounded-lg border border-amber-500/30 text-center space-y-3">
                        <div className="flex items-center justify-center space-x-2 text-amber-500 font-mono font-bold animate-pulse">
                          <RefreshCw className="size-4 animate-spin text-amber-500" />
                          <span>ANALYST ENGAGED</span>
                        </div>
                        <p className="text-[10px] text-zinc-400 font-mono italic">
                          &ldquo;{analysisStep}&rdquo;
                        </p>
                      </div>
                    ) : (
                      <button
                        onClick={calculatedAIMaster}
                        className="w-full flex items-center justify-center space-x-2 py-3 bg-amber-500 hover:bg-amber-400 border border-amber-400 text-black rounded-lg font-mono font-extrabold tracking-widest text-xs shadow-lg shadow-amber-950/40 cursor-pointer transition active:scale-98"
                      >
                        <Sparkles className="size-4 fill-black text-black" />
                        <span>CALCULATE AI MASTER CURVE</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* AI Resulting Side Panel (EQ & Compression metrics + Engineering markdown text comments) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* If AI Master has not been run yet, show basic upload metrics check */}
            {!aiResponse ? (
              <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl text-center space-y-4">
                <HelpCircle className="size-10 text-zinc-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-mono font-bold text-zinc-400 uppercase">Master Blueprint Pending</p>
                  <p className="text-[11px] text-zinc-500">
                    Once you click &ldquo;Calculate AI Master Curve&rdquo;, the generated parametric EQ coefficients and gluer configurations will pop up here.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* AI Engineering report panel */}
                <div className="bg-[#141417] border border-amber-500/20 rounded-xl p-5 shadow-2xl text-left space-y-4 relative overflow-hidden">
                  <div className="absolute -top-10 -right-10 bg-amber-500/10 size-24 rounded-full blur-xl" />
                  
                  <div className="border-b border-zinc-800/50 pb-2 flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-amber-500 tracking-widest uppercase flex items-center space-x-1.5">
                      <BookOpen className="size-3.5 text-amber-500" />
                      <span>COGNITIVE MASTER REPORT</span>
                    </span>
                    {aiResponse.isDemo && (
                      <span className="text-[8px] border border-amber-500 bg-amber-950/60 text-amber-500 px-1.5 rounded uppercase font-mono">
                        DEMO HEURISTICS
                      </span>
                    )}
                  </div>

                  <div className="prose prose-invert bg-[#0c0c0e] p-4 border border-zinc-800 rounded-lg text-xs tracking-wide leading-relaxed text-zinc-300 font-sans max-h-56 overflow-y-auto">
                    {aiResponse.warning && (
                      <div className="flex items-start space-x-2 px-2.5 py-2 rounded border border-amber-500/30 bg-amber-500/5 text-amber-500 font-mono text-[9px] mb-3 leading-normal">
                        <AlertCircle className="size-3 shrink-0 mt-0.5" />
                        <span>{aiResponse.warning}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-line leading-relaxed">{aiResponse.engineerComments}</p>
                  </div>

                  {/* Calculated DSP Parameters Summary List */}
                  <div className="space-y-2 text-xs font-mono border-t border-zinc-850 pt-3">
                    <p className="text-[10px] text-amber-500 uppercase font-bold tracking-wider mb-2">Calculated Chain metrics</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-zinc-400 bg-zinc-950/80 p-2.5 rounded-lg border border-zinc-850">
                      <div>Low Cut: <span className="text-zinc-100">{aiResponse.highpassCutoff}Hz</span></div>
                      <div>Stereo Width: <span className="text-amber-500">{((aiResponse.stereoWidth ?? 1) * 100).toFixed(0)}%</span></div>
                      <div>Bass Gain: <span className="text-zinc-100">+{aiResponse.lowShelfGain.toFixed(1)}dB</span></div>
                      <div>High Air Gain: <span className="text-zinc-100">+{aiResponse.highShelfGain.toFixed(1)}dB</span></div>
                      <div>Mid Bell Gain: <span className="text-zinc-100">{aiResponse.midGain.toFixed(1)}dB</span></div>
                      <div>Comp Ratio: <span className="text-amber-500">{aiResponse.compressorRatio.toFixed(1)}:1</span></div>
                      <div>Comp Thresh: <span className="text-amber-500">{aiResponse.compressorThreshold.toFixed(1)}dB</span></div>
                      <div>Limiter Drive: <span className="text-amber-500">+{aiResponse.limiterInputGain.toFixed(1)}dB</span></div>
                    </div>
                  </div>
                </div>

                {/* Compilation action panel */}
                <div className="bg-[#141417] border-2 border-amber-500/30 rounded-xl p-5 shadow-2xl text-left space-y-4">
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-bold text-zinc-100 font-mono uppercase tracking-wider flex items-center space-x-1.5">
                      <Sparkles className="size-3.5 fill-amber-500 text-amber-500" />
                      <span>BOUNCE FINISHED AI MASTER</span>
                    </h4>
                    <p className="text-[11px] text-zinc-400 leading-normal">
                      Satisfied with the AI diagnostic master? Burn it directly into a high fidelity **lossless (16-bit 44.1kHz WAV)** stereo file offline inside your browser.
                    </p>
                  </div>

                  {isExporting ? (
                    <div className="space-y-2.5">
                      <div className="flex justify-between text-[11px] font-mono font-bold text-amber-500 animate-pulse">
                        <span>RENDERING HIGH-RES CD WAV...</span>
                        <span>{exportProgress}%</span>
                      </div>
                      <div className="w-full bg-zinc-950 h-3 border border-zinc-800 rounded-full overflow-hidden p-0.5">
                        <div 
                          className="bg-gradient-to-r from-amber-600 via-[#fbbf24] to-[#fef08a] h-full rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                          style={{ width: `${exportProgress}%` }}
                        />
                      </div>
                      <p className="text-[9px] text-center text-zinc-500 font-mono">Bouncing DSP pipeline calculations</p>
                    </div>
                  ) : (
                    <button
                      onClick={handleExportWav}
                      className="w-full flex items-center justify-center space-x-2 py-3 bg-amber-500 hover:bg-amber-400 border border-amber-400 text-black rounded-lg font-mono font-extrabold text-xs tracking-widest cursor-pointer transition-all active:scale-98 shadow-[0_0_15px_rgba(245,158,11,0.3)] hover:shadow-[0_0_20px_rgba(245,158,11,0.55)]"
                    >
                      <Download className="size-4" />
                      <span>EXPORT FINAL MASTER WAV</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
