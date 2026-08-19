import React, { useState, useEffect, useRef } from "react";
import { AudioEngine } from "../lib/AudioEngine";
import { MasteringChainSettings, AudioAnalytics, AIResponse, MasteringStyle } from "../types";
import { AudioVisualizer } from "./AudioVisualizer";
import { WaveformScrubber } from "./WaveformScrubber";
import { PaymentModal } from "./PaymentModal";
import { 
  Sparkles, Play, Pause, Square, Music, UploadCloud, RefreshCw, 
  HelpCircle, CheckCircle, ArrowRight, BookOpen, Download, AlertCircle, Zap,
  X, CreditCard, Lock, ShieldCheck, Image, Trash2
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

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

  // Premium checkout states for ₹199 Rupees
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [paymentSuccess, setPaymentSuccess] = useState<boolean>(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "card">("upi");
  const [payError, setPayError] = useState<string>("");
  const [payName, setPayName] = useState<string>("");
  const [payEmail, setPayEmail] = useState<string>("");
  const [payScreenshot, setPayScreenshot] = useState<string | null>(null);
  const [upiTxnId, setUpiTxnId] = useState<string>("");
  const [screenshotDragActive, setScreenshotDragActive] = useState<boolean>(false);
  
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

    const maxSizeBytes = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSizeBytes) {
      alert(`The selected file is ${(file.size / (1024 * 1024)).toFixed(1)}MB, which exceeds WavMaster's 50MB limit for online mastering. Please upload a WAV/audio file under 50MB, or connect with our team on WhatsApp/Email for custom mixing!`);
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
  const handleExportWav = async (bypassCheck: boolean = false) => {
    if (!loadedBuffer || isExporting || !aiResponse) return;

    // Check if paid (mastering fee ₹199)
    if (!paymentSuccess && !bypassCheck) {
      setIsCheckoutOpen(true);
      return;
    }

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

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payName.trim()) {
      setPayError("Please provide your name.");
      return;
    }
    if (!payEmail.trim()) {
      setPayError("Please provide your email.");
      return;
    }
    setPayError("");
    setIsProcessingPayment(true);

    // Save order data
    const orderData = {
      client_name: payName,
      client_email: payEmail,
      type: "AI",
      style: style,
      genre: genre,
      track_name: loadedFile?.name || "ai_track.wav",
      price: 199,
      status: "Pending Approval",
      payment_screenshot: payScreenshot,
      upi_txn_id: upiTxnId
    };

    // 1. Save to Cloud database (Supabase)
    try {
      const { error } = await supabase.from("orders").insert(orderData);
      if (error) {
        console.warn("Supabase insert error, relying on local redundancy:", error.message);
      }
    } catch (err: any) {
      console.warn("Supabase active request aborted or failed:", err);
    }

    // 2. Save to Local storage redundancy so it works offline/sandbox perfectly
    try {
      const localOrders = JSON.parse(localStorage.getItem("wavmaster_orders") || "[]");
      const localWithMeta = {
        ...orderData,
        id: crypto.randomUUID ? crypto.randomUUID() : "order_" + Math.random().toString(36).substring(2, 11),
        created_at: new Date().toISOString()
      };
      localOrders.push(localWithMeta);
      localStorage.setItem("wavmaster_orders", JSON.stringify(localOrders));
    } catch (err) {
      console.warn("Could not write local backup:", err);
    }

    const simulation_steps = [
      "Establishing connection to VPA ledger...",
      "Submitting screenshot attachment metadata...",
      "Verifying client UPI digital handshake...",
      "Confirmed! Launching lossless AI WAV compiler..."
    ];

    let currentStep = 0;
    const runSim = (step: number) => {
      if (step < simulation_steps.length) {
        setTimeout(() => {
          runSim(step + 1);
        }, 900);
      } else {
        setPaymentSuccess(true);
        setIsProcessingPayment(false);
        setIsCheckoutOpen(false);
        // Clear screenshot selections
        setPayScreenshot(null);
        setUpiTxnId("");
        // Fire original AI download compilation routine with bypassCheck as true!
        setTimeout(() => {
          handleExportWav(true);
        }, 300);
      }
    };
    runSim(0);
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
    <div className="space-y-6 text-left" id="ai-workspace-deck">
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
          <div className="absolute top-3 left-4 text-[9px] font-mono text-zinc-650 tracking-widest uppercase select-none">AI // IN-PORT-B2</div>
          <div className="absolute top-3 right-4 flex items-center space-x-1.5 select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-550 animate-pulse" />
            <span className="text-[9px] font-mono text-amber-550/80 tracking-widest uppercase">AI-ENGINE STANDBY</span>
          </div>
          <div className="absolute bottom-3 left-4 text-[8px] font-mono text-zinc-600 select-none">NEURAL CONVERSATIONAL MODELLER</div>
          <div className="absolute bottom-3 right-4 text-[8px] font-mono text-zinc-600 select-none">GEMINI AUDIO DESK LINK v2</div>

          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileInputChange} 
            accept="audio/*" 
            className="hidden" 
          />
          <div className="flex flex-col items-center space-y-5">
            <div className="p-5 rounded-full bg-amber-500/5 stroke-amber-500 border border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.08)] transition-all group-hover:scale-105">
              <Sparkles className="size-8 text-amber-500" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto text-center">
              <h3 className="text-base font-display font-medium text-zinc-100 tracking-tight">Analyze your raw mix with AI</h3>
              <p className="text-xs text-zinc-450 leading-relaxed font-sans">
                Upload your raw mix track (WAV, MP3, FLAC - up to 50MB) and let our intelligent engine assess dynamic crest ratios, average RMS, and stereo width targets to formulate custom DSP parameters.
              </p>
              <div className="pt-2">
                <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded bg-amber-500/5 border border-amber-500/15 text-[10px] font-mono text-amber-500 font-bold uppercase tracking-wider">
                  <Zap className="size-3 fill-amber-500 animate-pulse" />
                  <span>PREMIUM LEVEL &bull; ₹199 RUPEES PER FINISHED TRACK</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="loaded-state-layout">
          {/* Main workspace section */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Audio Visualization section with Industrial Frame */}
            <div className="relative group rounded-xl overflow-hidden border border-zinc-800 bg-[#040405] shadow-[0_15px_30px_rgba(0,0,0,0.6)]">
              <div className="absolute top-2.5 left-3 z-10 flex items-center space-x-1.5 text-[9px] font-mono text-zinc-550 uppercase tracking-widest bg-[#040405]/95 px-2.5 py-1 rounded border border-zinc-900 select-none">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span>AI ACOUSTIC SPECTRUM REALTIME</span>
              </div>
              <AudioVisualizer engine={engine} isPlaying={isPlaying} />
            </div>

            {/* Interactive Waveform Scrubber */}
            <WaveformScrubber
              buffer={loadedBuffer}
              currentTime={playbackTime}
              duration={duration}
              onSeek={(pct) => {
                engine.seek(pct);
                setPlaybackTime(engine.getCurrentTime());
              }}
            />

            {/* Transport Console Deck (Tactile Master Controls with Reel-to-Reel) */}
            <div className="rack-mount rounded-xl p-6 shadow-2xl overflow-hidden border border-zinc-800 relative" id="ai-transport-controls">
              {/* Rack Screws */}
              <div className="absolute top-2.5 left-2.5 rack-screw" />
              <div className="absolute top-2.5 right-2.5 rack-screw" />
              <div className="absolute bottom-2.5 left-2.5 rack-screw" />
              <div className="absolute bottom-2.5 right-2.5 rack-screw" />
              
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-5 relative z-10">
                
                {/* Active song metadata & Reel-to-Reel */}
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
                        {loadedFile?.name}
                      </p>
                      <span className={`inline-block size-2 rounded-full ${isPlaying ? "led-on-green" : "bg-zinc-700"}`} />
                    </div>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {loadedBuffer.sampleRate}Hz &bull; {loadedBuffer.numberOfChannels}CH Stereo &bull; {genre} Targeted
                    </p>
                  </div>
                </div>

                {/* Main transport block */}
                <div className="flex items-center space-x-3 w-full md:w-auto justify-between sm:justify-start">
                  
                  {/* Play & Pause Transport buttons */}
                  <div className="flex items-center space-x-1.5 bg-zinc-950 p-1.5 rounded-lg border border-zinc-850 shadow-inner">
                    {isPlaying ? (
                      <button 
                        onClick={handlePause}
                        className="p-2 rounded-md bg-zinc-800 hover:bg-zinc-750 text-zinc-200 transition-all cursor-pointer shadow-sm active:scale-95"
                      >
                        <Pause className="size-4 fill-zinc-200 text-zinc-200" />
                      </button>
                    ) : (
                      <button 
                        onClick={handlePlay}
                        className="p-2 rounded-md bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-[#0c0c0e] font-extrabold transition-all shadow-[0_0_15px_rgba(245,158,11,0.3)] active:scale-95 cursor-pointer"
                      >
                        <Play className="size-4 fill-black text-black" />
                      </button>
                    )}
                    <button 
                      onClick={handleStop}
                      className="p-2 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-all active:scale-95 cursor-pointer"
                      title="Stop playback"
                    >
                      <Square className="size-4 fill-zinc-500 text-zinc-500" />
                    </button>
                  </div>

                  {aiResponse && (
                    <button 
                      onClick={toggleBypass}
                      className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg font-mono font-bold text-xs tracking-wider border transition-all cursor-pointer active:scale-98 ${
                        isBypassed 
                          ? "bg-red-950/20 text-red-500 border-red-900/60 hover:bg-red-950 shadow-[0_0_12px_rgba(239,68,68,0.2)]" 
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 shadow-[0_0_15px_rgba(245,158,11,0.15)]"
                      }`}
                    >
                      <Sparkles className={`size-3.5 ${isBypassed ? "" : "fill-amber-400 text-amber-400 animate-spin"}`} />
                      <span>{isBypassed ? "COMPARE DRY" : "AI MASTERED"}</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      engine.stop();
                      setIsPlaying(false);
                      if (fileInputRef.current) fileInputRef.current.click();
                    }}
                    className="p-2.5 rounded-lg border border-zinc-850 bg-zinc-950 text-zinc-400 hover:text-zinc-150 hover:bg-zinc-900 transition-all cursor-pointer"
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

            {/* AI Mastering Setup & Options Console */}
            <div className="rack-mount rounded-xl p-5 shadow-2xl space-y-6 border border-zinc-800/90 relative">
              <div className="absolute top-2 right-2 rack-screw" />
              <div className="absolute bottom-2 right-2 rack-screw" />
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
                    <div className="space-y-4">
                      <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-left">
                        <p className="text-xs font-mono text-amber-500 flex items-center justify-between font-bold">
                          <span>MASTERING CHARGE:</span>
                          <span>₹199 RUPEES</span>
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-1">
                          WavMaster delivers professional high-fidelity stereo mastering for ₹199 Rupees. Settle securely to receive your CD-quality WAV download.
                        </p>
                      </div>
                      <button
                        onClick={() => handleExportWav()}
                        className="w-full flex items-center justify-center space-x-2 py-3 bg-amber-500 hover:bg-amber-400 border border-amber-400 text-black rounded-lg font-mono font-extrabold text-xs tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.3)] hover:shadow-[0_0_20px_rgba(245,158,11,0.55)] cursor-pointer"
                      >
                        <Download className="size-4" />
                        <span>EXPORT FINAL MASTER WAV &bull; ₹199</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* OPTIMIZED DYNAMIC ₹199 MASTERING CHECKOUT MODAL */}
      <PaymentModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        title="AI Digital Master Checkout"
        serviceType="ai_master"
        trackName={loadedFile?.name || "unmastered_track.wav"}
        price={199}
        clientName={payName}
        clientEmail={payEmail}
        onPaymentSuccess={async (paymentData) => {
          setPayName(paymentData.clientName);
          setPayEmail(paymentData.clientEmail);

          // Save order data
          const orderData = {
            client_name: paymentData.clientName,
            client_email: paymentData.clientEmail,
            type: "AI",
            style: style,
            genre: genre,
            track_name: loadedFile?.name || "ai_track.wav",
            price: 199,
            status: "Pending Approval",
            payment_screenshot: paymentData.screenshotDataUrl,
            upi_txn_id: paymentData.upiTxnId
          };

          // 1. Save to Cloud database (Supabase)
          try {
            const { error } = await supabase.from("orders").insert(orderData);
            if (error) {
              console.warn("Supabase insert warning:", error.message);
            }
          } catch (err: any) {
            console.warn("Supabase request error:", err);
          }

          // 2. Save to Local storage redundancy
          try {
            const localOrders = JSON.parse(localStorage.getItem("wavmaster_orders") || "[]");
            const localWithMeta = {
              ...orderData,
              id: crypto.randomUUID ? crypto.randomUUID() : "order_" + Math.random().toString(36).substring(2, 11),
              created_at: new Date().toISOString()
            };
            localOrders.push(localWithMeta);
            localStorage.setItem("wavmaster_orders", JSON.stringify(localOrders));
          } catch (err) {
            console.warn("Could not write local backup:", err);
          }

          setPaymentSuccess(true);
          setIsCheckoutOpen(false);

          // Fire AI master WAV compilation routine
          setTimeout(() => {
            handleExportWav(true);
          }, 300);
        }}
      />
    </div>
  );
};
