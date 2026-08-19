import React, { useState, useEffect, useRef } from "react";
import { PaymentModal } from "./PaymentModal";
import { 
  UploadCloud, 
  Clock, 
  CreditCard, 
  DollarSign, 
  CheckCircle2, 
  ShoppingBag, 
  Trash2, 
  AlertCircle, 
  Lock, 
  HelpCircle,
  X,
  Sparkles,
  Zap,
  Check,
  Music,
  User,
  Mail,
  FileText,
  MessageSquare,
  ShieldCheck
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

interface MixOrder {
  id: string;
  clientName: string;
  clientEmail: string;
  fileName: string;
  fileSize: string;
  notes: string;
  referenceUrl: string;
  serviceType: "mastering" | "mixing";
  amount: number;
  createdAt: string;
  deliveryDeadline: string; // ISO string 48h from now
  status: "In Queue" | "Assigning Engineer" | "Analogue Summing" | "Fine-tuning Mix" | "Final Polish" | "Completed";
}

export const ProfessionalDesk: React.FC = () => {
  // Order list backed by localStorage
  const [orders, setOrders] = useState<MixOrder[]>([]);
  
  // Staged Order form states
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [serviceType, setServiceType] = useState<"mastering" | "mixing">("mastering");
  const [speed, setSpeed] = useState<"standard" | "express">("standard");
  const [dragActive, setDragActive] = useState(false);
  
  // Checkout Modal triggers
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"upi">("upi");
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentStep, setPaymentStep] = useState(0);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  
  const [cardCheckChecked, setCardCheckChecked] = useState(true);

  // Form errors
  const [errorText, setErrorText] = useState("");

  // Live countdown update states
  const [now, setNow] = useState<number>(Date.now());

  // Payment screenshot upload states
  const [payScreenshot, setPayScreenshot] = useState<string | null>(null);
  const [upiTxnId, setUpiTxnId] = useState("");
  const [screenshotDragActive, setScreenshotDragActive] = useState(false);

  // Load orders from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("wavmaster_professional_orders");
      if (saved) {
        setOrders(JSON.parse(saved));
      }
    } catch (e) {
      console.error("Failed to load local orders:", e);
    }
  }, []);

  // Update timer ticks every second
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Sync to local storage
  const syncOrders = (updated: MixOrder[]) => {
    setOrders(updated);
    try {
      localStorage.setItem("wavmaster_professional_orders", JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to save local orders:", e);
    }
  };

  // Drag and drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (serviceType === "mastering" && file.size > 50 * 1024 * 1024) {
        setErrorText("File size exceeds the 50MB limit for mastering. Please upload a file under 50MB, or select our professional Mixing service.");
        return;
      }
      setStagedFile(file);
      setErrorText("");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (serviceType === "mastering" && file.size > 50 * 1024 * 1024) {
        setErrorText("File size exceeds the 50MB limit for mastering. Please upload a file under 50MB, or select our professional Mixing service.");
        return;
      }
      setStagedFile(file);
      setErrorText("");
    }
  };

  const getPrice = () => {
    return serviceType === "mastering" ? 199 : 999;
  };

  // Validate inputs before checkout
  const handleInitiateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      setErrorText("Please provide your name.");
      return;
    }
    if (!clientEmail.trim() || !clientEmail.includes("@")) {
      setErrorText("Please provide a valid email address.");
      return;
    }
    if (serviceType === "mastering" && !stagedFile) {
      setErrorText("Please upload your unmastered WAV audio file (Max 50MB) for mastering.");
      return;
    }
    setErrorText("");
    setIsCheckoutOpen(true);
    setPaymentSuccess(false);
    setPaymentStep(0);
    setIsProcessing(false);
  };

  // Payment process simulation steps
  const steps_messages = [
    "Establishing encrypted SSL connection...",
    serviceType === "mastering" 
      ? "Validating raw unmastered WAV audio track parameters..." 
      : "Staging mixing sessions metadata details...",
    "Routing secured transaction with payment gateway...",
    `Authorizing ₹${serviceType === "mastering" ? 199 : 999}.00 INR on secure gateway ledger...`,
    "Synchronizing studio queue & generating Order Ticket..."
  ];

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setPaymentStep(0);

    // Save order data inside the database
    const orderId = `WM-${Math.floor(1000 + Math.random() * 9000)}`;
    const inputFn = serviceType === "mastering" 
      ? (stagedFile?.name || "unmastered_track.wav") 
      : (stagedFile?.name || "Stems sent via Email/WhatsApp");
    
    // Save to Supabase Cloud DB
    try {
      await supabase.from("orders").insert({
        client_name: clientName,
        client_email: clientEmail,
        type: "PRO",
        style: serviceType,
        genre: "Professional Desk",
        track_name: inputFn,
        price: getPrice(),
        status: "Pending Approval",
        payment_screenshot: payScreenshot,
        upi_txn_id: upiTxnId
      });
    } catch (err) {
      console.warn("Could not insert pro order into Supabase:", err);
    }

    // Save to redundant local storage of all orders
    try {
      const globalOrders = JSON.parse(localStorage.getItem("wavmaster_orders") || "[]");
      globalOrders.push({
        id: orderId,
        created_at: new Date().toISOString(),
        client_name: clientName,
        client_email: clientEmail,
        type: "PRO",
        style: serviceType,
        genre: "Professional Desk",
        track_name: inputFn,
        price: getPrice(),
        status: "Pending Approval",
        payment_screenshot: payScreenshot,
        upi_txn_id: upiTxnId
      });
      localStorage.setItem("wavmaster_orders", JSON.stringify(globalOrders));
    } catch (err) {
      console.warn("Could not write global orders local backup:", err);
    }

    const runSimulation = (step: number) => {
      if (step < steps_messages.length) {
        setTimeout(() => {
          setPaymentStep(step + 1);
          runSimulation(step + 1);
        }, 1100);
      } else {
        // Success code path
        const targetDeadline = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
        
        const newOrder: MixOrder = {
          id: orderId,
          clientName,
          clientEmail,
          fileName: inputFn,
          fileSize: serviceType === "mastering" && stagedFile 
            ? (stagedFile.size / (1024 * 1024)).toFixed(1) + " MB" 
            : "Stems Submission",
          notes,
          referenceUrl,
          serviceType,
          amount: getPrice(),
          createdAt: new Date().toISOString(),
          deliveryDeadline: targetDeadline,
          status: "In Queue"
        };

        const updated = [newOrder, ...orders];
        syncOrders(updated);

        setPaymentSuccess(true);
        setIsProcessing(false);

        // Reset inputs & screenshot upload states
        setClientName("");
        setClientEmail("");
        setStagedFile(null);
        setNotes("");
        setReferenceUrl("");
        setPayScreenshot(null);
        setUpiTxnId("");
      }
    };

    runSimulation(0);
  };

  // Helper to draw live countdown text or dynamic tags
  const getRemainingTimeText = (deadlineStr: string) => {
    const deadline = new Date(deadlineStr).getTime();
    const diff = deadline - now;
    if (diff <= 0) {
      return "Delivering shortly";
    }

    const hrs = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((diff % (1000 * 60)) / 1000);

    return `${hrs}h ${mins}m ${secs}s left`;
  };

  // Delete/Cancel Order Simulator for user convenience
  const handleDeleteOrder = (id: string) => {
    if (confirm("Are you sure you want to cancel this mock professional order?")) {
      const filtered = orders.filter(o => o.id !== id);
      syncOrders(filtered);
    }
  };

  return (
    <div id="professional-mix-master-section" className="space-y-6">
      
      {/* Prime order panel card */}
      <div className="bg-[#0c0c0e] border border-zinc-805 rounded-xl p-5 shadow-2xl relative overflow-hidden flex flex-col text-left">
        
        {/* Dynamic studio glowing light status bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600" />
        
        {/* Head */}
        <div className="mb-4">
          <div className="flex items-center space-x-2">
            <Sparkles className="size-4 text-amber-500 animate-pulse" />
            <span className="text-xs font-mono font-bold tracking-widest text-[#f59e0b] uppercase">
              100% HUMAN STUDIO LEVEL
            </span>
          </div>
          <h2 className="text-lg font-display font-bold text-zinc-100 uppercase tracking-tight mt-1">
            Pro Mix &amp; Master Desk
          </h2>
          <p className="text-[11px] font-mono text-zinc-400 leading-normal mt-1 border-b border-zinc-900 pb-3">
            Hand-crafted stem treatment and mastering of your sessions meticulously handled by expert human audio professionals. Each sound is summed through high-grade analogue rack gear. Includes vocal carving, precise phase alignment, dynamic stereo contouring, and ultimate commercial loudness matching.
          </p>
        </div>

        {/* New Interactive Service Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <button
            type="button"
            onClick={() => {
              setServiceType("mastering");
              setStagedFile(null);
              setErrorText("");
            }}
            className={`p-4 rounded-xl border text-left transition-all relative ${
              serviceType === "mastering" 
                ? "border-amber-500 bg-amber-500/5 shadow-[0_0_15px_rgba(245,158,11,0.15)]" 
                : "border-zinc-850 bg-zinc-950/40 hover:bg-zinc-950/60 hover:border-zinc-805"
            }`}
          >
            {serviceType === "mastering" && (
              <div className="absolute top-2 right-2 bg-amber-500 text-black font-mono font-black text-[8px] px-1.5 py-0.5 rounded uppercase">
                selected
              </div>
            )}
            <div className="text-[10px] font-mono text-zinc-550 mb-1 uppercase tracking-wider font-bold">PRO LEVEL SERVICE</div>
            <h4 className="text-sm font-sans font-extrabold text-zinc-100 uppercase tracking-wide">
              Professional Human Mastering
            </h4>
            <div className="flex items-baseline space-x-1 mt-1.5">
              <span className="text-xl font-display font-black text-amber-500">₹199</span>
              <span className="text-[9px] font-mono text-zinc-400 font-bold">RUPEES / TRACK</span>
            </div>
            <p className="text-[10px] text-zinc-400 mt-2 leading-relaxed">
              Processed manually by seasoned human professional audio engineers. Includes multi-band stereo balance, surgical EQ, warm analogue saturators, and final high-fidelity summing. Delivered in 48 hours.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setServiceType("mixing");
              setStagedFile(null);
              setErrorText("");
            }}
            className={`p-4 rounded-xl border text-left transition-all relative ${
              serviceType === "mixing" 
                ? "border-amber-500 bg-amber-500/5 shadow-[0_0_15px_rgba(245,158,11,0.15)]" 
                : "border-zinc-850 bg-zinc-950/40 hover:bg-zinc-950/60 hover:border-zinc-805"
            }`}
          >
            {serviceType === "mixing" && (
              <div className="absolute top-2 right-2 bg-amber-500 text-black font-mono font-black text-[8px] px-1.5 py-0.5 rounded uppercase">
                selected
              </div>
            )}
            <div className="text-[10px] font-mono text-zinc-550 mb-1 uppercase tracking-wider font-bold">PRO LEVEL SERVICE</div>
            <h4 className="text-sm font-sans font-extrabold text-zinc-100 uppercase tracking-wide">
              Custom Stems Mixing
            </h4>
            <div className="flex items-baseline space-x-1 mt-1.5">
              <span className="text-xl font-display font-black text-amber-500">₹999</span>
              <span className="text-[9px] font-mono text-zinc-400 font-bold">RUPEES FLAT RATE</span>
            </div>
            <p className="text-[10px] text-zinc-400 mt-2 leading-relaxed">
              Full multi-track treatment. Submit stems via <span className="text-amber-500 font-bold">Email / WhatsApp</span>. Active vocal timing, instrument summing &amp; hybrid analogue processing. Delivered in 48 hours.
            </p>
          </button>
        </div>

        {/* Action Order Stage Form */}
        <form onSubmit={handleInitiateOrder} className="space-y-4">
          
          {/* File Upload / Contact Submission Protocol area */}
          <div className="space-y-1.5">
            {serviceType === "mastering" ? (
              <>
                 <label className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider block font-bold">
                   1. Raw Unmastered mix (Max 50MB WAV / MP3) <span className="text-amber-500">*</span>
                 </label>
                 <div 
                   onDragEnter={handleDrag}
                   onDragOver={handleDrag}
                   onDragLeave={handleDrag}
                   onDrop={handleDrop}
                   className={`border-2 border-dashed rounded-lg p-5 text-center transition-all cursor-pointer relative ${
                     dragActive 
                       ? "border-amber-500 bg-amber-500/5" 
                       : stagedFile 
                         ? "border-emerald-500/40 bg-emerald-500/2" 
                         : "border-zinc-850 hover:border-zinc-700 bg-zinc-950/40"
                   }`}
                 >
                   <input 
                     type="file" 
                     id="mix-stem-file-upload"
                     onChange={handleFileSelect}
                     className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                     accept=".wav,.mp3,.aiff,.aif,.flac"
                   />

                   <div className="flex flex-col items-center justify-center space-y-1.5">
                     {stagedFile ? (
                       <>
                         <div className="p-2 rounded bg-emerald-500/10 text-emerald-400">
                           <CheckCircle2 className="size-5" />
                         </div>
                         <p className="text-xs font-mono font-bold text-zinc-200 mt-1 truncate max-w-xs">
                           {stagedFile.name}
                         </p>
                         <p className="text-[10px] font-mono text-zinc-500">
                           {(stagedFile.size / (1024 * 1024)).toFixed(2)} MB // Staged Successfully
                         </p>
                       </>
                     ) : (
                       <>
                         <div className="p-2.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
                           <UploadCloud className="size-5 text-zinc-400 group-hover:text-amber-500/80 transition-all" />
                         </div>
                         <p className="text-xs font-mono font-bold text-zinc-300">
                           Drag &amp; Drop Unmastered Track
                         </p>
                         <p className="text-[10px] font-mono text-zinc-500">
                           Supports standard WAV, AIFF, MP3 up to 50MB
                         </p>
                       </>
                     )}
                   </div>
                 </div>
              </>
            ) : (
              <div className="space-y-3">
                 <label className="text-[10px] font-mono text-[#f59e0b] uppercase tracking-wider block font-bold">
                   1. Multi-Track Submission Guidelines
                 </label>
                 
                 <div className="bg-[#0e0e11] border border-zinc-850 rounded-xl p-4 space-y-3">
                    <p className="text-[11px] text-zinc-300 leading-relaxed font-sans">
                      Because multi-track stems and full session folders are typically very large, we do not require uploads directly on this web client. Instead, please forward your stems link via one of our secure direct lines:
                    </p>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                      <a 
                        href="mailto:wavoralive@gmail.com?subject=WavMaster%20Mixing%20Stems&body=Hello%20WavMaster!%20I'd%20love%20to%20send%20stems%2520reference%2520link%2520for%2520my%2520mixing%2520package:"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center space-x-2 py-2 px-3 bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 rounded-lg text-zinc-300 hover:text-zinc-100 transition-all cursor-pointer"
                      >
                        <Mail className="size-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">wavoralive@gmail.com</span>
                      </a>
                      
                      <a 
                        href="https://wa.me/919452470331?text=Hi%20Wavora%20Live!%20I'd%20like%20to%20send%20stems%20for%2520my%2520WavMaster%2520mixing%2520order."
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center space-x-2 py-2 px-3 bg-zinc-950 border border-zinc-800 hover:border-emerald-500/50 rounded-lg text-zinc-300 hover:text-zinc-100 transition-all cursor-pointer"
                      >
                        <MessageSquare className="size-3.5 text-emerald-550 shrink-0" />
                        <span>WhatsApp: 9452470331</span>
                      </a>
                    </div>
                    
                    <p className="text-[10px] text-zinc-500 leading-normal font-sans italic">
                      * Packing tip: Consolidate your track stems as a ZIP file, host it on WeTransfer, Google Drive, or Dropbox, and paste the URL in the reference link input below!
                    </p>
                 </div>
              </div>
            )}
          </div>

          {/* Core Info Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-zinc-400 uppercase block font-bold">
                Client Name <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-2.5 top-2.5 size-3.5 text-zinc-500" />
                <input 
                  type="text"
                  required
                  placeholder="e.g., Jimmy Page"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 focus:border-amber-500/50 outline-none text-xs text-zinc-100 p-2 pl-8.5 rounded font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono text-zinc-400 uppercase block font-bold">
                Email Address <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-2.5 top-2.5 size-3.5 text-zinc-500" />
                <input 
                  type="email"
                  required
                  placeholder="e.g., mail@recordlabel.com"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 focus:border-amber-500/50 outline-none text-xs text-zinc-100 p-2 pl-8.5 rounded font-mono"
                />
              </div>
            </div>
          </div>

          {/* Staging Notes & Details */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono text-zinc-400 uppercase block font-bold">
              Mixing Instructions &amp; Vibe references
            </label>
            <div className="relative">
              <MessageSquare className="absolute left-2.5 top-2.5 size-3.5 text-zinc-500" />
              <textarea 
                placeholder="Give notes (e.g., 'Compress the bass tighter, add glowing tape delays on second chorus, reference: Tame Impala...')"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full bg-zinc-950 border border-zinc-850 focus:border-amber-500/50 outline-none text-xs text-zinc-100 p-2 pl-8.5 rounded font-mono leading-normal resize-none"
              />
            </div>
          </div>

          {/* Reference url */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono text-zinc-400 uppercase block font-bold">
              Reference track link / Streaming Link
            </label>
            <input 
              type="url"
              placeholder="e.g., https://spotify.com/track/..."
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-850 focus:border-amber-500/50 outline-none text-xs text-zinc-100 p-2 rounded font-mono"
            />
          </div>

          {/* Validation display error */}
          {errorText && (
            <div className="p-2.5 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] font-mono flex items-center space-x-2">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{errorText}</span>
            </div>
          )}

          {/* Giant Interactive Pricing trigger button */}
          <button
            type="submit"
            className="w-full mt-2 py-3 bg-amber-500 text-black font-display font-black text-xs uppercase tracking-widest rounded-lg shadow-[0_0_20px_rgba(245,158,11,0.25)] hover:bg-amber-400 hover:shadow-[0_0_30px_rgba(245,158,11,0.45)] transition-all cursor-pointer flex items-center justify-center space-x-2"
          >
            <ShoppingBag className="size-4" />
            <span>SUBMIT {serviceType === "mastering" ? "MASTERING" : "MIXING"} ORDER &bull; ₹{getPrice()} INR</span>
          </button>

          <p className="text-[8px] font-mono text-zinc-500 text-center leading-normal">
            Secure billing encrypted with standard SSL protocols. Satisfaction guaranteed or 100% money back.
          </p>

        </form>
      </div>

      {/* Active Orders Dashboard tracking counting times */}
      {orders.length > 0 && (
        <div className="bg-[#0c0c0e] border border-zinc-800 rounded-xl p-5 shadow-xl text-left">
          <div className="flex items-center justify-between mb-4 border-b border-zinc-900 pb-2.5">
            <h3 className="text-xs font-mono font-bold tracking-widest text-zinc-100 uppercase flex items-center space-x-2">
              <Clock className="size-4 text-amber-500 animate-[pulse_2s_infinite]" />
              <span>Active Studio Progress ({orders.length})</span>
            </h3>
            <span className="text-[9px] font-mono bg-amber-500/10 border border-amber-500/30 text-amber-500 rounded px-1.5 py-0.5 font-bold animate-pulse">
              LIVE TIMER
            </span>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {orders.map((ord) => {
              const remainingText = getRemainingTimeText(ord.deliveryDeadline);
              const isExpired = new Date(ord.deliveryDeadline).getTime() <= now;

              return (
                <div 
                  key={ord.id}
                  className="p-3 bg-zinc-950 border border-zinc-900 rounded-lg space-y-2.5 relative hover:border-zinc-800 transition-all"
                >
                  <div className="flex justify-between items-start gap-1">
                    <div>
                      <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-widest bg-zinc-900 border border-zinc-800 px-1 py-0.5 rounded">
                        TICKET: {ord.id}
                      </span>
                      <h4 className="font-mono text-[11px] font-bold text-[#f59e0b] tracking-wider mt-1 truncate max-w-[180px]" title={ord.fileName}>
                        {ord.fileName}
                      </h4>
                      <p className="text-[9px] text-zinc-400 font-sans mt-0.5">
                        Client: <span className="font-mono font-bold">{ord.clientName}</span> ({ord.clientEmail})
                      </p>
                    </div>

                    <button
                      onClick={() => handleDeleteOrder(ord.id)}
                      className="p-1 rounded text-zinc-700 hover:text-red-400 hover:bg-zinc-900 transition-all"
                      title="Cancel simulated order"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>

                  {/* Operational status trackers */}
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-zinc-900 text-[10px] font-mono">
                    <div className="space-y-0.5">
                      <div className="text-zinc-500 uppercase tracking-wider text-[8px]">ENGINEER PIPELINE</div>
                      <div className="text-amber-500 font-bold flex items-center space-x-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping shrink-0" />
                        <span className="truncate">Analogue summing</span>
                      </div>
                    </div>

                    <div className="space-y-0.5 text-right">
                      <div className="text-zinc-500 uppercase tracking-wider text-[8px]">EST. studio Print OUT</div>
                      <div className={`font-bold ${isExpired ? "text-emerald-500 animate-pulse" : "text-zinc-200"}`}>
                        {remainingText}
                      </div>
                    </div>
                  </div>

                  {/* Staged stems metadata block */}
                  <div className="bg-zinc-900/40 border border-zinc-900 rounded p-2 text-[9px] font-mono text-zinc-500 space-y-1">
                    <div className="flex justify-between flex-wrap gap-1">
                      <div><span className="text-zinc-400 font-bold">Service:</span> <span className="text-zinc-350">{ord.serviceType === "mastering" ? "Professional Mastering" : "Custom stems hybrid mixing"}</span></div>
                      <div className="text-amber-500 font-bold">₹{ord.amount} INR</div>
                    </div>
                    <div>
                      <span className="text-zinc-400 font-bold">Filesize:</span> {ord.fileSize}
                    </div>
                    {ord.notes && (
                      <div className="truncate" title={ord.notes}>
                        <span className="text-zinc-400 font-bold">Directions:</span> &ldquo;{ord.notes}&rdquo;
                      </div>
                    )}
                    {ord.referenceUrl && (
                      <div className="truncate" title={ord.referenceUrl}>
                        <span className="text-zinc-400 font-bold">Reference:</span> {ord.referenceUrl}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* OPTIMIZED DYNAMIC SECURE CHECKOUT MODAL */}
      <PaymentModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        title={serviceType === "mastering" ? "Analogue Summing Checkout" : "Hybrid Stems Mix Checkout"}
        serviceType={serviceType === "mastering" ? "pro_master" : "pro_mix"}
        trackName={stagedFile ? stagedFile.name : `${clientName || "Client"}_Stems_Package.zip`}
        price={getPrice()}
        clientName={clientName}
        clientEmail={clientEmail}
        onPaymentSuccess={async (paymentData) => {
          const orderId = "order_" + Math.random().toString(36).substring(2, 9);
          const inputFn = stagedFile ? stagedFile.name : `${paymentData.clientName}_Stems_Package.zip`;

          // 1. Write to Supabase database
          try {
            await supabase.from("orders").insert({
              id: orderId,
              client_name: paymentData.clientName,
              client_email: paymentData.clientEmail,
              type: "PRO",
              style: serviceType,
              genre: "Professional Desk",
              track_name: inputFn,
              price: getPrice(),
              status: "Pending Approval",
              payment_screenshot: paymentData.screenshotDataUrl,
              upi_txn_id: paymentData.upiTxnId
            });
          } catch (err) {
            console.warn("Could not insert pro order into Supabase:", err);
          }

          // 2. Save to redundant local storage of all orders
          try {
            const globalOrders = JSON.parse(localStorage.getItem("wavmaster_orders") || "[]");
            globalOrders.push({
              id: orderId,
              created_at: new Date().toISOString(),
              client_name: paymentData.clientName,
              client_email: paymentData.clientEmail,
              type: "PRO",
              style: serviceType,
              genre: "Professional Desk",
              track_name: inputFn,
              price: getPrice(),
              status: "Pending Approval",
              payment_screenshot: paymentData.screenshotDataUrl,
              upi_txn_id: paymentData.upiTxnId
            });
            localStorage.setItem("wavmaster_orders", JSON.stringify(globalOrders));
          } catch (err) {
            console.warn("Could not write global orders local backup:", err);
          }

          const targetDeadline = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
          
          const newOrder: MixOrder = {
            id: orderId,
            clientName: paymentData.clientName,
            clientEmail: paymentData.clientEmail,
            fileName: inputFn,
            fileSize: serviceType === "mastering" && stagedFile 
              ? (stagedFile.size / (1024 * 1024)).toFixed(1) + " MB" 
              : "Stems Submission",
            notes,
            referenceUrl,
            serviceType,
            amount: getPrice(),
            createdAt: new Date().toISOString(),
            deliveryDeadline: targetDeadline,
            status: "In Queue"
          };

          const updated = [newOrder, ...orders];
          syncOrders(updated);

          setPaymentSuccess(true);
          setIsCheckoutOpen(false);

          // Reset inputs
          setClientName("");
          setClientEmail("");
          setStagedFile(null);
          setNotes("");
          setReferenceUrl("");
          setPayScreenshot(null);
          setUpiTxnId("");
        }}
      />

      {/* SUCCESS CONFIRMATION MODAL */}
      {paymentSuccess && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-[#0b0b0e] border border-emerald-500/40 rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto animate-bounce">
              <Check className="size-6" />
            </div>
            
            <div className="space-y-1">
              <h4 className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-widest">
                Order Confirmed &bull; In Queue
              </h4>
              <p className="text-[10px] font-mono text-zinc-300 leading-normal">
                {serviceType === "mastering" 
                  ? "Your audio track is assigned to the analogue hardware console. You will receive your master print via email within 48 hours."
                  : "Your mixing booking is confirmed. Please forward your multi-track stems ZIP links directly to wavoralive@nyes or WhatsApp."}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPaymentSuccess(false)}
              className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-750 text-zinc-100 font-mono font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
            >
              Back to Studio Desk
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
