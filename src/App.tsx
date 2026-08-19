import { useState, useRef, useEffect } from "react";
import { AudioEngine } from "./lib/AudioEngine";
import { DEFAULT_SETTINGS, AudioAnalytics } from "./types";
import { ManualMastering } from "./components/ManualMastering";
import { AIMastering } from "./components/AIMastering";
import { ProfessionalDesk } from "./components/ProfessionalDesk";
import { AdminPanel } from "./components/AdminPanel";
import { supabase } from "./lib/supabaseClient";
import { 
  Sparkles, Sliders, HelpCircle, Server,
  GitBranch, Music, Lock, Palette, Sun, Moon, Flame, Zap
} from "lucide-react";

export type ThemeMode = "dark" | "warm" | "oled" | "light";

export default function App() {
  const [activeTab, setActiveTab] = useState<"manual" | "ai" | "pro">("manual");
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  
  // Dynamic Studio Theme Switcher
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("wavmaster_theme") as ThemeMode;
    return saved && ["dark", "warm", "oled", "light"].includes(saved) ? saved : "dark";
  });

  // Apply data-theme attribute on document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("wavmaster_theme", theme);
  }, [theme]);

  // Shared persistent session assets
  const [loadedBuffer, setLoadedBuffer] = useState<AudioBuffer | null>(null);
  const [loadedFile, setLoadedFile] = useState<File | null>(null);
  const [loadedAnalytics, setLoadedAnalytics] = useState<AudioAnalytics | null>(null);
  const [engineStatus, setEngineStatus] = useState<string>("OFFLINE");

  // Supabase Cloud Storage States
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [cloudTracks, setCloudTracks] = useState<any[]>([]);
  const [cloudProjects, setCloudProjects] = useState<any[]>([]);

  // Keep AudioEngine persistent across re-mount cycles
  const engineRef = useRef<AudioEngine>(null!);
  if (!engineRef.current) {
    engineRef.current = new AudioEngine(DEFAULT_SETTINGS);
  }

  // Periodic safety check to report context sample rates
  useEffect(() => {
    const checkCtx = setInterval(() => {
      if (engineRef.current && engineRef.current.ctx) {
        setEngineStatus(`${engineRef.current.ctx.state.toUpperCase()} (${engineRef.current.ctx.sampleRate}Hz)`);
      }
    }, 1000);
    return () => clearInterval(checkCtx);
  }, []);

  // Global keyboard shortcut (Ctrl+Shift+A or Alt+A) to open hidden admin panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") || (e.altKey && e.key.toLowerCase() === "a")) {
        e.preventDefault();
        setIsAdminOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Fetch Supabase files list on mount
  useEffect(() => {
    fetchSupabaseFileList();
    fetchSupabaseProjects();
  }, []);

  const fetchSupabaseProjects = async () => {
    try {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      
      if (!error && data) {
        setCloudProjects(data);
      }
    } catch (err) {
      console.warn("Could not fetch projects:", err);
    }
  };

  const fetchSupabaseFileList = async () => {
    try {
      const { data, error } = await supabase.storage
        .from("audio-tracks")
        .list("", { limit: 50, sortBy: { column: "created_at", order: "desc" } });

      if (!error && data) {
        const publicTracks = data
          .filter(file => file.name !== ".emptyFolderPlaceholder")
          .map(file => {
            const { data: urlData } = supabase.storage
              .from("audio-tracks")
              .getPublicUrl(file.name);

            return {
              name: file.name,
              id: file.id,
              created_at: file.created_at,
              url: urlData.publicUrl,
              size: file.metadata?.size || 0
            };
          });
        setCloudTracks(publicTracks);
      }
    } catch (err) {
      console.warn("Supabase fetch list warning:", err);
    }
  };

  const uploadTrackToSupabase = async (file: File) => {
    setIsUploading(true);
    setUploadStatus("Syncing audio to Wave.Cloud...");
    try {
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const fileName = `${Date.now()}_${sanitizedName}`;

      const { error: uploadError } = await supabase.storage
        .from("audio-tracks")
        .upload(fileName, file, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      setUploadStatus("Cloud synced successfully!");
      setTimeout(() => setUploadStatus(""), 4000);
      await fetchSupabaseFileList();
      return fileName;
    } catch (err: any) {
      console.error("Supabase Storage Upload Error:", err);
      setUploadStatus(`Upload failed: ${err.message || err}`);
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveProject = async (projectName: string, settings: any) => {
    if (!loadedFile) {
      alert("Load a track first before saving a project.");
      return;
    }
    
    setIsUploading(true);
    setUploadStatus("Saving project configuration...");
    try {
      let url = "";
      let uploadedFileName = loadedFile.name;
      
      const existingCloudTrack = cloudTracks.find(t => t.name.includes(loadedFile.name) || loadedFile.name.includes(t.name.split('_').pop()!));
      
      if (existingCloudTrack) {
        url = existingCloudTrack.url;
        uploadedFileName = existingCloudTrack.name;
      } else {
        const fileUploadName = await uploadTrackToSupabase(loadedFile);
        if (!fileUploadName) throw new Error("Could not upload track for project");
        uploadedFileName = fileUploadName;
        const { data: urlData } = supabase.storage.from("audio-tracks").getPublicUrl(fileUploadName);
        url = urlData.publicUrl;
      }

      const { error } = await supabase.from("projects").insert({
        name: projectName,
        track_name: uploadedFileName,
        track_url: url,
        settings: settings
      });

      if (error) throw error;
      
      setUploadStatus("Project saved successfully!");
      setTimeout(() => setUploadStatus(""), 4000);
      await fetchSupabaseProjects();

    } catch (err: any) {
      console.error("Project save error:", err);
      setUploadStatus(`Save Project Failed: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Central tracking callback
  const handleTrackLoaded = (buffer: AudioBuffer, file: File, analytics: AudioAnalytics, skipCloudUpload?: boolean) => {
    setLoadedBuffer(buffer);
    setLoadedFile(file);
    setLoadedAnalytics(analytics);

    if (!skipCloudUpload) {
      uploadTrackToSupabase(file);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#050506] text-zinc-300 font-sans transition-colors duration-200">
      
      {/* Main Studio Navigation Header */}
      <header className="border-b border-zinc-800/60 bg-[#0a0a0c] backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col md:flex-row justify-between items-center gap-3">
          
          {/* Brand Logo & Tagline */}
          <div className="flex items-center space-x-3 text-left">
            <div>
              <h1 className="text-base font-display font-black tracking-widest text-zinc-100 uppercase flex items-center space-x-1.5">
                <span>Wav</span>
                <span className="text-amber-500">Master</span>
              </h1>
              <p className="text-[9px] font-mono text-zinc-500 tracking-wider">
                BY WAVORA LIVE &bull; AUDIO STUDIO
              </p>
            </div>
          </div>

          {/* Simple Clean Navigation Tabs */}
          <div className="flex bg-zinc-900/60 p-1 rounded-xl border border-zinc-800/80">
            <button
              id="header-tab-manual"
              onClick={() => setActiveTab("manual")}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold tracking-wider transition-all cursor-pointer ${
                activeTab === "manual"
                  ? "bg-amber-500/15 text-amber-500 border border-amber-500/30 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-100 border border-transparent"
              }`}
            >
              <Sliders className="size-3.5" />
              <span>MANUAL LAB</span>
            </button>
            
            <button
              id="header-tab-ai"
              onClick={() => setActiveTab("ai")}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold tracking-wider transition-all cursor-pointer ${
                activeTab === "ai"
                  ? "bg-amber-500/15 text-amber-500 border border-amber-500/30 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-100 border border-transparent"
              }`}
            >
              <Sparkles className="size-3.5" />
              <span>AI NEURAL ENGINE</span>
            </button>

            <button
              id="header-tab-pro"
              onClick={() => setActiveTab("pro")}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold tracking-wider transition-all cursor-pointer ${
                activeTab === "pro"
                  ? "bg-amber-500/15 text-amber-500 border border-amber-500/30 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-100 border border-transparent"
              }`}
            >
              <Music className="size-3.5" />
              <span>PRO DESK</span>
            </button>
          </div>

          {/* Theme Selector Option */}
          <div className="flex items-center space-x-2">
            <div className="flex items-center bg-zinc-950 p-1 rounded-lg border border-zinc-800 text-[11px] font-mono">
              <span className="text-zinc-500 px-2 flex items-center space-x-1">
                <Palette className="size-3 text-amber-500" />
                <span className="hidden sm:inline">THEME:</span>
              </span>
              
              <button
                onClick={() => setTheme("dark")}
                className={`px-2 py-1 rounded transition-all cursor-pointer flex items-center space-x-1 ${
                  theme === "dark" 
                    ? "bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
                title="Dark Obsidian Studio Theme"
              >
                <Moon className="size-3" />
                <span>Dark</span>
              </button>

              <button
                onClick={() => setTheme("warm")}
                className={`px-2 py-1 rounded transition-all cursor-pointer flex items-center space-x-1 ${
                  theme === "warm" 
                    ? "bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
                title="Analog Vintage Warm Theme"
              >
                <Flame className="size-3 text-amber-500" />
                <span>Warm</span>
              </button>

              <button
                onClick={() => setTheme("oled")}
                className={`px-2 py-1 rounded transition-all cursor-pointer flex items-center space-x-1 ${
                  theme === "oled" 
                    ? "bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
                title="Midnight Pure OLED Dark Theme"
              >
                <Zap className="size-3 text-cyan-400" />
                <span>OLED</span>
              </button>

              <button
                onClick={() => setTheme("light")}
                className={`px-2 py-1 rounded transition-all cursor-pointer flex items-center space-x-1 ${
                  theme === "light" 
                    ? "bg-amber-500/20 text-amber-600 font-bold border border-amber-500/30" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
                title="Clean Light Studio Theme"
              >
                <Sun className="size-3 text-amber-500" />
                <span>Light</span>
              </button>
            </div>
          </div>

        </div>
      </header>

      {/* Main Container Screen */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 relative">
        
        {/* Core Studio Workspace */}
        <div className="w-full">
          {activeTab === "manual" ? (
            <ManualMastering 
              engine={engineRef.current} 
              onTrackLoaded={handleTrackLoaded}
              onSaveProject={handleSaveProject}
              loadedBuffer={loadedBuffer}
              loadedFile={loadedFile}
              loadedAnalytics={loadedAnalytics}
            />
          ) : activeTab === "ai" ? (
            <AIMastering 
              engine={engineRef.current} 
              onTrackLoaded={handleTrackLoaded}
              loadedBuffer={loadedBuffer}
              loadedFile={loadedFile}
              loadedAnalytics={loadedAnalytics}
            />
          ) : (
            <ProfessionalDesk />
          )}
        </div>

        {/* Simplified Mastering Chain Documentation */}
        <div className="mt-10 bg-[#0a0a0c] border border-zinc-800/60 rounded-xl p-5 text-left max-w-4xl mx-auto space-y-3 shadow-lg">
          <h3 className="text-xs font-mono font-bold tracking-widest text-amber-500 flex items-center space-x-2 uppercase">
            <HelpCircle className="size-4 shrink-0" />
            <span>Mastering Signal Flow</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="space-y-1 bg-zinc-950/40 p-3 rounded-lg border border-zinc-850">
              <p className="font-mono font-bold text-zinc-100 uppercase text-[11px]">1. Spectral Cut</p>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                Clears subsonic rumble and DC offset for clean headroom.
              </p>
            </div>
            <div className="space-y-1 bg-zinc-950/40 p-3 rounded-lg border border-zinc-850">
              <p className="font-mono font-bold text-zinc-100 uppercase text-[11px]">2. Parametric EQ</p>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                Adjusts low-end warmth, mid presence, and high sparkle.
              </p>
            </div>
            <div className="space-y-1 bg-zinc-950/40 p-3 rounded-lg border border-zinc-850">
              <p className="font-mono font-bold text-zinc-100 uppercase text-[11px]">3. Stereo Width</p>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                Mid/Side separation expands stereo image without phase issues.
              </p>
            </div>
            <div className="space-y-1 bg-zinc-950/40 p-3 rounded-lg border border-zinc-850">
              <p className="font-mono font-bold text-zinc-100 uppercase text-[11px]">4. Brickwall Limiter</p>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                Drives RMS sound volume up to digital ceiling without clipping.
              </p>
            </div>
          </div>
        </div>

      </main>

      {/* Simplified Footer Indicator */}
      <footer className="border-t border-zinc-800/60 bg-[#050506] py-3.5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row justify-between items-center text-[10px] font-mono text-zinc-500 gap-2">
          <div className="flex items-center space-x-4">
            <span className="flex items-center space-x-1">
              <Server className="size-3 text-amber-500" />
              <span>ENGINE: <span className="text-zinc-300 font-bold">{engineStatus}</span></span>
            </span>
            <span className="flex items-center space-x-1">
              <GitBranch className="size-3 text-amber-500" />
              <span>PROCESSING: <span className="text-zinc-300 font-bold">READY</span></span>
            </span>
          </div>

          <div className="flex items-center space-x-4">
            <span>WAVMASTER AUDIO ENGINE</span>
            <button
              onClick={() => setIsAdminOpen(true)}
              className="flex items-center space-x-1 uppercase text-zinc-600 hover:text-amber-500 transition-colors cursor-pointer bg-transparent border-0 p-0"
              title="Admin Console"
            >
              <Lock className="size-2.5" />
              <span>ADMIN</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Hidden Admin Management Console */}
      <AdminPanel 
        isOpen={isAdminOpen} 
        onClose={() => setIsAdminOpen(false)} 
      />

    </div>
  );
}
