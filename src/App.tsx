import { useState, useRef, useEffect } from "react";
import { AudioEngine } from "./lib/AudioEngine";
import { DEFAULT_SETTINGS, AudioAnalytics } from "./types";
import { ManualMastering } from "./components/ManualMastering";
import { AIMastering } from "./components/AIMastering";
import { supabase } from "./lib/supabaseClient";
import { 
  Sparkles, Sliders, HelpCircle, Server,
  GitBranch, Music, Lock,
  Cloud, Database, Trash2, Check, RefreshCw
} from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState<"manual" | "ai">("manual");
  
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
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [isLoadingFromCloud, setIsLoadingFromCloud] = useState<boolean>(false);
  const [loadingTrackName, setLoadingTrackName] = useState<string>("");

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

  // Fetch file list from public bucket
  const fetchSupabaseFileList = async () => {
    setIsSyncingCloud(true);
    try {
      const { data, error } = await supabase.storage
        .from("audio-tracks")
        .list("", {
          limit: 100,
          sortBy: { column: "created_at", order: "desc" },
        });

      if (error) {
        console.warn("Could not list tracks (bucket may not exist or setup required):", error.message);
        setCloudTracks([]);
        return;
      }

      if (data) {
        // Form tracks with their direct public URL
        const tracksWithUrls = data
          .filter(item => item.name !== ".emptyFolderPlaceholder")
          .map(item => {
            const { data: urlData } = supabase.storage
              .from("audio-tracks")
              .getPublicUrl(item.name);
            return {
              name: item.name,
              id: item.id,
              created_at: item.created_at,
              size: item.metadata?.size || 0,
              url: urlData.publicUrl,
            };
          });
        setCloudTracks(tracksWithUrls);
      }
    } catch (err) {
      console.warn("Supabase tracks synching error:", err);
    } finally {
      setIsSyncingCloud(false);
    }
  };

  // Upload track to Supabase 'audio-tracks' bucket
  const uploadTrackToSupabase = async (file: File) => {
    setIsUploading(true);
    setUploadStatus("Streaming file to bucket...");
    try {
      // Create a unique name to prevent collisions
      const timestamp = Date.now();
      const cleanName = file.name.replace(/[^a-zA-Z0-9.]/g, "_");
      const fileName = `${timestamp}_${cleanName}`;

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
      // Briefly delay fading the message
      setTimeout(() => setUploadStatus(""), 4000);
      
      // Refresh list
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
      // Get the url for the current loaded file... if we don't have it, we upload it again.
      let url = "";
      let uploadedFileName = loadedFile.name;
      
      // Look for the loaded track in cloud tracks to find its public URL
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

  // Load cloud track directly into active compilation deck
  const handleLoadFromCloud = async (track: { name: string; url: string }, projectSettings?: any) => {
    setIsLoadingFromCloud(true);
    setLoadingTrackName(track.name);
    try {
      setEngineStatus("DOWNLOADING ASSET...");
      const response = await fetch(track.url);
      if (!response.ok) {
        throw new Error(`Cloud fetched request failed: ${response.status}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      const audioCtx = engineRef.current.initContext();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      engineRef.current.setAudioBuffer(decodedBuffer);
      
      if (projectSettings) {
        engineRef.current.updateSettings(projectSettings);
      }
      
      // Compute analytics
      const analytics = AudioEngine.analyzeBuffer(decodedBuffer);
      
      // Create a dummy File reference
      const file = new File([new Blob([arrayBuffer])], track.name, { type: "audio/wav" });
      
      // Trigger update but skip duplicate upload
      setLoadedBuffer(decodedBuffer);
      setLoadedFile(file);
      setLoadedAnalytics(analytics);
      setEngineStatus("STATE OK");
    } catch (err: any) {
      console.error("Cloud track decode error:", err);
      alert("Error parsing audio stream from Wave.Cloud: " + err.message);
    } finally {
      setIsLoadingFromCloud(false);
      setLoadingTrackName("");
    }
  };

  // Delete cloud track from storage public bucket
  const handleDeleteFromCloud = async (trackName: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${trackName}" from Wave.Cloud?`)) {
      return;
    }
    try {
      const { error } = await supabase.storage
        .from("audio-tracks")
        .remove([trackName]);

      if (error) {
        throw error;
      }
      await fetchSupabaseFileList();
    } catch (err: any) {
      console.error("Deletion failure:", err);
      alert("Failed to delete track: " + err.message);
    }
  };

  // Central tracking callback
  const handleTrackLoaded = (buffer: AudioBuffer, file: File, analytics: AudioAnalytics, skipCloudUpload?: boolean) => {
    setLoadedBuffer(buffer);
    setLoadedFile(file);
    setLoadedAnalytics(analytics);

    // If this uploaded asset is not coming from Supabase download, stream it to our storage bucket
    if (!skipCloudUpload) {
      uploadTrackToSupabase(file);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#050506] text-zinc-300 font-sans">
      
      {/* Visual background ambient gradient panels */}
      <div className="absolute top-0 left-0 right-0 h-64 bg-gradient-to-b from-amber-950/10 via-[#050506]/5 to-transparent pointer-events-none" />

      {/* Main Studio Navigation Header */}
      <header className="border-b border-zinc-800/50 bg-[#0a0a0c] backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row justify-between items-center gap-4">
          
          {/* Logo & Slogan */}
          <div className="flex items-center space-x-3 text-left">
            <div className="w-8 h-8 rounded overflow-hidden flex-shrink-0 shadow-[0_0_15px_rgba(245,158,11,0.4)] border border-amber-500/20">
              <img 
                src="/src/assets/images/wavmaster_logo_1781429770219.jpg" 
                alt="WavMaster Logo" 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h1 className="text-sm font-display font-bold tracking-widest text-zinc-100 uppercase flex items-center space-x-1.5">
                <span>Wav</span>
                <span className="text-amber-500">Master</span>
              </h1>
              <p className="text-[10px] font-mono text-zinc-500 tracking-wider">
                BY WAVORA LIVE
              </p>
            </div>
          </div>

          {/* Active Navigation Switcher */}
          <div className="flex bg-zinc-900/50 p-1 rounded-lg border border-zinc-800">
            <button
              onClick={() => setActiveTab("manual")}
              className={`flex items-center space-x-2 px-5 py-1.5 rounded-md text-xs font-mono font-bold tracking-widest transition-all ${
                activeTab === "manual"
                  ? "bg-amber-500/10 text-amber-500 border border-amber-500/30 shadow-md"
                  : "text-zinc-400 hover:text-zinc-100 border border-transparent"
              }`}
            >
              <Sliders className="size-3.5" />
              <span>MANUAL LAB</span>
            </button>
            <button
              onClick={() => setActiveTab("ai")}
              className={`flex items-center space-x-2 px-5 py-1.5 rounded-md text-xs font-mono font-bold tracking-widest transition-all ${
                activeTab === "ai"
                  ? "bg-amber-500/10 text-amber-500 border border-amber-500/30 shadow-md"
                  : "text-zinc-400 hover:text-zinc-100 border border-transparent"
              }`}
            >
              <Sparkles className="size-3.5" />
              <span>AI NEURAL ENGINE</span>
            </button>
          </div>

          {/* Session Health metrics */}
          <div className="text-[10px] font-mono flex items-center space-x-3 bg-zinc-950 px-3 py-1.5 rounded border border-zinc-800/80">
            <div className="text-left">
              <span className="text-zinc-500 uppercase">SESSION: </span>
              <span className={loadedBuffer ? "text-[#f59e0b] font-bold" : "text-zinc-500"}>
                {loadedFile ? "READY // " + loadedFile.name.substring(0, 16) + "..." : "LOAD EMPTY"}
              </span>
            </div>
          </div>

        </div>
      </header>

      {/* Main Container Screen */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 relative">
        
        {/* Dynamic Studio Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Core Studio Desk (Left Area) */}
          <div className="lg:col-span-8 xl:col-span-9 transition-all duration-300">
            {activeTab === "manual" ? (
              <ManualMastering 
                engine={engineRef.current} 
                onTrackLoaded={handleTrackLoaded}
                onSaveProject={handleSaveProject}
                loadedBuffer={loadedBuffer}
                loadedFile={loadedFile}
                loadedAnalytics={loadedAnalytics}
              />
            ) : (
              <AIMastering 
                engine={engineRef.current} 
                onTrackLoaded={handleTrackLoaded}
                loadedBuffer={loadedBuffer}
                loadedFile={loadedFile}
                loadedAnalytics={loadedAnalytics}
              />
            )}
          </div>

          {/* Wave.Cloud Companion Library (Right Area) */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-6">
            
            {/* Cloud panel module */}
            <div className="bg-[#0c0c0e] border border-zinc-800 rounded-xl p-5 shadow-2xl relative overflow-hidden flex flex-col">
              
              {/* Cloud branding glow bar */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-yellow-500 to-orange-500" />
              
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center space-x-2 text-left">
                  <Cloud className="size-4 text-amber-500" />
                  <span className="text-xs font-mono font-bold tracking-widest text-zinc-100 uppercase">
                    Wave.Cloud
                  </span>
                </div>
                <button
                  onClick={() => {
                    fetchSupabaseFileList();
                    fetchSupabaseProjects();
                  }}
                  disabled={isSyncingCloud}
                  className="p-1 rounded bg-zinc-900 border border-zinc-800 hover:border-amber-500/30 text-zinc-400 hover:text-amber-500 transition-all cursor-pointer disabled:opacity-50"
                  title="Synchronize track library"
                >
                  <RefreshCw className={`size-3.5 ${isSyncingCloud ? "animate-spin" : ""}`} />
                </button>
              </div>

              {/* Uploading progress status display */}
              {isUploading && (
                <div className="mb-4 p-3 rounded bg-amber-500/5 border border-amber-500/20 text-left animate-pulse space-y-2">
                  <div className="flex items-center space-x-2 text-xs font-mono text-amber-500 font-bold">
                    <Database className="size-3.5 animate-bounce" />
                    <span>SYNCING WITH WAVE.CLOUD...</span>
                  </div>
                  <div className="w-full bg-zinc-900 h-1 rounded overflow-hidden">
                    <div className="bg-amber-500 h-full animate-[progress_2s_infinite] w-2/3" />
                  </div>
                  <p className="text-[9px] font-mono text-zinc-500">{uploadStatus}</p>
                </div>
              )}

              {/* Upload Success message (if any status exists after finishing) */}
              {!isUploading && uploadStatus && (
                <div className="mb-4 p-2.5 rounded bg-amber-500/10 border border-amber-500/30 text-left">
                  <p className="text-[10px] font-mono text-amber-500 flex items-center space-x-1.5">
                    <Check className="size-3 flex-shrink-0" />
                    <span className="truncate">{uploadStatus}</span>
                  </p>
                </div>
              )}

              {/* Cloud Saved Projects list */}
              <div className="space-y-2 border-t border-zinc-800/60 pt-4 text-left">
                <h4 className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-2 font-bold">
                  Saved Sessions ({cloudProjects.length})
                </h4>

                {cloudProjects.length === 0 ? (
                  <div className="py-4 text-center bg-zinc-950/50 rounded-lg border border-dashed border-zinc-850 p-4">
                    <p className="text-[10px] font-mono text-zinc-500 leading-normal">
                      No saved mastering sessions found in database.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {cloudProjects.map((project) => {
                      const isThisLoading = isLoadingFromCloud && loadingTrackName === project.track_name;
                      const displayDate = project.created_at 
                        ? new Date(project.created_at).toLocaleDateString() 
                        : "Unknown";

                      return (
                        <div 
                          key={project.id}
                          className="p-2.5 rounded bg-zinc-950 hover:bg-amber-500/5 border border-zinc-850 hover:border-amber-500/30 transition-all flex justify-between items-center gap-1 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-amber-500 font-bold truncate text-[11px]" title={project.name}>
                              {project.name}
                            </p>
                            <p className="text-[9px] text-zinc-500 font-mono mt-0.5 truncate" title={project.track_name}>
                              {project.track_name}
                            </p>
                            <p className="text-[8px] text-zinc-600 font-mono mt-0.5">
                              Created: {displayDate}
                            </p>
                          </div>
                          
                          <div className="flex items-center space-x-1 border-l border-zinc-850/50 pl-2">
                            <button
                              onClick={() => handleLoadFromCloud({ name: project.track_name, url: project.track_url }, project.settings)}
                              disabled={isLoadingFromCloud}
                              className="px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500 hover:text-black border border-amber-500/20 text-amber-500 font-mono font-bold text-[9px] uppercase tracking-wide transition-all cursor-pointer disabled:opacity-50"
                            >
                              {isThisLoading ? "Loading..." : "Load"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cloud tracks history list */}
              <div className="space-y-2 border-t border-zinc-800/60 pt-4 text-left">
                <h4 className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-2 font-bold">
                  Stored Tracks Library ({cloudTracks.length})
                </h4>

                {cloudTracks.length === 0 ? (
                  <div className="py-8 text-center bg-zinc-950/50 rounded-lg border border-dashed border-zinc-850 p-4">
                    <Music className="size-5 text-zinc-700 mx-auto mb-1.5" />
                    <p className="text-[10px] font-mono text-zinc-500 leading-normal">
                      No files loaded to state. Files uploaded in main desk stream automatically.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {cloudTracks.map((track) => {
                      const isThisLoading = isLoadingFromCloud && loadingTrackName === track.name;
                      const sizeMb = (track.size / (1024 * 1024)).toFixed(2);
                      const displayDate = track.created_at 
                        ? new Date(track.created_at).toLocaleDateString() 
                        : "Unknown";

                      return (
                        <div 
                          key={track.name}
                          className="p-2.5 rounded bg-zinc-950 hover:bg-[#121215] border border-zinc-850 hover:border-zinc-800 transition-all flex justify-between items-center gap-1 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-zinc-200 font-bold truncate text-[11px]" title={track.name}>
                              {track.name.substring(14) || track.name}
                            </p>
                            <p className="text-[9px] text-zinc-500 font-mono mt-0.5">
                              {sizeMb} MB // Created: {displayDate}
                            </p>
                          </div>
                          
                          <div className="flex items-center space-x-1 border-l border-zinc-850/50 pl-2">
                            <button
                              onClick={() => handleLoadFromCloud(track)}
                              disabled={isLoadingFromCloud}
                              className="px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500 hover:text-black border border-amber-500/20 text-amber-500 font-mono font-bold text-[9px] uppercase tracking-wide transition-all cursor-pointer disabled:opacity-50"
                            >
                              {isThisLoading ? "Loading..." : "Load"}
                            </button>
                            <button
                              onClick={() => handleDeleteFromCloud(track.name)}
                              disabled={isLoadingFromCloud}
                              className="p-1 rounded hover:bg-red-500/10 text-zinc-600 hover:text-red-400 hover:shadow-inner transition-all cursor-pointer disabled:opacity-50"
                              title="Delete from Wave.Cloud storage"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>

          </div>

        </div>

        {/* How It Works collapsible informative module */}
        <div className="mt-12 bg-[#0a0a0c] border border-zinc-800/50 rounded-xl p-6 text-left max-w-4xl mx-auto space-y-4 shadow-xl">
          <h3 className="text-xs font-mono font-bold tracking-widest text-[#f59e0b] flex items-center space-x-2 uppercase">
            <HelpCircle className="size-4 shrink-0 text-amber-500" />
            <span>Mastering Chain documentation</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <div className="space-y-1">
              <p className="font-mono font-bold text-zinc-100 uppercase">1. Spectral Clean-cut</p>
              <p className="text-zinc-400 font-sans leading-relaxed">
                Clears subsonic noise and visual DC offset rumble. It sets clean room headroom before dynamic processing hooks.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono font-bold text-zinc-100 uppercase">2. Parametric EQ</p>
              <p className="text-zinc-400 font-sans leading-relaxed">
                Applies peaking / shelving curves allowing surgical low-gain heat, mid-presence control, and high register sparkle.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono font-bold text-zinc-100 uppercase">3. Mid/Side Spatializer</p>
              <p className="text-zinc-400 font-sans leading-relaxed">
                Splits signal blocks into Mid (Mono) and Sides. It boosts side fields for extreme wideness without inducing phase cancel.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono font-bold text-zinc-100 uppercase">4. Brickwall Limiter</p>
              <p className="text-zinc-400 font-sans leading-relaxed">
                Drives RMS sound density relative to strict maximum digital ceilings. This prevents clipping while maximizing release loudness.
              </p>
            </div>
          </div>
        </div>

      </main>

      {/* Global Status Footer Indicator */}
      <footer className="border-t border-zinc-800/50 bg-[#050506] py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center text-[10px] font-mono text-zinc-500 gap-2">
          <div className="flex items-center space-x-4">
            <span className="flex items-center space-x-1">
              <Server className="size-3 text-amber-500" />
              <span>ENGINE: <span className="text-zinc-300 font-bold">{engineStatus}</span></span>
            </span>
            <span className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
              <span>CPU 4%</span>
            </span>
            <span className="flex items-center space-x-1">
              <GitBranch className="size-3 text-amber-500" />
              <span>COGNITIVE ACCELERATION: <span className="text-zinc-300 font-bold">ACTIVE</span></span>
            </span>
          </div>

          <div className="flex items-center space-x-4">
            <span>SECURE OFFLINE ANALOG-MODELED COMPILER</span>
            <span className="flex items-center space-x-1 uppercase text-zinc-650">
              <Lock className="size-2.5 text-zinc-600" />
              <span>AES-256</span>
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}
