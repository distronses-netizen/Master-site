import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { 
  Shield, Lock, Unlock, Mail, Key, X, RefreshCw, ShoppingBag, 
  Search, Eye, CheckCircle, Clock, Trash2, Check, AlertCircle,
  ExternalLink, FileAudio, Users, IndianRupee, Image as ImageIcon, Send,
  Download, Database, FileText, Copy, Folder
} from "lucide-react";

interface Order {
  id: string;
  created_at: string;
  client_name: string;
  client_email: string;
  type: string;
  style: string;
  genre: string;
  track_name: string;
  track_url?: string | null;
  price: number;
  status: string;
  payment_screenshot?: string | null;
  upi_txn_id?: string | null;
  engineer_notes?: string | null;
  delivered_url?: string | null;
}

interface StorageFileItem {
  name: string;
  id?: string;
  created_at?: string;
  size?: number;
  url?: string;
}

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const SQL_SCHEMA_STRING = `-- ====================================================================
-- WavMaster - Complete Relational & Storage Schema (Supabase SQL)
-- Execute this SQL in the Supabase SQL Editor to set up all tables & buckets
-- ====================================================================

-- 1. Table for Saving Manual Mastering Studio Projects
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    name VARCHAR(255) NOT NULL,
    track_name VARCHAR(512) NOT NULL,
    track_url TEXT NOT NULL,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_projects_created_at ON public.projects (created_at DESC);


-- 2. Table for Master Audio Track Orders (AI Neural and 100% Human Pro Desk)
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    client_name VARCHAR(255) NOT NULL,
    client_email VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,                    -- 'AI' or 'PRO'
    style VARCHAR(100),                            -- Vibe/profile (e.g. 'warm_punch', 'stems_master')
    genre VARCHAR(100),                            -- Music genre (e.g. 'Techno', 'Hip Hop')
    track_name VARCHAR(512) NOT NULL,              -- Input audio asset name
    track_url TEXT,                                -- Public/Direct Storage URL for input track
    price INTEGER DEFAULT 199,                     -- Processing cost in Rupees (₹199 or ₹999 etc)
    status VARCHAR(50) DEFAULT 'Pending Approval', -- 'Pending Approval', 'Processing', 'Delivered'
    payment_screenshot TEXT,                       -- Base64 encoded screenshot image or public URL
    upi_txn_id VARCHAR(100),                       -- User stated UPI Transaction ID
    engineer_notes TEXT,                           -- Admin response comments
    delivered_url TEXT                             -- Finished download link for Pro Masters
);

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema='public' AND table_name='orders' AND column_name='track_url'
    ) THEN
        ALTER TABLE public.orders ADD COLUMN track_url TEXT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_client_email ON public.orders (client_email);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);


-- 3. Enable Row Level Security (RLS) on Tables
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to projects" ON public.projects;
DROP POLICY IF EXISTS "Allow public insert access to projects" ON public.projects;
DROP POLICY IF EXISTS "Allow public update access to projects" ON public.projects;
DROP POLICY IF EXISTS "Allow public delete access to projects" ON public.projects;

DROP POLICY IF EXISTS "Allow public read access to orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public insert access to orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public update access to orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public delete access to orders" ON public.orders;

CREATE POLICY "Allow public read access to projects" ON public.projects FOR SELECT USING (true);
CREATE POLICY "Allow public insert access to projects" ON public.projects FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update access to projects" ON public.projects FOR UPDATE USING (true);
CREATE POLICY "Allow public delete access to projects" ON public.projects FOR DELETE USING (true);

CREATE POLICY "Allow public read access to orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Allow public insert access to orders" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update access to orders" ON public.orders FOR UPDATE USING (true);
CREATE POLICY "Allow public delete access to orders" ON public.orders FOR DELETE USING (true);


-- 4. Storage Buckets Setup (For Source Audio Tracks & Payment Screenshots)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('audio-tracks', 'audio-tracks', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public) 
VALUES ('payment-screenshots', 'payment-screenshots', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public Access to Audio Tracks" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload to Audio Tracks" ON storage.objects;
DROP POLICY IF EXISTS "Public Update to Audio Tracks" ON storage.objects;
DROP POLICY IF EXISTS "Public Delete to Audio Tracks" ON storage.objects;

DROP POLICY IF EXISTS "Public Access to Payment Screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload to Payment Screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Public Update to Payment Screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Public Delete to Payment Screenshots" ON storage.objects;

CREATE POLICY "Public Access to Audio Tracks" ON storage.objects FOR SELECT USING (bucket_id = 'audio-tracks');
CREATE POLICY "Public Upload to Audio Tracks" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'audio-tracks');
CREATE POLICY "Public Update to Audio Tracks" ON storage.objects FOR UPDATE USING (bucket_id = 'audio-tracks');
CREATE POLICY "Public Delete to Audio Tracks" ON storage.objects FOR DELETE USING (bucket_id = 'audio-tracks');

CREATE POLICY "Public Access to Payment Screenshots" ON storage.objects FOR SELECT USING (bucket_id = 'payment-screenshots');
CREATE POLICY "Public Upload to Payment Screenshots" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'payment-screenshots');
CREATE POLICY "Public Update to Payment Screenshots" ON storage.objects FOR UPDATE USING (bucket_id = 'payment-screenshots');
CREATE POLICY "Public Delete to Payment Screenshots" ON storage.objects FOR DELETE USING (bucket_id = 'payment-screenshots');
`;

