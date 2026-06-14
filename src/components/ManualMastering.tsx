import React, { useState, useEffect, useRef } from "react";
import { AudioEngine } from "../lib/AudioEngine";
import { MasteringChainSettings, STANDARD_PRESETS, DEFAULT_SETTINGS, Preset, AudioAnalytics } from "../types";
import { AudioVisualizer } from "./AudioVisualizer";
import { 
  Play, Pause, Square, UploadCloud, ChevronRight, Sliders, Music, HelpCircle, 
  Settings, Download, Layers, Sparkles, RefreshCw, Volume2, ShieldCheck, Zap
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
      downloadLink.download = `${loadedBaseName}_Mastered.wav`;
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
          className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-250 ${
            isDragging 
              ? "border-amber-500 bg-amber-500/10 opacity-90 scale-98 shadow-[0_0_20px_rgba(245,158,11,0.2)]" 
              : "border-zinc-800 hover:border-zinc-700 bg-zinc-950/40 hover:bg-zinc-950/60"
          }`}
          id="music-dropzone"
        >
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileInputChange} 
            accept="audio/*" 
            className="hidden" 
          />
          {isLoadingFile ? (
            <div className="flex flex-col items-center space-y-4">
              <RefreshCw className="size-12 text-amber-500 animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-100 font-mono">STAGES // DECODING MULTI-CHANNEL BITSTREAM</p>
                <p className="text-xs text-zinc-400">Extracting floating point PCM buffer blocks into web context...</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-4">
              <div className="p-4 rounded-full bg-amber-500/10 stroke-amber-500 border border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.25)]">
                <UploadCloud className="size-8 text-amber-500" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-medium text-zinc-150 font-sans">Upload your unmastered audio mix</h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Drag and drop your audio mix (WAV, MP3, FLAC) or browse. Uncompressed CD-quality files are recommended for full saturation fidelity.
                </p>
                <p className="text-xs font-mono text-amber-500/80">ALL DIGITAL SIGNAL PROCESSING RUNS ENTIRELY LOCAL AND SECURE</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Monitor Display Column (Left side) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Visualizer Desk */}
            <AudioVisualizer engine={engine} isPlaying={isPlaying} />

            {/* Playback Transport Control Deck */}
            <div className="bg-[#0a0a0c] border border-zinc-800/80 rounded-xl p-5 shadow-2xl space-y-4">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                
                {/* File Label tag info */}
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                    <Music className="size-4 text-amber-500" />
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-mono text-zinc-100 font-bold truncate max-w-[200px] sm:max-w-xs" title={loadedFile?.name}>
                      {loadedFile?.name || "Loaded mix track"}
                    </p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      {loadedBuffer.sampleRate}Hz // {loadedBuffer.numberOfChannels}CH // {formatTime(duration)}
                    </p>
                  </div>
                </div>

                {/* Main Transport and Bypass */}
                <div className="flex items-center space-x-3 w-full md:w-auto justify-between sm:justify-start">
                  
                  {/* Play & Pause Transport buttons */}
                  <div className="flex items-center space-x-1 bg-zinc-950 p-1.5 rounded-lg border border-zinc-850">
                    {isPlaying ? (
                      <button 
                        onClick={handlePause}
                        className="p-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 transition-all cursor-pointer"
                        title="Pause playback"
                      >
                        <Pause className="size-4 fill-zinc-150 text-zinc-150" />
                      </button>
                    ) : (
                      <button 
                        onClick={handlePlay}
                        className="p-2 rounded-md bg-amber-500 hover:bg-amber-400 text-black font-extrabold transition-all shadow-md shadow-amber-950/20 cursor-pointer"
                        title="Resume playback"
                      >
                        <Play className="size-4 fill-black text-black" />
                      </button>
                    )}
                    <button 
                      onClick={handleStop}
                      className="p-2 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all cursor-pointer"
                      title="Stop & Reset playback"
                    >
                      <Square className="size-4 fill-zinc-500 text-zinc-500" />
                    </button>
                  </div>

                  {/* Gigantic A/B Bypass Action Toggle */}
                  <button 
                    onClick={toggleBypass}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-mono font-bold text-xs tracking-wider border transition-all cursor-pointer ${
                      isBypassed 
                        ? "bg-red-950/50 text-red-500 border-red-900 hover:bg-red-950" 
                        : "bg-amber-500/10 text-amber-500 border border-amber-500/30 hover:bg-amber-500/20"
                    }`}
                    id="bypass-master-switch"
                  >
                    <Zap className={`size-3.5 ${isBypassed ? "" : "fill-amber-500 text-amber-500 animate-pulse"}`} />
                    <span>{isBypassed ? "A: BYPASS DRY" : "B: MASTER WET"}</span>
                  </button>

                  {/* Hot reload swap file */}
                  <button
                    onClick={() => {
                      engine.stop();
                      setIsPlaying(false);
                      if (fileInputRef.current) fileInputRef.current.click();
                    }}
                    className="p-2.5 rounded-lg border border-zinc-850 bg-zinc-950 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
                    title="Load new track"
                  >
                    <RefreshCw className="size-4" />
                  </button>
                </div>
              </div>

              {/* Precise wave play timeline and timer */}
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

            {/* Audio DSP Modules grids */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Module 1: Parametric EQ Block */}
              <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl space-y-4">
                <div className="flex justify-between items-center border-b border-zinc-800/50 pb-2">
                  <div className="flex items-center space-x-2">
                    <Sliders className="size-4 text-amber-500" />
                    <span className="text-xs font-mono font-bold text-zinc-100 tracking-widest uppercase">
                      Equalizer Matrix
                    </span>
                  </div>
                  <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-500 font-mono px-1.5 py-0.5 rounded">
                    WARM-AIR CHAIN
                  </span>
                </div>

                <div className="space-y-4 text-left">
                  {/* Sub-bass Highpass rumble filter */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-400">Highpass Clean Trim</span>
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
                    <div className="flex justify-between text-[9px] font-mono text-zinc-500">
                      <span>20Hz (Mild)</span>
                      <span>55Hz (Aggressive)</span>
                    </div>
                  </div>

                  {/* Low Shelf Heat */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-400">Low Shelf Gain (100Hz)</span>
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
                    <div className="flex justify-between text-[9px] font-mono text-zinc-500">
                      <span>-6.0dB (Lean)</span>
                      <span>+6.0dB (Warm)</span>
                    </div>
                  </div>

                  {/* Mid Bell Notch/presence */}
                  <div className="space-y-3 p-3 bg-[#0c0c0e] rounded-lg border border-zinc-800">
                    <p className="text-[9px] font-mono text-amber-500 font-bold tracking-widest uppercase">Middle Bell Parametric</p>
                    
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-zinc-400">Center Freq</span>
                        <span className="text-zinc-200">{settings.midFreq} Hz</span>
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
                        <span className="text-zinc-400">EQ Bell Gain</span>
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
                        <span className="text-zinc-400">Bandwidth Q</span>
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
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-400">High Shelf / Air (12kHz)</span>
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
                    <div className="flex justify-between text-[9px] font-mono text-zinc-500">
                      <span>-4.0dB (Dark)</span>
                      <span>+6.0dB (Shining Air)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Module 2: Stereo & Dynamics Glue Block */}
              <div className="space-y-6">
                
                {/* Compressor Block */}
                <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl space-y-4">
                  <div className="flex justify-between items-center border-b border-zinc-800/50 pb-2">
                    <div className="flex items-center space-x-2">
                      <Layers className="size-4 text-amber-500" />
                      <span className="text-xs font-mono font-bold text-zinc-100 tracking-widest uppercase">
                        Dynamic Glue Compressor
                      </span>
                    </div>
                    <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-500 font-mono px-1.5 py-0.5 rounded">
                      VCA GLUE
                    </span>
                  </div>

                  <div className="space-y-4 text-left">
                    {/* Threshold */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-zinc-400">Threshold</span>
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
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-zinc-400">Gluer Ratio</span>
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

                    {/* Attack and Release */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-mono text-zinc-400 block">Attack (Seconds)</label>
                        <input 
                          type="number" 
                          min="0.005" 
                          max="0.2" 
                          step="0.005"
                          value={settings.compressorAttack}
                          onChange={(e) => handleKnobChange("compressorAttack", parseFloat(e.target.value))}
                          className="w-full bg-[#0c0c0e] border border-zinc-800 rounded font-mono text-xs px-2 py-1 text-zinc-100 text-center outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-mono text-zinc-400 block">Release (Seconds)</label>
                        <input 
                          type="number" 
                          min="0.05" 
                          max="0.5" 
                          step="0.01"
                          value={settings.compressorRelease}
                          onChange={(e) => handleKnobChange("compressorRelease", parseFloat(e.target.value))}
                          className="w-full bg-[#0c0c0e] border border-zinc-800 rounded font-mono text-xs px-2 py-1 text-zinc-100 text-center outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stereo Imaging Block */}
                <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl space-y-4">
                  <div className="flex justify-between items-center border-b border-zinc-800/50 pb-2">
                    <div className="flex items-center space-x-2">
                      <Volume2 className="size-4 text-amber-500" />
                      <span className="text-xs font-mono font-bold text-zinc-100 tracking-widest uppercase">
                        Stereo Mid/Side width
                      </span>
                    </div>
                    <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-500 font-mono px-1.5 py-0.5 rounded">
                      M/S FIELD
                    </span>
                  </div>

                  <div className="space-y-3 text-left">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-zinc-400">Panoramic Width multiplier</span>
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
                    <div className="flex justify-between text-[9px] font-mono text-zinc-500">
                      <span>60% (Mono tight)</span>
                      <span>100% (Neutral)</span>
                      <span>180% (Hyper Side)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Maximizer and brickwall limiter (Bottom span) */}
            <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl">
              <div className="flex justify-between items-center border-b border-zinc-800/50 pb-3 mb-4">
                <div className="flex items-center space-x-2">
                  <Zap className="size-4 text-amber-500" />
                  <span className="text-xs font-mono font-bold text-zinc-100 tracking-widest uppercase">
                    Maximizer Loudness & Peak Limiter
                  </span>
                </div>
                <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-500 font-mono px-1.5 py-0.5 rounded">
                  CD BRICKWALL CEILING
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                {/* Limiter Input Drive */}
                <div className="space-y-1.5">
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
                  <p className="text-[10px] font-mono text-zinc-500">
                    Boosts incoming RMS volume by driving the signal into the brickwall limiter threshold.
                  </p>
                </div>

                {/* Ceiling */}
                <div className="space-y-1.5">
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
            <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl text-left">
              <div className="flex justify-between items-center border-b border-zinc-800/50 pb-2 mb-3">
                <h3 className="text-xs font-mono font-bold tracking-widest text-amber-500">
                  MONITOR PRESETS
                </h3>
                {loadedBuffer && (
                  <button
                    onClick={() => {
                      const name = window.prompt("Enter a name to save this session project:");
                      if (name && onSaveProject) {
                        onSaveProject(name, settings);
                      }
                    }}
                    className="px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500 hover:text-black border border-amber-500/20 text-amber-500 font-mono font-bold text-[9px] uppercase tracking-wide transition-all cursor-pointer"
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
                        ? "bg-amber-500/10 border-amber-500 text-amber-500"
                        : "bg-[#0c0c0e] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                    }`}
                  >
                    <div>
                      <p className="font-bold">{p.name}</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-sans leading-tight">{p.description}</p>
                    </div>
                    {activePresetId === p.id && <Zap className="size-3 flex-shrink-0 fill-amber-500 text-amber-500 ml-2 animate-pulse" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Real Audio Raw Analytics metrics summary */}
            {loadedAnalytics && (
              <div className="bg-[#141417] border border-zinc-800/80 rounded-xl p-5 shadow-2xl text-left font-mono">
                <h3 className="text-xs font-bold tracking-widest text-[#f59e0b] border-b border-zinc-800/50 pb-2 mb-3 uppercase">
                  Raw Mix Diagnostic
                </h3>
                <div className="space-y-2.5 text-xs text-zinc-300">
                  <div className="flex justify-between">
                    <span>Acoustic Headroom:</span>
                    <span className="text-amber-500 font-bold">{loadedAnalytics.peak} dBFS</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Average RMS:</span>
                    <span className="text-zinc-400">{loadedAnalytics.rms} dBFS</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Dynamic Range:</span>
                    <span className="font-bold text-amber-500">
                      {loadedAnalytics.crestFactor} dB (Crest)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Stereo Phase:</span>
                    <span className="text-amber-500 font-bold">
                      {loadedAnalytics.stereoCorrelation >= 0 ? "+" : ""}{loadedAnalytics.stereoCorrelation} ({loadedAnalytics.stereoCorrelation > 0.4 ? "Optimal" : "Check Width"})
                    </span>
                  </div>
                  
                  {/* Frequency breakdown bars */}
                  <div className="pt-2 border-t border-zinc-800/50 space-y-2">
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest">Spectral Energy Division</p>
                    <div className="space-y-1.5 text-[10px]">
                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span>Low Bass (20-250Hz)</span>
                          <span>{(loadedAnalytics.bassEnergy * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-zinc-950 h-1 rounded-full overflow-hidden">
                          <div className="bg-amber-600 h-full" style={{ width: `${loadedAnalytics.bassEnergy * 100}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span>Mid range (250-4kHz)</span>
                          <span>{(loadedAnalytics.midEnergy * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-zinc-950 h-1 rounded-full overflow-hidden">
                          <div className="bg-amber-500 h-full" style={{ width: `${loadedAnalytics.midEnergy * 100}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span>Bright Air (4k-20kHz)</span>
                          <span>{(loadedAnalytics.trebleEnergy * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-zinc-950 h-1 rounded-full overflow-hidden">
                          <div className="bg-amber-300 h-full" style={{ width: `${loadedAnalytics.trebleEnergy * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Compilation Action Box */}
            <div className="bg-[#141417] border-2 border-amber-500/30 rounded-xl p-5 shadow-2xl text-left space-y-4">
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-zinc-100 font-mono uppercase tracking-wider flex items-center space-x-1.5">
                  <ShieldCheck className="size-4 shrink-0 text-amber-500" />
                  <span>Interactive render block</span>
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed font-sans">
                  Ready to download your finalized mastered track? Click below to compile the active mastering settings. 
                  This triggers high-speed offline digital processing and packages a lossless **CD-quality (16-bit 44.1kHz Stereo WAV)** directly onto your computer.
                </p>
              </div>

              {isExporting ? (
                <div className="space-y-2.5">
                  <div className="flex justify-between text-xs font-mono font-bold text-amber-500 animate-pulse">
                    <span>COMPILING BOUNCED WAV AUDIO BUFFER...</span>
                    <span>{exportProgress}%</span>
                  </div>
                  <div className="w-full bg-zinc-950 h-3 border border-zinc-800 rounded-full overflow-hidden p-0.5">
                    <div 
                      className="bg-gradient-to-r from-amber-600 via-[#fbbf24] to-[#fef08a] h-full rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-zinc-500 font-mono text-center font-bold">Do not close window // Rendering DSP matrix blocks</p>
                </div>
              ) : (
                <button
                  onClick={exportMasteredWav}
                  className="w-full flex items-center justify-center space-x-2 py-3 bg-amber-500 hover:bg-amber-400 border border-amber-400 text-black rounded-lg font-mono font-extrabold text-xs tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.3)] hover:shadow-[0_0_20px_rgba(245,158,11,0.55)] cursor-pointer transition-all active:scale-98"
                >
                  <Download className="size-4" />
                  <span>EXPORT MASTER WAV</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
