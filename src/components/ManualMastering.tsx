import React, { useState, useEffect, useRef } from "react";
import { AudioEngine } from "../lib/AudioEngine";
import { MasteringChainSettings, STANDARD_PRESETS, DEFAULT_SETTINGS, Preset, AudioAnalytics } from "../types";
import { AudioVisualizer } from "./AudioVisualizer";
import { EQResponseCurve } from "./EQResponseCurve";
import { WaveformScrubber } from "./WaveformScrubber";
import { 
  Play, Pause, Square, UploadCloud, ChevronRight, Sliders, Music, HelpCircle, 
  Settings, Download, Layers, Sparkles, RefreshCw, Volume2, ShieldCheck, Zap,
  X, CreditCard, Lock, Check
} from "lucide-react";

interface ManualMasteringProps {
  engine: AudioEngine;
  onTrackLoaded?: (buffer: AudioBuffer, file: File, analytics: AudioAnalytics) => void;
  onSaveProject?: (projectName: string, settings: any) => void;
  loadedBuffer: AudioBuffer | null;
  loadedFile: File | null;
  loadedAnalytics: AudioAnalytics | null;
}

export const ManualMastering: React.FC<ManualMasteringProps> = ({ 
  engine, 
  onTrackLoaded,
  onSaveProject,
  loadedBuffer, 
  loadedFile, 
  loadedAnalytics 
}) => {
  const [settings, setSettings] = useState<MasteringChainSettings>(DEFAULT_SETTINGS);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBypassed, setIsBypassed] = useState<boolean>(false);
  const [activePresetId, setActivePresetId] = useState<string>("flat");
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  
  // Progress states
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync state if buffer is already loaded from AI tab
  useEffect(() => {
    if (loadedBuffer) {
      setIsPlaying(engine.getPlaybackState());
      setIsBypassed(engine.getBypassedState());
    }
  }, [loadedBuffer]);

  // Handle live knob parameters update
  const handleKnobChange = (param: keyof MasteringChainSettings, value: number) => {
    const updated = { ...settings, [param]: value };
    setSettings(updated);
    engine.updateSettings(updated);
    
    // If a preset is manually altered, deselect the active preset highlight unless it correlates with flat
    if (activePresetId !== "custom") {
      setActivePresetId("custom");
    }
  };

  // Preset loading trigger
  const handleLoadPreset = (preset: Preset) => {
    setSettings(preset.settings);
    engine.updateSettings(preset.settings);
    setActivePresetId(preset.id);
  };

  // Playback handlers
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

  // Live timer tick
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

  // Listen to engine auto-playback-end
  useEffect(() => {
    engine.setOnPlaybackEnded(() => {
      setIsPlaying(false);
      setPlaybackTime(0);
    });
  }, [engine]);

  // File loading processor
  const processUploadedFile = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      alert("Invalid file format. Please upload an audio track.");
      return;
    }

    const maxSizeBytes = 50 * 1024 * 1024; // 50MB WAV/audio limit
    if (file.size > maxSizeBytes) {
      alert(`The selected file is ${(file.size / (1024 * 1024)).toFixed(1)}MB, which exceeds WavMaster's 50MB limit for online mastering. Please upload a WAV/audio file under 50MB, or connect with our team on WhatsApp/Email for custom mixing!`);
      return;
    }

    setIsLoadingFile(true);
    engine.stop();
    setIsPlaying(false);
    setPlaybackTime(0);

    try {
      const audioCtx = engine.initContext();
      const arrayBuffer = await file.arrayBuffer();
      
      // Decodes audio into high precision multi-channel Floating Point arrays
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      engine.setAudioBuffer(decodedBuffer);
      
      // Calculate immediate acoustic core metrics
      const analytics = AudioEngine.analyzeBuffer(decodedBuffer);

      if (onTrackLoaded) {
        onTrackLoaded(decodedBuffer, file, analytics);
      }
    } catch (err: any) {
      console.error("Master Audio decode error:", err);
      alert("Error parsing audio content: " + err.message);
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processUploadedFile(e.target.files[0]);
    }
  };

  // Drag and drop portal handlers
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

  // Massive master cross-fading bypass toggle
  const toggleBypass = () => {
    const isNextBypassed = !isBypassed;
    setIsBypassed(isNextBypassed);
    engine.setBypass(isNextBypassed);
  };

  // Export pipeline
  const exportMasteredWav = async () => {
    if (!loadedBuffer || isExporting) return;

    setIsExporting(true);
    setExportProgress(10);
    
    try {
      engine.pause();
      setIsPlaying(false);
      
      setExportProgress(30);
      // Run the complex offline block rendering Context task
      const masteredBuffer = await engine.renderMaster(loadedBuffer, settings);
      
      setExportProgress(70);
      // Encode standard uncompressed PCM WAV
      const wavBlob = AudioEngine.exportWAV(masteredBuffer);
      
      setExportProgress(95);

      // Trigger automatic browser download
      const downloadUrl = URL.createObjectURL(wavBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      const loadedBaseName = loadedFile ? loadedFile.name.substring(0, loadedFile.name.lastIndexOf('.')) : "track";
      downloadLink.download = `${loadedBaseName}_Manual_Mastered.wav`;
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

  // Multi-unit dynamic layouts
  const duration = loadedBuffer ? loadedBuffer.duration : 0;
  const currentPct = duration > 0 ? (playbackTime / duration) * 100 : 0;

  const formatTime = (time: number) => {
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    const ms = Math.floor((time % 1) * 100);
    return `${min.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6" id="manual-workspace-deck">
      {/* File Upload / Track Overview Portal */}
      {!loadedBuffer ? (
        <div 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative border border-dashed rounded-xl p-16 text-center cursor-pointer transition-all duration-300 overflow-hidden ${
            isDragging 
              ? "border-amber-500 bg-amber-500/10 shadow-[0_0_30px_rgba(245,158,11,0.15)] scale-[0.99]" 
              : "border-zinc-800 hover:border-zinc-750 bg-[#070709] hover:bg-[#09090b] shadow-2xl"
          }`}
          id="music-dropzone"
        >
          {/* Subtle Industrial Hardware Accents */}
          <div className="absolute top-3 left-4 text-[9px] font-mono text-zinc-650 tracking-widest uppercase select-none">SYSTEM // IN-PORT-A1</div>
          <div className="absolute top-3 right-4 flex items-center space-x-1.5 select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            <span className="text-[9px] font-mono text-amber-500/80 tracking-widest uppercase">STANDBY</span>
          </div>
          <div className="absolute bottom-3 left-4 text-[8px] font-mono text-zinc-600 select-none">CD-QUALITY DECK WR-200</div>
          <div className="absolute bottom-3 right-4 text-[8px] font-mono text-zinc-600 select-none">AUDIO CONTEXT COGNITIVE LINK</div>

          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileInputChange} 
            accept="audio/*" 
            className="hidden" 
          />
          {isLoadingFile ? (
            <div className="flex flex-col items-center space-y-6 py-4">
              <div className="relative">
                <RefreshCw className="size-12 text-amber-500 animate-spin" />
                <div className="absolute inset-0 rounded-full border border-amber-500/20 blur-sm animate-pulse" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-mono font-bold text-zinc-100 tracking-wider">STAGES // DECODING MULTI-CHANNEL BITSTREAM</p>
                <p className="text-xs text-zinc-400 font-sans max-w-xs mx-auto leading-relaxed">
                  Extracting floating point PCM buffer blocks and mapping real-time frequency channels...
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-5">
              <div className="p-5 rounded-full bg-amber-500/5 stroke-amber-500 border border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.08)] transition-all group-hover:scale-105">
                <UploadCloud className="size-8 text-amber-500" />
              </div>
              <div className="space-y-2 max-w-lg mx-auto">
                <h3 className="text-base font-display font-medium text-zinc-100 tracking-tight">Upload your unmastered audio mix</h3>
                <p className="text-xs text-zinc-450 leading-relaxed font-sans">
                  Drag and drop your audio mix (WAV, MP3, FLAC - up to 50MB) or browse. Lossless 16-bit or 24-bit PCM waves are strongly recommended for ideal analogue saturation fidelity.
                </p>
                <div className="pt-2">
                  <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded bg-emerald-500/5 border border-emerald-500/15 text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-wider">
                    <Check className="size-3 text-emerald-400" />
                    <span>MANUAL LAB &bull; 100% FREE UNLIMITED EXPORTS</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="loaded-state-layout">
          {/* Main Monitor Display Column (Left side) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Visualizer Desk with Industrial Frame */}
            <div className="relative group rounded-xl overflow-hidden border border-zinc-800 bg-[#040405] shadow-[0_15px_30px_rgba(0,0,0,0.6)]">
              <div className="absolute top-2.5 left-3 z-10 flex items-center space-x-1.5 text-[9px] font-mono text-zinc-500 uppercase tracking-widest bg-[#040405]/90 px-2 py-0.5 rounded border border-zinc-900 select-none">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span>DYNAMIC ACOUSTIC MONITOR</span>
              </div>
              <AudioVisualizer engine={engine} isPlaying={isPlaying} />
            </div>

            {/* Interactive Audio Waveform Scrubber */}
            <WaveformScrubber
              buffer={loadedBuffer}
              currentTime={playbackTime}
              duration={duration}
              onSeek={(pct) => {
                engine.seek(pct);
                setPlaybackTime(engine.getCurrentTime());
              }}
            />

            {/* Playback Transport Control Deck (Physical Master Console Feel with Reel-to-Reel) */}
            <div className="rack-mount rounded-xl p-6 shadow-2xl overflow-hidden border border-zinc-800 relative">
              {/* Rack Screws */}
              <div className="absolute top-2.5 left-2.5 rack-screw" />
              <div className="absolute top-2.5 right-2.5 rack-screw" />
              <div className="absolute bottom-2.5 left-2.5 rack-screw" />
              <div className="absolute bottom-2.5 right-2.5 rack-screw" />

              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-5 relative z-10">
                
                {/* File Label tag info & Analog Tape Reels */}
                <div className="flex items-center space-x-4">
                  {/* Reel to Reel Tape Animation */}
                  <div className="hidden sm:flex items-center space-x-2 bg-[#08080b] p-2 rounded-xl border border-zinc-800 shadow-inner">
                    {/* Left Reel */}
                    <div className="relative size-9 rounded-full bg-gradient-to-tr from-zinc-800 to-zinc-950 border border-zinc-700 flex items-center justify-center shadow">
                      <div className={`size-7 rounded-full border border-dashed border-amber-500/60 flex items-center justify-center ${isPlaying ? "animate-spin-slow" : ""}`}>
                        <div className="size-2 rounded-full bg-amber-500 shadow-[0_0_6px_#f59e0b]" />
                      </div>
                    </div>
                    {/* Tape path bar */}
                    <div className="w-4 h-0.5 bg-amber-600/40 relative">
                      <div className={`absolute top-0 bottom-0 w-1 bg-amber-400 ${isPlaying ? "animate-pulse" : ""}`} />
                    </div>
                    {/* Right Reel */}
                    <div className="relative size-9 rounded-full bg-gradient-to-tr from-zinc-800 to-zinc-950 border border-zinc-700 flex items-center justify-center shadow">
                      <div className={`size-7 rounded-full border border-dashed border-amber-500/60 flex items-center justify-center ${isPlaying ? "animate-spin-slow-reverse" : ""}`}>
                        <div className="size-2 rounded-full bg-amber-500 shadow-[0_0_6px_#f59e0b]" />
                      </div>
                    </div>
                  </div>

                  <div className="text-left font-mono">
                    <div className="flex items-center space-x-2">
                      <p className="text-xs font-bold text-zinc-100 truncate max-w-[180px] sm:max-w-xs" title={loadedFile?.name}>
                        {loadedFile?.name || "Loaded mix track"}
                      </p>
                      <span className={`inline-block size-2 rounded-full ${isPlaying ? "led-on-green" : "bg-zinc-700"}`} />
                    </div>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {loadedBuffer.sampleRate}Hz &bull; {loadedBuffer.numberOfChannels}CH 32-bit Float &bull; {formatTime(duration)}
                    </p>
                  </div>
                </div>

                {/* Main Transport and Bypass controls */}
                <div className="flex items-center space-x-3 w-full md:w-auto justify-between sm:justify-start">
                  
                  {/* Play & Pause Transport buttons */}
                  <div className="flex items-center space-x-1.5 bg-zinc-950 p-1.5 rounded-lg border border-zinc-850 shadow-inner">
                    {isPlaying ? (
                      <button 
                        onClick={handlePause}
                        className="p-2 rounded-md bg-zinc-800 hover:bg-zinc-750 text-zinc-200 transition-all cursor-pointer shadow-sm active:scale-95"
                        title="Pause playback"
                      >
                        <Pause className="size-4 fill-zinc-200 text-zinc-200" />
                      </button>
                    ) : (
                      <button 
                        onClick={handlePlay}
                        className="p-2 rounded-md bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-[#0c0c0e] font-extrabold transition-all shadow-[0_0_15px_rgba(245,158,11,0.3)] active:scale-95 cursor-pointer"
                        title="Resume playback"
                      >
                        <Play className="size-4 fill-black text-black" />
                      </button>
                    )}
                    <button 
                      onClick={handleStop}
                      className="p-2 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-all active:scale-95 cursor-pointer"
                      title="Stop & Reset playback"
                    >
                      <Square className="size-4 fill-zinc-500 text-zinc-500" />
                    </button>
                  </div>

                  {/* Gigantic A/B Bypass Action Toggle */}
                  <button 
                    onClick={toggleBypass}
                    className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg font-mono font-bold text-xs tracking-wider border transition-all cursor-pointer active:scale-98 ${
                      isBypassed 
                        ? "bg-red-950/20 text-red-500 border-red-900/60 hover:bg-red-950/40 shadow-[0_0_12px_rgba(239,68,68,0.2)]" 
                        : "bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 shadow-[0_0_15px_rgba(245,158,11,0.15)]"
                    }`}
                    id="bypass-master-switch"
                  >
                    <Zap className={`size-3.5 ${isBypassed ? "" : "fill-amber-400 text-amber-400 animate-pulse"}`} />
                    <span>{isBypassed ? "COMPARE DRY" : "A/B PROCESS"}</span>
                  </button>

                  {/* Hot reload swap file */}
                  <button
                    onClick={() => {
                      engine.stop();
                      setIsPlaying(false);
                      if (fileInputRef.current) fileInputRef.current.click();
                    }}
                    className="p-2.5 rounded-lg border border-zinc-850 bg-zinc-950 text-zinc-400 hover:text-zinc-150 hover:bg-zinc-900 transition-all cursor-pointer"
                    title="Load new track"
                  >
                    <RefreshCw className="size-4" />
                  </button>
                </div>
              </div>

              {/* Precise wave play timeline and timer (Tactile slider bar) */}
              <div className="space-y-2 mt-5 relative z-10">
                <div className="flex justify-between items-center text-[10px] font-mono text-zinc-500 select-none">
                  <span className="bg-zinc-950 px-2 py-0.5 rounded border border-zinc-900 tracking-wider text-amber-400 font-bold">{formatTime(playbackTime)}</span>
                  <span className="bg-zinc-950 px-2 py-0.5 rounded border border-zinc-900 tracking-wider text-zinc-500">{formatTime(duration)}</span>
                </div>
                <div className="relative flex items-center h-2.5 group">
                  <input 
                    type="range"
                    min="0"
                    max="100"
                    step="0.05"
                    value={currentPct}
                    onChange={handleSeek}
                    className="w-full h-1.5 bg-zinc-950 group-hover:h-2 rounded-lg appearance-none cursor-pointer accent-[#f59e0b] transition-all outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Audio DSP Modules grids */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Module 1: Parametric EQ Block (Surgical Equalizer Matrix) */}
              <div className="rack-mount rounded-xl p-5 shadow-2xl space-y-5 flex flex-col justify-between border border-zinc-800/90 relative">
                <div className="absolute top-2 right-2 rack-screw" />
                <div className="absolute bottom-2 right-2 rack-screw" />
                <div className="flex justify-between items-center border-b border-zinc-900 pb-3">
                  <div className="flex items-center space-x-2">
                    <Sliders className="size-4 text-amber-500" />
                    <span className="text-xs font-mono font-bold text-zinc-100 tracking-wider uppercase">
                      Equalizer Matrix
                    </span>
                  </div>
                  <span className="text-[9px] bg-amber-500/5 border border-amber-500/15 text-amber-500/80 font-mono px-2 py-0.5 rounded uppercase tracking-wider font-semibold">
                    WARM-AIR CHAIN
                  </span>
                </div>

                {/* Realtime Interactive EQ Response Curve Canvas */}
                <EQResponseCurve
                  settings={{
                    lowCutFreq: settings.highpassCutoff,
                    bassGain: settings.lowShelfGain,
                    presenceGain: settings.midGain,
                    airGain: settings.highShelfGain,
                  } as any}
                />

                <div className="space-y-4/5 text-left">
                  {/* Sub-bass Highpass rumble filter */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-450">Highpass Cut (Low Rumble)</span>
                      <span className="text-amber-500 font-bold">{settings.highpassCutoff} Hz</span>
                    </div>
                    <input 
                      type="range" 
                      min="20" 
                      max="55" 
                      value={settings.highpassCutoff}
                      onChange={(e) => handleKnobChange("highpassCutoff", parseInt(e.target.value))}
                      className="w-full accent-[#f59e0b]"
                    />
                    <div className="flex justify-between text-[9px] font-mono text-zinc-600">
                      <span>20Hz (Subsonic)</span>
                      <span>55Hz (Surgical cut)</span>
                    </div>
                  </div>

                  {/* Low Shelf Heat */}
                  <div className="space-y-1.5 pt-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-450">Low Shelf Gain (100Hz warmth)</span>
                      <span className={`font-bold ${settings.lowShelfGain >= 0 ? "text-amber-500" : "text-amber-600"}`}>
                        {settings.lowShelfGain >= 0 ? "+" : ""}{settings.lowShelfGain.toFixed(1)} dB
                      </span>
                    </div>
                    <input 
                      type="range" 
                      min="-6.0" 
                      max="6.0" 
                      step="0.1"
                      value={settings.lowShelfGain}
                      onChange={(e) => handleKnobChange("lowShelfGain", parseFloat(e.target.value))}
                      className="w-full accent-[#f59e0b]"
                    />
                    <div className="flex justify-between text-[9px] font-mono text-zinc-600">
                      <span>-6.0dB (Lean clean)</span>
                      <span>+6.0dB (Solid weight)</span>
                    </div>
                  </div>

                  {/* Mid Bell Notch/presence */}
                  <div className="space-y-3 p-3.5 bg-[#040405] rounded-xl border border-zinc-900/80 mt-1">
                    <div className="flex justify-between items-center">
                      <p className="text-[9px] font-mono text-amber-500/80 font-bold tracking-widest uppercase">Middle Bell Parametric</p>
                      <span className="text-[8px] font-mono text-zinc-600 uppercase">Parametric Bell v1</span>
                    </div>
                    
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-zinc-450 text-[11px]">Center Frequency</span>
                        <span className="text-zinc-300 font-semibold">{settings.midFreq} Hz</span>
                      </div>
                      <input 
                        type="range" 
                        min="500" 
                        max="3000" 
                        step="50"
                        value={settings.midFreq}
                        onChange={(e) => handleKnobChange("midFreq", parseInt(e.target.value))}
                        className="w-full h-1 accent-[#f59e0b]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-zinc-450 text-[11px]">EQ Bell Gain</span>
                        <span className={`font-bold ${settings.midGain >= 0 ? "text-amber-500" : "text-amber-600"}`}>
                          {settings.midGain >= 0 ? "+" : ""}{settings.midGain.toFixed(1)} dB
                        </span>
                      </div>
                      <input 
                        type="range" 
                        min="-4.0" 
                        max="4.0" 
                        step="0.1"
                        value={settings.midGain}
                        onChange={(e) => handleKnobChange("midGain", parseFloat(e.target.value))}
                        className="w-full h-1 accent-[#f59e0b]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-zinc-450 text-[11px]">Bandwidth (Q)</span>
                        <span className="text-zinc-300">{settings.midQ.toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0.4" 
                        max="3.0" 
                        step="0.1"
                        value={settings.midQ}
                        onChange={(e) => handleKnobChange("midQ", parseFloat(e.target.value))}
                        className="w-full h-1 accent-[#f59e0b]"
                      />
                    </div>
                  </div>

                  {/* High Shelf Air Sparkle */}
                  <div className="space-y-1.5 pt-3">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-450">High Shelf Air (12kHz boost)</span>
                      <span className={`font-bold ${settings.highShelfGain >= 0 ? "text-amber-500" : "text-amber-600"}`}>
                        {settings.highShelfGain >= 0 ? "+" : ""}{settings.highShelfGain.toFixed(1)} dB
                      </span>
                    </div>
                    <input 
                      type="range" 
                      min="-4.0" 
                      max="6.0" 
                      step="0.1"
                      value={settings.highShelfGain}
                      onChange={(e) => handleKnobChange("highShelfGain", parseFloat(e.target.value))}
                      className="w-full accent-[#f59e0b]"
                    />
                    <div className="flex justify-between text-[9px] font-mono text-zinc-600">
                      <span>-4.0dB (Vintage dark)</span>
                      <span>+6.0dB (Infinite Air)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Module 2: Stereo & Dynamics Glue Block */}
              <div className="space-y-6 flex flex-col justify-between">
                
                {/* Compressor Block (VCA Dynamics Glue) */}
                <div className="bg-[#070709] border border-zinc-800 rounded-xl p-5 shadow-2xl space-y-4 flex-grow">
                  <div className="flex justify-between items-center border-b border-zinc-900 pb-3">
                    <div className="flex items-center space-x-2">
                      <Layers className="size-4 text-amber-500" />
                      <span className="text-xs font-mono font-bold text-zinc-100 tracking-wider uppercase">
                        Dynamics Glue Compressor
                      </span>
                    </div>
                    <span className="text-[9px] bg-amber-500/5 border border-amber-500/15 text-amber-500/80 font-mono px-2 py-0.5 rounded uppercase tracking-wider font-semibold">
                      SSL GLUE
                    </span>
                  </div>

                  <div className="space-y-4 text-left">
                    {/* Threshold */}
                    <div className="space-y-1.5 font-mono">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-450">Threshold</span>
                        <span className="text-amber-500 font-bold">{settings.compressorThreshold.toFixed(1)} dB</span>
                      </div>
                      <input 
                        type="range" 
                        min="-40.0" 
                        max="-8.0" 
                        step="0.5"
                        value={settings.compressorThreshold}
                        onChange={(e) => handleKnobChange("compressorThreshold", parseFloat(e.target.value))}
                        className="w-full accent-[#f59e0b]"
                      />
                    </div>

                    {/* Compression Ratio */}
                    <div className="space-y-1.5 font-mono">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-450">Ratio</span>
                        <span className="text-zinc-200 font-bold">{settings.compressorRatio.toFixed(1)}:1</span>
                      </div>
                      <input 
                        type="range" 
                        min="1.3" 
                        max="5.0" 
                        step="0.1"
                        value={settings.compressorRatio}
                        onChange={(e) => handleKnobChange("compressorRatio", parseFloat(e.target.value))}
                        className="w-full accent-[#f59e0b]"
                      />
                    </div>

                    {/* Attack and Release (Tactile mini inputs) */}
                    <div className="grid grid-cols-2 gap-4 pt-1.5">
                      <div className="space-y-1 text-left">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase font-semibold">Attack (s)</span>
                        <input 
                          type="number" 
                          min="0.005" 
                          max="0.2" 
                          step="0.005"
                          value={settings.compressorAttack}
                          onChange={(e) => handleKnobChange("compressorAttack", parseFloat(e.target.value))}
                          className="w-full bg-[#040405] border border-zinc-850 rounded-lg font-mono text-xs px-2.5 py-1.5 text-amber-500 text-center outline-none focus:border-amber-500/50"
                        />
                      </div>
                      <div className="space-y-1 text-left">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase font-semibold">Release (s)</span>
                        <input 
                          type="number" 
                          min="0.05" 
                          max="0.5" 
                          step="0.01"
                          value={settings.compressorRelease}
                          onChange={(e) => handleKnobChange("compressorRelease", parseFloat(e.target.value))}
                          className="w-full bg-[#040405] border border-zinc-850 rounded-lg font-mono text-xs px-2.5 py-1.5 text-amber-500 text-center outline-none focus:border-amber-500/50"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stereo Imaging Block (M/S Widener Faceplate) */}
                <div className="bg-[#070709] border border-zinc-800 rounded-xl p-5 shadow-2xl space-y-4">
                  <div className="flex justify-between items-center border-b border-zinc-900 pb-3">
                    <div className="flex items-center space-x-2">
                      <Volume2 className="size-4 text-amber-500" />
                      <span className="text-xs font-mono font-bold text-zinc-100 tracking-wider uppercase">
                        Stereo Mid/Side width
                      </span>
                    </div>
                    <span className="text-[9px] bg-amber-500/5 border border-amber-500/15 text-amber-500/80 font-mono px-2 py-0.5 rounded uppercase tracking-wider font-semibold">
                      M/S FIELD
                    </span>
                  </div>

                  <div className="space-y-3.5 text-left">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-450">Panoramic Side Width</span>
                      <span className="text-amber-500 font-bold">{(settings.stereoWidth * 100).toFixed(0)}%</span>
                    </div>
                    <input 
                      type="range" 
                      min="0.6" 
                      max="1.8" 
                      step="0.05"
                      value={settings.stereoWidth}
                      onChange={(e) => handleKnobChange("stereoWidth", parseFloat(e.target.value))}
                      className="w-full accent-[#f59e0b]"
                    />
                    <div className="flex justify-between text-[9px] font-mono text-zinc-650">
                      <span>60% (Mono center)</span>
                      <span>100% (Neutral)</span>
                      <span>180% (Hyper field)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Maximizer and brickwall limiter (Full span Master Limiter Deck) */}
            <div className="bg-[#070709] border border-zinc-800 rounded-xl p-6 shadow-2xl">
              <div className="flex justify-between items-center border-b border-zinc-900 pb-3 mb-5">
                <div className="flex items-center space-x-2">
                  <Zap className="size-4 text-amber-500" />
                  <span className="text-xs font-mono font-bold text-zinc-100 tracking-wider uppercase">
                    Maximizer Loudness & Peak Limiter
                  </span>
                </div>
                <span className="text-[9px] bg-amber-500/5 border border-amber-500/15 text-amber-500/80 font-mono px-2 py-0.5 rounded uppercase tracking-wider font-semibold">
                  CD BRICKWALL CEILING
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                {/* Limiter Input Drive */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-zinc-400">Louder Boost Gain (Drive)</span>
                    <span className="text-amber-500 font-bold">+{settings.limiterInputGain.toFixed(1)} dB</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.0" 
                    max="10.0" 
                    step="0.1"
                    value={settings.limiterInputGain}
                    onChange={(e) => handleKnobChange("limiterInputGain", parseFloat(e.target.value))}
                    className="w-full accent-[#f59e0b]"
                  />
                  <p className="text-[10px] font-mono text-zinc-550 leading-relaxed pt-1 select-none">
                    Determines general LUFS target volume by pushing signals into secure offline peak compression.
                  </p>
                </div>

                {/* Ceiling */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-zinc-400">Peak Brickwall Ceiling</span>
                    <span className="text-amber-500 font-bold">{settings.limiterCeiling.toFixed(2)} dB</span>
                  </div>
                  <input 
                    type="range" 
                    min="-1.5" 
                    max="-0.1" 
                    step="0.05"
                    value={settings.limiterCeiling}
                    onChange={(e) => handleKnobChange("limiterCeiling", parseFloat(e.target.value))}
                    className="w-full accent-[#f59e0b]"
                  />
                  <p className="text-[10px] font-mono text-zinc-500">
                    Defines strict maximum clipping boundary to prevent digital inter-sample distortion.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Preset Rack, Analyzer Report & Export Panel (Right side) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Quick Presets Rack */}
            <div className="bg-[#070709] border border-zinc-805 rounded-xl p-5 shadow-2xl text-left">
              <div className="flex justify-between items-center border-b border-zinc-900 pb-3 mb-4">
                <h3 className="text-xs font-mono font-bold tracking-wider text-amber-500 uppercase">
                  Console Monitor Presets
                </h3>
                {loadedBuffer && (
                  <button
                    onClick={() => {
                      const name = window.prompt("Enter a name to save this session project:");
                      if (name && onSaveProject) {
                        onSaveProject(name, settings);
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-amber-500/10 hover:bg-amber-500 hover:text-[#0c0c0e] border border-amber-500/20 text-amber-500 font-mono font-bold text-[9px] uppercase tracking-wider transition-all cursor-pointer active:scale-95"
                  >
                    Save Session
                  </button>
                )}
              </div>
              
              <div className="space-y-2">
                {STANDARD_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleLoadPreset(p)}
                    className={`w-full text-left p-3 rounded-lg border text-xs font-mono transition-all flex justify-between items-center cursor-pointer ${
                      activePresetId === p.id
                        ? "bg-amber-500/5 border-amber-500/40 text-amber-500"
                        : "bg-[#040405] border-zinc-850 text-zinc-400 hover:border-zinc-750 hover:text-zinc-150"
                    }`}
                  >
                    <div>
                      <p className="font-bold text-zinc-200">{p.name}</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-sans leading-relaxed">{p.description}</p>
                    </div>
                    {activePresetId === p.id && <Zap className="size-3 flex-shrink-0 fill-amber-500 text-amber-500 ml-2 animate-pulse" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Real Audio Raw Analytics metrics summary */}
            {loadedAnalytics && (
              <div className="bg-[#070709] border border-zinc-800 rounded-xl p-5 shadow-2xl text-left font-mono">
                <div className="flex justify-between items-center border-b border-zinc-900 pb-3 mb-4">
                  <h3 className="text-xs font-bold tracking-wider text-[#f59e0b] uppercase">
                    Raw Mix Diagnostic
                  </h3>
                  <span className="text-[8px] text-zinc-550 uppercase">Active Probe</span>
                </div>
                <div className="space-y-2.5 text-xs text-zinc-350">
                  <div className="flex justify-between">
                    <span className="text-zinc-450">Acoustic Headroom:</span>
                    <span className="text-amber-500 font-bold">{loadedAnalytics.peak} dBFS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-450">Average RMS power:</span>
                    <span className="text-zinc-400">{loadedAnalytics.rms} dBFS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-450">Dynamic Crest Factor:</span>
                    <span className="font-bold text-amber-500">
                      {loadedAnalytics.crestFactor} dB (Crest)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-450">Stereo Phase Corr:</span>
                    <span className="text-amber-500 font-bold">
                      {loadedAnalytics.stereoCorrelation >= 0 ? "+" : ""}{loadedAnalytics.stereoCorrelation} ({loadedAnalytics.stereoCorrelation > 0.4 ? "Optimal" : "Check Width"})
                    </span>
                  </div>
                  
                  {/* Frequency breakdown bars */}
                  <div className="pt-3.5 border-t border-zinc-900 space-y-2.5">
                    <p className="text-[10px] text-zinc-550 uppercase tracking-widest font-bold">Spectral Energy Division</p>
                    <div className="space-y-2.5 text-[10.5px]">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-zinc-400">Low Bass (20-250Hz)</span>
                          <span className="text-zinc-300">{(loadedAnalytics.bassEnergy * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-[#040405] h-1.5 rounded-full overflow-hidden border border-zinc-900">
                          <div className="bg-amber-600 h-full rounded-full" style={{ width: `${loadedAnalytics.bassEnergy * 100}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-zinc-400">Mid range (250-4kHz)</span>
                          <span className="text-zinc-300">{(loadedAnalytics.midEnergy * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-[#040405] h-1.5 rounded-full overflow-hidden border border-zinc-900">
                          <div className="bg-amber-500 h-full rounded-full" style={{ width: `${loadedAnalytics.midEnergy * 100}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-zinc-400">Bright Air (4k-20kHz)</span>
                          <span className="text-zinc-300">{(loadedAnalytics.trebleEnergy * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-[#040405] h-1.5 rounded-full overflow-hidden border border-zinc-900">
                          <div className="bg-amber-400 h-full rounded-full" style={{ width: `${loadedAnalytics.trebleEnergy * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Compilation Action Box */}
            <div className="bg-[#070709] border border-amber-500/20 rounded-xl p-5 shadow-2xl text-left space-y-4">
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-zinc-100 font-mono uppercase tracking-wider flex items-center space-x-1.5">
                  <ShieldCheck className="size-4 shrink-0 text-amber-500" />
                  <span>DSP Mixdown Compiling</span>
                </h4>
                <p className="text-[11px] text-zinc-450 leading-relaxed font-sans mt-1">
                  Compile the current rack settings. This executes real-time digital processes and packages a lossless **CD-quality (16-bit 44.1kHz Stereo WAV)** on completion.
                </p>
              </div>

              {isExporting ? (
                <div className="space-y-2.5">
                  <div className="flex justify-between text-xs font-mono font-bold text-amber-500 animate-pulse">
                    <span>BOUNCING MASTER WAV BUFFERS...</span>
                    <span>{exportProgress}%</span>
                  </div>
                  <div className="w-full bg-[#040405] h-3 border border-zinc-850 rounded-full overflow-hidden p-0.5">
                    <div 
                      className="bg-gradient-to-r from-amber-600 via-[#fbbf24] to-[#fef08a] h-full rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <p className="text-[9px] text-zinc-550 font-mono text-center select-none">Do not close window &bull; Re-synthesizing transient nodes</p>
                </div>
              ) : (
                <div className="space-y-4 pt-1">
                  <div className="bg-emerald-500/5 border border-emerald-500/15 rounded-lg p-3.5 text-left font-mono">
                    <p className="text-xs text-emerald-400 flex items-center justify-between font-bold">
                      <span className="tracking-wide">MANUAL LAB LICENSE:</span>
                      <span className="text-sm font-black">₹0 (FREE)</span>
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-1.5 leading-relaxed font-sans">
                      Web-side offline processing is completely free of charge. Experience precise analogue saturation, EQ and limiting controls with unlimited high-res WAV exports.
                    </p>
                  </div>
                  <button
                    onClick={() => exportMasteredWav()}
                    className="w-full flex items-center justify-center space-x-2 py-3 bg-amber-500 hover:bg-amber-400 border border-amber-400 text-black rounded-lg font-mono font-extrabold text-xs tracking-wider shadow-[0_0_15px_rgba(245,158,11,0.25)] hover:shadow-[0_0_20px_rgba(245,158,11,0.45)] cursor-pointer transition-all active:scale-97"
                  >
                    <Download className="size-4" />
                    <span>EXPORT FREE MASTER WAV</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