export const AdminPanel: React.FC<AdminPanelProps> = ({ isOpen, onClose }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return sessionStorage.getItem("wavmaster_admin_session") === "true";
  });
  const [loginError, setLoginError] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "AI" | "PRO" | "pending">("all");
  const [adminTab, setAdminTab] = useState<"orders" | "bucket" | "sql">("orders");
  
  // Storage Bucket Files state
  const [bucketFiles, setBucketFiles] = useState<StorageFileItem[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  
  // Lightbox / screenshot preview states
  const [activeScreenshot, setActiveScreenshot] = useState<{ url: string; clientName: string } | null>(null);
  
  // Interactive administration states
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [engineerNotes, setEngineerNotes] = useState("");
  const [deliveredUrl, setDeliveredUrl] = useState("");
  const [actionSuccessMsg, setActionSuccessMsg] = useState("");
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (isLoggedIn && isOpen) {
      if (adminTab === "orders") {
        loadAllOrders();
      } else if (adminTab === "bucket") {
        loadStorageFiles();
      }
    }
  }, [isLoggedIn, isOpen, adminTab]);

  const loadAllOrders = async () => {
    setIsLoading(true);
    let remoteOrders: Order[] = [];
    
    // 1. Fetch from Supabase Orders table
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });
        
      if (!error && data) {
        remoteOrders = data as Order[];
      } else if (error) {
        console.warn("Supabase fetch order warn:", error.message);
      }
    } catch (err) {
      console.warn("Could not query live Supabase orders table:", err);
    }
    
    // 2. Fetch from LocalStorage fallback
    let localBackupOrders: Order[] = [];
    try {
      const saved = localStorage.getItem("wavmaster_orders");
      if (saved) {
        localBackupOrders = JSON.parse(saved);
      }
    } catch (err) {
      console.warn("Failed parsing offline backups:", err);
    }

    // Combine and remove duplicates
    const combinedMap = new Map<string, Order>();
    
    localBackupOrders.forEach(o => {
      const key = `${o.client_email}_${o.track_name}_${new Date(o.created_at || Date.now()).getTime()}`;
      combinedMap.set(key, o);
    });
    
    remoteOrders.forEach(o => {
      const key = `${o.client_email}_${o.track_name}_${new Date(o.created_at || Date.now()).getTime()}`;
      combinedMap.set(key, o);
    });

    const finalOrders = Array.from(combinedMap.values()).sort((a, b) => {
      return new Date(b.created_at || Date.now()).getTime() - new Date(a.created_at || Date.now()).getTime();
    });

    setOrders(finalOrders);
    setIsLoading(false);
  };

  const loadStorageFiles = async () => {
    setIsLoadingFiles(true);
    try {
      const { data, error } = await supabase.storage
        .from("audio-tracks")
        .list("", { limit: 100, sortBy: { column: "created_at", order: "desc" } });

      if (error) {
        console.warn("Storage fetch list error:", error.message);
        setBucketFiles([]);
        setIsLoadingFiles(false);
        return;
      }

      if (data) {
        const fileItems: StorageFileItem[] = data
          .filter(f => f.name !== ".emptyFolderPlaceholder")
          .map(f => {
            const { data: urlData } = supabase.storage
              .from("audio-tracks")
              .getPublicUrl(f.name);

            return {
              name: f.name,
              id: f.id,
              created_at: f.created_at,
              size: f.metadata?.size || 0,
              url: urlData.publicUrl,
            };
          });

        setBucketFiles(fileItems);
      }
    } catch (err) {
      console.warn("Storage list exception:", err);
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleDeleteStorageFile = async (fileName: string) => {
    if (!window.confirm(`Are you sure you want to delete file "${fileName}" from the storage bucket?`)) return;

    try {
      const { error } = await supabase.storage
        .from("audio-tracks")
        .remove([fileName]);

      if (error) {
        alert(`Failed to delete file: ${error.message}`);
      } else {
        setActionSuccessMsg(`SUCCESS: File "${fileName}" deleted from audio bucket.`);
        setTimeout(() => setActionSuccessMsg(""), 3500);
        loadStorageFiles();
      }
    } catch (err: any) {
      alert(`Error deleting file: ${err.message || err}`);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (email === "admin@g.g" && password === "232323") {
      setIsLoggedIn(true);
      setLoginError("");
      sessionStorage.setItem("wavmaster_admin_session", "true");
    } else {
      setLoginError("Invalid System Administrator credentials.");
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    sessionStorage.removeItem("wavmaster_admin_session");
  };

  const updateOrderStatus = async (orderId: string, currentOrder: Order, nextStatus: string) => {
    // 1. Update Supabase Cloud DB
    try {
      const { error } = await supabase
        .from("orders")
        .update({ 
          status: nextStatus,
          engineer_notes: nextStatus === "Delivered" ? engineerNotes : currentOrder.engineer_notes,
          delivered_url: nextStatus === "Delivered" ? deliveredUrl : currentOrder.delivered_url
        })
        .eq("id", orderId);
        
      if (error) console.warn("Could not write remote update, relying on local backup:", error.message);
    } catch (err) {
      console.warn("Supabase request aborted:", err);
    }

    // 2. Update LocalStorage backup
    try {
      const saved = localStorage.getItem("wavmaster_orders");
      if (saved) {
        const localList: Order[] = JSON.parse(saved);
        const idx = localList.findIndex(o => o.id === orderId || (o.client_email === currentOrder.client_email && o.track_name === currentOrder.track_name));
        if (idx !== -1) {
          localList[idx].status = nextStatus;
          if (nextStatus === "Delivered") {
            localList[idx].engineer_notes = engineerNotes;
            localList[idx].delivered_url = deliveredUrl;
          }
          localStorage.setItem("wavmaster_orders", JSON.stringify(localList));
        }
      }
    } catch (err) {
      console.warn("Could not save local updates:", err);
    }

    setActionSuccessMsg(`SUCCESS: Order status updated to "${nextStatus}"`);
    setTimeout(() => setActionSuccessMsg(""), 3500);
    setSelectedOrder(null);
    setEngineerNotes("");
    setDeliveredUrl("");
    await loadAllOrders();
  };

  const handleDeleteOrder = async (orderId: string, currentOrder: Order) => {
    if (!window.confirm("Are you sure you want to delete this order entry?")) return;
    
    // Remove from Supabase
    try {
      await supabase.from("orders").delete().eq("id", orderId);
    } catch (err) {
      console.warn("Failed remote delete row:", err);
    }

    // Remove from localStorage
    try {
      const saved = localStorage.getItem("wavmaster_orders");
      if (saved) {
        let localList: Order[] = JSON.parse(saved);
        localList = localList.filter(o => o.id !== orderId && !(o.client_email === currentOrder.client_email && o.track_name === currentOrder.track_name));
        localStorage.setItem("wavmaster_orders", JSON.stringify(localList));
      }
    } catch (err) {
      console.warn("Failed local backup filter:", err);
    }

    setActionSuccessMsg("SUCCESS: Order entry permanently cleared.");
    setTimeout(() => setActionSuccessMsg(""), 3500);
    await loadAllOrders();
  };

  const downloadTrackFile = (order: Order) => {
    let downloadUrl = order.track_url;
    if (!downloadUrl && order.track_name) {
      // Try generating public bucket URL
      const { data } = supabase.storage
        .from("audio-tracks")
        .getPublicUrl(order.track_name);
      downloadUrl = data.publicUrl;
    }

    if (downloadUrl) {
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.target = "_blank";
      link.download = order.track_name || "audio_track.wav";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      alert(`Track URL unavailable for "${order.track_name}".`);
    }
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(SQL_SCHEMA_STRING);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleDownloadSqlFile = () => {
    const blob = new Blob([SQL_SCHEMA_STRING], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "database_schema.sql";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  // Compute stats
  const totalRevenue = orders
    .filter(o => o.status !== "Rejected")
    .reduce((sum, o) => sum + (o.price || 199), 0);
  const pendingApprovalsCount = orders.filter(o => o.status === "Pending Approval").length;
  const deliveryCount = orders.filter(o => o.status === "Delivered").length;
  const processedAIs = orders.filter(o => o.type === "AI").length;

  // Filter orders
  const filteredOrders = orders.filter(o => {
    const matchesSearch = 
      o.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.client_email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.track_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.upi_txn_id && o.upi_txn_id.toLowerCase().includes(searchQuery.toLowerCase()));

    if (filterType === "all") return matchesSearch;
    if (filterType === "AI") return matchesSearch && o.type === "AI";
    if (filterType === "PRO") return matchesSearch && o.type === "PRO";
    if (filterType === "pending") return matchesSearch && o.status === "Pending Approval";
    return matchesSearch;
  });

  return (
    <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4 overflow-y-auto animate-fade-in text-zinc-300">
      <div className="bg-[#0b0b0d] border border-zinc-850 rounded-2xl w-full max-w-6xl flex flex-col my-8 shadow-2xl overflow-hidden min-h-[580px] max-h-[92vh]">
        
        {/* Admin Panel Header */}
        <header className="bg-zinc-950 px-6 py-4 border-b border-zinc-850 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="size-8 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <Shield className="size-4" />
            </div>
            <div>
              <h2 className="text-xs font-mono font-black uppercase tracking-widest text-[#f0f0f5]">
                WavMaster Staff Console
              </h2>
              <p className="text-[9px] font-mono text-amber-500/80 tracking-wider">
                {isLoggedIn ? "SYSTEM ROOT AUTHORIZED &bull; ADMIN PANEL" : "IDENTIFICATION VERIFICATION LOCK"}
              </p>
            </div>
          </div>

          {/* Admin Navigation Tabs */}
          {isLoggedIn && (
            <div className="flex items-center bg-zinc-900 p-1 rounded-lg border border-zinc-800 text-xs font-mono">
              <button
                type="button"
                onClick={() => setAdminTab("orders")}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md transition-all ${
                  adminTab === "orders" 
                    ? "bg-amber-500 text-black font-bold shadow" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <ShoppingBag className="size-3.5" />
                <span>Orders ({orders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminTab("bucket")}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md transition-all ${
                  adminTab === "bucket" 
                    ? "bg-amber-500 text-black font-bold shadow" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Folder className="size-3.5" />
                <span>Cloud Files ({bucketFiles.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminTab("sql")}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md transition-all ${
                  adminTab === "sql" 
                    ? "bg-amber-500 text-black font-bold shadow" 
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Database className="size-3.5" />
                <span>SQL Schema</span>
              </button>
            </div>
          )}

          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-900 text-zinc-500 hover:text-zinc-250 transition-all cursor-pointer self-end sm:self-center"
          >
            <X className="size-4.5" />
          </button>
        </header>

        {/* Outer Dashboard layout conditional */}
        {!isLoggedIn ? (
          /* LOGIN CARD SCREEN */
          <div className="flex-grow flex items-center justify-center py-16 px-4 bg-[#08080a]">
            <form onSubmit={handleLogin} className="w-full max-w-sm bg-[#101014] border border-zinc-850 rounded-xl p-6 space-y-5 text-left shadow-2xl relative">
              <div className="absolute top-3 right-4">
                <Lock className="size-3.5 text-zinc-700" />
              </div>
              <div className="text-center space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">Secure Vault Access</p>
                <h3 className="text-xs font-mono font-bold text-zinc-100 uppercase">SYS_ADMIN CREDENTIALS</h3>
              </div>

              {loginError && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-2.5 rounded text-[10px] font-mono flex items-center space-x-2">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="space-y-3 font-mono">
                <div className="space-y-1">
                  <label className="text-[8px] text-zinc-500 uppercase tracking-wider font-bold">Terminal Email Address</label>
                  <div className="relative">
                    <Mail className="size-3.5 text-zinc-650 absolute left-2.5 top-2.5" />
                    <input 
                      type="email" 
                      required
                      placeholder="e.g., admin@g.g"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-900 text-xs text-zinc-200 pl-8 pr-3 py-2 rounded focus:border-amber-500/30 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[8px] text-zinc-500 uppercase tracking-wider font-bold">Passkey Keycode</label>
                  <div className="relative">
                    <Key className="size-3.5 text-zinc-650 absolute left-2.5 top-2.5" />
                    <input 
                      type="password" 
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-900 text-xs text-zinc-200 pl-8 pr-3 py-2 rounded focus:border-amber-500/30 outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-black font-mono font-black text-[10px] tracking-widest uppercase rounded shadow cursor-pointer flex items-center justify-center space-x-1.5 transition-all active:scale-[0.98]"
              >
                <Unlock className="size-3.5" />
                <span>CONFIRM IDENTITY LOG</span>
              </button>
            </form>
          </div>
        ) : (
          /* FULL LOGGED-IN SYSTEM ADMIN CONTROL BOARD */
          <div className="flex-grow flex flex-col overflow-hidden bg-[#070709]">
            
            {/* Quick Analytics Bar */}
            <section className="bg-zinc-950/40 p-5 border-b border-zinc-850/60 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#101014] border border-zinc-850 p-3 rounded-lg text-left font-mono space-y-1">
                <p className="text-[8px] text-zinc-500 uppercase font-black">Gross Transaction Ledger</p>
                <div className="flex items-center space-x-1">
                  <IndianRupee className="size-3 text-emerald-500" />
                  <span className="text-sm font-bold text-zinc-100">{totalRevenue.toLocaleString()} INR</span>
                </div>
              </div>

              <div className="bg-[#101014] border border-zinc-850 p-3 rounded-lg text-left font-mono space-y-1">
                <p className="text-[8px] text-zinc-500 uppercase font-black">Pending Verifications</p>
                <div className="flex items-center space-x-1.5">
                  <div className="size-2 rounded-full bg-amber-500 animate-pulse" />
                  <span className="text-sm font-bold text-amber-500">{pendingApprovalsCount} entries</span>
                </div>
              </div>

              <div className="bg-[#101014] border border-zinc-850 p-3 rounded-lg text-left font-mono space-y-1">
                <p className="text-[8px] text-zinc-500 uppercase font-black">Fine-Tuned / Delivered Masters</p>
                <div className="flex items-center space-x-1.5">
                  <span className="text-sm font-bold text-emerald-400">{deliveryCount} completed</span>
                </div>
              </div>

              <div className="bg-[#101014] border border-zinc-850 p-3 rounded-lg text-left font-mono space-y-1">
                <p className="text-[8px] text-zinc-500 uppercase font-black">Core System Masters Run</p>
                <div className="flex items-center space-x-1.5">
                  <span className="text-sm font-bold text-zinc-300">{orders.length} processing sessions</span>
                </div>
              </div>
            </section>

            {/* Action Response alerts */}
            {actionSuccessMsg && (
              <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-2 text-[10px] font-mono text-emerald-400 text-left flex items-center space-x-2 animate-fade-in">
                <CheckCircle className="size-4.5 shrink-0" />
                <span>{actionSuccessMsg}</span>
              </div>
            )}

            {/* TAB 1: ORDERS LIST */}
            {adminTab === "orders" && (
              <div className="flex-grow flex flex-col overflow-hidden">
                {/* Filter and Command Controls */}
                <section className="bg-zinc-950/10 px-6 py-3 border-b border-zinc-850 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  
                  {/* Filter selections */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => setFilterType("all")}
                      className={`px-3 py-1 rounded text-[10px] font-mono tracking-widest uppercase transition-all border ${
                        filterType === "all" 
                          ? "bg-amber-500/10 hover:bg-amber-500/15 text-amber-500 border-amber-500/30" 
                          : "bg-transparent text-zinc-500 border-transparent hover:text-zinc-350"
                      }`}
                    >
                      ALL ORDERS ({orders.length})
                    </button>
                    <button
                      onClick={() => setFilterType("pending")}
                      className={`px-3 py-1 rounded text-[10px] font-mono tracking-widest uppercase transition-all border ${
                        filterType === "pending" 
                          ? "bg-amber-500/10 hover:bg-amber-500/15 text-amber-500 border-amber-500/30 animate-pulse" 
                          : "bg-transparent text-zinc-500 border-transparent hover:text-zinc-350"
                      }`}
                    >
                      PENDING APPR ({pendingApprovalsCount})
                    </button>
                    <button
                      onClick={() => setFilterType("AI")}
                      className={`px-3 py-1 rounded text-[10px] font-mono tracking-widest uppercase transition-all border ${
                        filterType === "AI" 
                          ? "bg-amber-500/10 hover:bg-amber-500/15 text-amber-500 border-amber-500/30" 
                          : "bg-transparent text-zinc-500 border-transparent hover:text-zinc-350"
                      }`}
                    >
                      AI ENGINE ({processedAIs})
                    </button>
                    <button
                      onClick={() => setFilterType("PRO")}
                      className={`px-3 py-1 rounded text-[10px] font-mono tracking-widest uppercase transition-all border ${
                        filterType === "PRO" 
                          ? "bg-amber-500/10 hover:bg-amber-500/15 text-amber-500 border-amber-500/30" 
                          : "bg-transparent text-zinc-500 border-transparent hover:text-zinc-350"
                      }`}
                    >
                      PRO DESK ({orders.filter(o => o.type === "PRO").length})
                    </button>
                  </div>

                  {/* Search and Refresh */}
                  <div className="flex items-center space-x-2">
                    <div className="relative">
                      <Search className="size-3.5 text-zinc-550 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        placeholder="Search client, email, track..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-zinc-950 border border-zinc-900 text-xs pl-8 pr-3 py-1.5 rounded-md outline-none focus:border-amber-500/30 w-52 text-zinc-300 font-mono"
                      />
                    </div>
                    <button
                      onClick={loadAllOrders}
                      disabled={isLoading}
                      className="p-1.5 bg-zinc-950 border border-zinc-900 rounded-md text-zinc-400 hover:text-zinc-200 hover:border-zinc-800 disabled:opacity-50 transition-all cursor-pointer"
                      title="Reload Remote Server Cache"
                    >
                      <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin text-amber-500" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="px-2.5 py-1.5 bg-red-950/20 hover:bg-red-950/40 text-red-400 border border-red-950/30 text-[9px] font-mono font-bold tracking-wider uppercase rounded-md transition-all cursor-pointer"
                    >
                      DE-AUTH
                    </button>
                  </div>
                </section>

                {/* Orders Data Table */}
                <div className="flex-grow overflow-auto">
                  {isLoading && orders.length === 0 ? (
                    <div className="py-24 text-center font-mono space-y-3">
                      <RefreshCw className="size-7 text-amber-500 animate-spin mx-auto" />
                      <p className="text-[10px] text-zinc-500 uppercase tracking-widest">Querying database rows...</p>
                    </div>
                  ) : filteredOrders.length === 0 ? (
                    <div className="py-20 text-center font-mono space-y-1.5">
                      <AlertCircle className="size-6 text-zinc-600 mx-auto" />
                      <p className="text-[11px] text-zinc-400 uppercase">File entries folder empty</p>
                      <p className="text-[9px] text-zinc-650 max-w-xs mx-auto">Either no match was found or there are no customers registered in the database logs yet.</p>
                    </div>
                  ) : (
                    <table className="w-full text-left relative text-xs font-mono">
                      <thead className="bg-[#101014] text-[9.5px] uppercase text-zinc-500 sticky top-0 border-b border-zinc-855 tracking-wider select-none z-10">
                        <tr>
                          <th className="p-3.5 pl-6">Client / Email</th>
                          <th className="p-3.5">Type / Price</th>
                          <th className="p-3.5">Track Asset &amp; Download</th>
                          <th className="p-3.5">UPI ID / Ref</th>
                          <th className="p-3.5">Receipt Proof</th>
                          <th className="p-3.5">Status</th>
                          <th className="p-3.5 pr-6 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-900/60 bg-zinc-950/20">
                        {filteredOrders.map((order, index) => {
                          const clientKey = order.id || `idx_${index}`;
                          return (
                            <tr key={clientKey} className="hover:bg-zinc-900/30 transition-all text-[11px] border-b border-zinc-900/40">
                              
                              {/* Client Detail Column */}
                              <td className="p-3.5 pl-6">
                                <div className="font-bold text-zinc-200">{order.client_name}</div>
                                <div className="text-[9px] text-zinc-550 lowercase select-all">{order.client_email}</div>
                                <div className="text-[8px] text-zinc-650 font-normal pt-0.5">{new Date(order.created_at || Date.now()).toLocaleString()}</div>
                              </td>

                              {/* Order Type Badge Column */}
                              <td className="p-3.5">
                                <span className={`px-2 py-0.5 rounded text-[8.5px] font-bold ${
                                  order.type === "AI" 
                                    ? "bg-purple-950/50 text-purple-400 border border-purple-900/50" 
                                    : "bg-amber-950/50 text-amber-500 border border-amber-900/50"
                                }`}>
                                  {order.type === "AI" ? "AI ENGINE" : "PRO DESK"}
                                </span>
                                <div className="text-[10px] text-zinc-450 font-semibold pt-1">₹{order.price || 199} INR</div>
                              </td>

                              {/* Track Details & Source Audio Download Column */}
                              <td className="p-3.5 max-w-[200px]" title={order.track_name}>
                                <div className="text-zinc-200 font-medium truncate flex items-center space-x-1">
                                  <FileAudio className="size-3 text-amber-500 shrink-0" />
                                  <span className="truncate">{order.track_name.split("_").pop()}</span>
                                </div>
                                <div className="text-[9px] text-zinc-500 capitalize truncate pt-0.5">{order.style.replace("_", " ")}</div>
                                
                                {/* 1-Click Direct Download Button for Source Track */}
                                <button
                                  type="button"
                                  onClick={() => downloadTrackFile(order)}
                                  className="mt-1.5 inline-flex items-center space-x-1 px-2 py-0.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded text-[9px] font-bold transition-all cursor-pointer"
                                  title="Download uploaded audio source file"
                                >
                                  <Download className="size-2.5" />
                                  <span>DOWNLOAD FILE</span>
                                </button>
                              </td>

                              {/* UPI ID / Ref Info */}
                              <td className="p-3.5">
                                {order.upi_txn_id ? (
                                  <div className="bg-zinc-950 border border-zinc-900 p-1 text-[9px] text-emerald-400 rounded inline-block select-all font-mono font-bold">
                                    {order.upi_txn_id}
                                  </div>
                                ) : (
                                  <span className="text-zinc-650 tracking-wider">NO REF ID</span>
                                )}
                              </td>

                              {/* PAYMENT RECEIPT SCREENSHOT ATTACHMENT */}
                              <td className="p-3.5 align-middle">
                                {order.payment_screenshot ? (
                                  <div className="flex flex-col gap-1 items-start">
                                    <button 
                                      type="button"
                                      onClick={() => setActiveScreenshot({ url: order.payment_screenshot as string, clientName: order.client_name })}
                                      className="flex items-center space-x-1 bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/30 text-amber-500 hover:text-amber-400 px-2 py-1 rounded text-[9.5px] font-bold cursor-pointer transition-all"
                                    >
                                      <ImageIcon className="size-3 shrink-0" />
                                      <span>VIEW PROOF</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-zinc-650 flex items-center space-x-1 bg-zinc-950/40 p-1 rounded border border-transparent w-max">
                                    <X className="size-2.5 text-zinc-700" />
                                    <span className="text-[8px] uppercase tracking-wider">No proof attached</span>
                                  </div>
                                )}
                              </td>

                              {/* Status Badge */}
                              <td className="p-3.5">
                                <span className={`px-2 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-widest leading-none ${
                                  order.status === "Delivered" || order.status === "Completed"
                                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                    : order.status === "Processing" || order.status === "Active"
                                    ? "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                                    : "bg-amber-500/10 text-amber-500 border border-amber-500/20 animate-pulse"
                                }`}>
                                  {order.status}
                                </span>
                                {order.delivered_url && (
                                  <div className="pt-1">
                                    <a 
                                      href={order.delivered_url} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="text-[8px] text-zinc-400 hover:text-amber-500 flex items-center space-x-0.5 select-none font-bold"
                                    >
                                      <span>MASTER LINK</span>
                                      <ExternalLink className="size-2" />
                                    </a>
                                  </div>
                                )}
                              </td>

                              {/* Client Interactive Action buttons */}
                              <td className="p-3.5 pr-6 text-right space-x-1.5 whitespace-nowrap align-middle">
                                <button
                                  onClick={() => {
                                    setSelectedOrder(order);
                                    setEngineerNotes(order.engineer_notes || "");
                                    setDeliveredUrl(order.delivered_url || "");
                                  }}
                                  className="px-2 py-1 bg-zinc-900 border border-zinc-800 rounded text-[9px] font-medium text-zinc-100 hover:bg-zinc-800 cursor-pointer transition-all"
                                  title="Update metadata / notes"
                                >
                                  EDIT STATE
                                </button>
                                <button
                                  onClick={() => handleDeleteOrder(order.id, order)}
                                  className="p-1 hover:bg-red-500/10 border border-transparent hover:border-red-500/10 rounded text-zinc-600 hover:text-red-400 cursor-pointer transition-all inline-flex items-center"
                                  title="Clear row entry permanently"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </td>

                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: STORAGE BUCKET FILES EXPLORER */}
            {adminTab === "bucket" && (
              <div className="flex-grow flex flex-col overflow-hidden p-6 space-y-4 font-mono text-left">
                <div className="flex justify-between items-center bg-zinc-950 p-4 border border-zinc-850 rounded-xl">
                  <div>
                    <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-widest flex items-center space-x-2">
                      <Folder className="size-4 text-amber-500" />
                      <span>Supabase Storage Bucket: "audio-tracks"</span>
                    </h3>
                    <p className="text-[10px] text-zinc-500">Direct file downloads for all client submitted audio stems and masters</p>
                  </div>
                  <button
                    onClick={loadStorageFiles}
                    disabled={isLoadingFiles}
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-750 text-zinc-200 rounded text-xs font-bold transition-all cursor-pointer"
                  >
                    <RefreshCw className={`size-3.5 ${isLoadingFiles ? "animate-spin text-amber-500" : ""}`} />
                    <span>REFRESH BUCKET</span>
                  </button>
                </div>

                <div className="flex-grow overflow-auto border border-zinc-850 rounded-xl bg-zinc-950/40">
                  {isLoadingFiles ? (
                    <div className="py-20 text-center space-y-2">
                      <RefreshCw className="size-6 text-amber-500 animate-spin mx-auto" />
                      <p className="text-xs text-zinc-500">Querying storage bucket entries...</p>
                    </div>
                  ) : bucketFiles.length === 0 ? (
                    <div className="py-20 text-center space-y-2">
                      <FileAudio className="size-6 text-zinc-600 mx-auto" />
                      <p className="text-xs text-zinc-400">No files found in storage bucket "audio-tracks"</p>
                      <p className="text-[10px] text-zinc-600">Uploaded track files will automatically appear here once users submit audio.</p>
                    </div>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="bg-[#101014] text-[9.5px] uppercase text-zinc-500 border-b border-zinc-855 sticky top-0">
                        <tr>
                          <th className="p-3 pl-5">File Asset Name</th>
                          <th className="p-3">File Size</th>
                          <th className="p-3">Upload Date</th>
                          <th className="p-3 pr-5 text-right">Download / Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-900/60">
                        {bucketFiles.map((file) => (
                          <tr key={file.id || file.name} className="hover:bg-zinc-900/30 transition-all">
                            <td className="p-3 pl-5 font-bold text-zinc-200 truncate max-w-xs flex items-center space-x-2">
                              <FileAudio className="size-4 text-amber-500 shrink-0" />
                              <span className="truncate">{file.name}</span>
                            </td>
                            <td className="p-3 text-zinc-400">
                              {file.size ? (file.size / (1024 * 1024)).toFixed(2) + " MB" : "Unknown"}
                            </td>
                            <td className="p-3 text-zinc-500 text-[10px]">
                              {file.created_at ? new Date(file.created_at).toLocaleString() : "N/A"}
                            </td>
                            <td className="p-3 pr-5 text-right space-x-2">
                              {file.url && (
                                <a
                                  href={file.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={file.name}
                                  className="inline-flex items-center space-x-1 px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded text-[10px] font-bold transition-all"
                                >
                                  <Download className="size-3" />
                                  <span>DOWNLOAD</span>
                                </a>
                              )}
                              <button
                                onClick={() => handleDeleteStorageFile(file.name)}
                                className="p-1 hover:bg-red-500/10 text-zinc-600 hover:text-red-400 rounded transition-all inline-flex items-center"
                                title="Delete file from bucket"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: SQL DATABASE SCHEMA SCRIPT */}
            {adminTab === "sql" && (
              <div className="flex-grow flex flex-col overflow-hidden p-6 space-y-4 font-mono text-left">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-zinc-950 p-4 border border-zinc-855 rounded-xl gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-widest flex items-center space-x-2">
                      <Database className="size-4 text-amber-500" />
                      <span>PostgreSQL Database Schema &amp; Storage SQL Script</span>
                    </h3>
                    <p className="text-[10px] text-zinc-500">Copy or download this script to initialize Supabase tables, storage buckets, and RLS policies.</p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCopySql}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-750 text-zinc-200 rounded text-xs font-bold transition-all cursor-pointer"
                    >
                      {copiedSql ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5 text-amber-400" />}
                      <span>{copiedSql ? "COPIED TO CLIPBOARD" : "COPY SQL"}</span>
                    </button>

                    <button
                      onClick={handleDownloadSqlFile}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black rounded text-xs font-bold transition-all cursor-pointer shadow"
                    >
                      <Download className="size-3.5" />
                      <span>DOWNLOAD .SQL FILE</span>
                    </button>
                  </div>
                </div>

                <div className="flex-grow bg-[#050507] border border-zinc-850 rounded-xl p-4 overflow-auto font-mono text-[11px] text-emerald-400 leading-relaxed shadow-inner">
                  <pre className="whitespace-pre">{SQL_SCHEMA_STRING}</pre>
                </div>
              </div>
            )}

          </div>
        )}

      </div>

      {/* RENDER MODAL LIGHTBOX - PAYMENT SCREENSHOT PROOF ZOOMED */}
      {activeScreenshot && (
        <div className="fixed inset-0 bg-black/98 z-[100] flex flex-col items-center justify-center p-4">
          <div className="bg-[#0f0f12] max-w-2xl w-full p-3 border border-zinc-850 rounded-xl max-h-[85vh] overflow-y-auto shadow-2xl space-y-3">
            <div className="text-left p-2 border-b border-zinc-850 text-[10px] font-mono text-zinc-400 flex items-center justify-between uppercase">
              <span>UPI Payment Receipt &bull; {activeScreenshot.clientName}</span>
              <div className="flex items-center space-x-2">
                <a
                  href={activeScreenshot.url}
                  download={`receipt_${activeScreenshot.clientName.replace(/\s+/g, "_")}.png`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 bg-amber-500 text-black px-2.5 py-1 rounded text-[9.5px] font-bold cursor-pointer transition-all shadow"
                >
                  <Download className="size-3" />
                  <span>DOWNLOAD RECEIPT IMAGE</span>
                </a>
                <button 
                  type="button"
                  onClick={() => setActiveScreenshot(null)}
                  className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-all cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            
            <img 
              src={activeScreenshot.url} 
              alt="UPI payment screenshot receipt proof zoom display" 
              className="w-full h-auto object-contain mx-auto border border-zinc-850 rounded-lg shadow-inner max-h-[65vh]"
            />
          </div>
          <p className="text-[9.5px] font-mono text-zinc-600 mt-3 select-none">WAVMASTER SECURE GATEWAY LEDGER ENVELOPE AUDITOR</p>
        </div>
      )}

      {/* RENDER STATE EDIT POPUP */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/90 z-60 flex items-center justify-center p-4 animate-fade-in text-left">
          <div className="bg-[#0b0b0d] border border-zinc-850 rounded-xl p-6 max-w-md w-full relative shadow-2xl space-y-4">
            
            <button 
              onClick={() => setSelectedOrder(null)}
              className="absolute top-4 right-4 p-1 hover:bg-zinc-900 rounded text-zinc-500 hover:text-zinc-200 transition-all cursor-pointer"
            >
              <X className="size-4" />
            </button>

            <header className="space-y-1">
              <span className="text-[10px] font-mono text-amber-500 uppercase tracking-widest">Update order ticket state</span>
              <h4 className="text-xs font-mono font-bold text-zinc-100 uppercase truncate">
                {selectedOrder.client_name} - {selectedOrder.track_name.split("_").pop()}
              </h4>
            </header>

            <div className="space-y-3 font-mono">
              
              {/* Quick Preset Buttons */}
              <div className="space-y-1 border-t border-zinc-900 pt-3">
                <label className="text-[8.5px] text-zinc-500 uppercase tracking-wider font-bold">Action Quick-State Change</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, selectedOrder, "Pending Approval")}
                    className="py-1.5 bg-zinc-950 border border-zinc-900 rounded text-[9.5px] text-zinc-400 hover:border-amber-500/30 transition-all cursor-pointer"
                  >
                    Set Pending
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, selectedOrder, "Processing")}
                    className="py-1.5 bg-zinc-950 border border-zinc-900 rounded text-[9.5px] text-zinc-400 hover:border-blue-500/30 transition-all cursor-pointer"
                  >
                    Set Processing
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, selectedOrder, "Delivered")}
                    className="py-1.5 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded text-[9.5px] hover:bg-amber-500/15 transition-all text-center font-bold cursor-pointer"
                  >
                    Mark Delivered
                  </button>
                </div>
              </div>

              {/* Delivery specific fields */}
              <div className="space-y-2 border-t border-zinc-900 pt-3">
                <p className="text-[8.5px] text-zinc-500 uppercase font-bold tracking-widest leading-none">Complete &amp; Deliver Order details</p>
                
                <div className="space-y-1">
                  <label className="text-[8px] text-zinc-550 uppercase">Delivered Track URL link (e.g. Supabase, Drive link)</label>
                  <input 
                    type="text"
                    placeholder="e.g. https://supabase.co/storage/v1/object/public/final_master.wav"
                    value={deliveredUrl}
                    onChange={(e) => setDeliveredUrl(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-900 outline-none text-xs text-zinc-200 p-2 rounded focus:border-amber-500/30"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[8px] text-zinc-550 uppercase font-mono">Feedback Notes from the Audio Engineer</label>
                  <textarea 
                    placeholder="e.g. Mastered through analog SSL bus compressor. Sub-rumble cleared, high air shimmer boosted...Enjoy!"
                    value={engineerNotes}
                    onChange={(e) => setEngineerNotes(e.target.value)}
                    rows={3}
                    className="w-full bg-zinc-950 border border-zinc-900 outline-none text-xs text-zinc-200 p-2 rounded focus:border-amber-500/30 font-sans"
                  />
                </div>
              </div>

            </div>

            <button
              type="button"
              onClick={() => updateOrderStatus(selectedOrder.id, selectedOrder, "Delivered")}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-mono font-bold text-[10px] uppercase tracking-widest rounded transition-all cursor-pointer flex items-center justify-center space-x-1"
            >
              <Send className="size-3.5" />
              <span>DELIVER COMPLETED WAV RECORD &bull; COMPLETE</span>
            </button>

          </div>
        </div>
      )}

    </div>
  );
};
