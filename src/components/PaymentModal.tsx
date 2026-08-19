import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import { 
  X, 
  Check, 
  Copy, 
  UploadCloud, 
  Trash2, 
  ShieldCheck, 
  Lock, 
  Smartphone, 
  FileText, 
  ArrowRight,
  ExternalLink,
  Sparkles,
  Info
} from "lucide-react";

export interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  serviceType: "ai_master" | "pro_master" | "pro_mix";
  trackName: string;
  price: number; // in INR
  clientName?: string;
  clientEmail?: string;
  onPaymentSuccess: (paymentData: {
    clientName: string;
    clientEmail: string;
    upiTxnId: string;
    screenshotDataUrl: string | null;
  }) => Promise<void> | void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  title,
  serviceType,
  trackName,
  price,
  clientName: initialName = "",
  clientEmail: initialEmail = "",
  onPaymentSuccess,
}) => {
  const [name, setName] = useState<string>(initialName);
  const [email, setEmail] = useState<string>(initialEmail);
  const [upiTxnId, setUpiTxnId] = useState<string>("");
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [copiedVpa, setCopiedVpa] = useState<boolean>(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"pay" | "verify">("pay");

  const vpaAddress = "wavoralive@nyes";
  const payeeName = "WavMaster Studio";
  const transactionNote = `WavMaster ${serviceType.toUpperCase()} - ${trackName.slice(0, 20)}`;
  
  // Real UPI deep link for Android/iOS UPI applications
  const upiIntentUri = `upi://pay?pa=${encodeURIComponent(vpaAddress)}&pn=${encodeURIComponent(payeeName)}&am=${price}&cu=INR&tn=${encodeURIComponent(transactionNote)}`;

  useEffect(() => {
    if (initialName) setName(initialName);
    if (initialEmail) setEmail(initialEmail);
  }, [initialName, initialEmail]);

  // Generate dynamic high-contrast scannable QR Code
  useEffect(() => {
    if (isOpen) {
      QRCode.toDataURL(upiIntentUri, {
        width: 320,
        margin: 1,
        color: {
          dark: "#0a0a0c",
          light: "#ffffff",
        },
        errorCorrectionLevel: "H",
      })
        .then((url) => setQrCodeUrl(url))
        .catch((err) => console.error("QR Code Error:", err));
    }
  }, [isOpen, upiIntentUri]);

  if (!isOpen) return null;

  const handleCopyVpa = () => {
    navigator.clipboard.writeText(vpaAddress);
    setCopiedVpa(true);
    setTimeout(() => setCopiedVpa(false), 2500);
  };

  const handleFileSelect = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please upload a valid image file (PNG, JPG, JPEG, WEBP)");
      return;
    }
    setErrorMsg("");
    const reader = new FileReader();
    reader.onloadend = () => {
      setScreenshot(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!name.trim()) {
      setErrorMsg("Please enter your name for the master license.");
      setActiveTab("verify");
      return;
    }

    if (!email.trim() || !email.includes("@")) {
      setErrorMsg("Please enter a valid email address for delivery.");
      setActiveTab("verify");
      return;
    }

    setIsSubmitting(true);
    try {
      await onPaymentSuccess({
        clientName: name.trim(),
        clientEmail: email.trim(),
        upiTxnId: upiTxnId.trim(),
        screenshotDataUrl: screenshot,
      });
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to finalize payment. Please retry.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/85 backdrop-blur-md animate-fade-in">
      <div 
        className="relative w-full max-w-2xl max-h-[90vh] bg-[#0c0c0f] border border-zinc-800 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#111116] border-b border-zinc-800/80 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-inner">
              <Lock className="size-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-xs sm:text-sm font-mono font-bold text-zinc-100 uppercase tracking-wider">
                  {title || "Secure Checkout"}
                </h3>
                <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                  ₹{price} INR
                </span>
              </div>
              <p className="text-[10px] font-mono text-zinc-400 truncate max-w-[240px] sm:max-w-md">
                Track: <span className="text-zinc-200">{trackName || "master_track.wav"}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-all border border-zinc-800 cursor-pointer"
            title="Close Checkout"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="flex md:hidden border-b border-zinc-800 bg-[#09090b] text-xs font-mono">
          <button
            type="button"
            onClick={() => setActiveTab("pay")}
            className={`flex-1 py-2.5 text-center font-bold transition-all border-b-2 ${
              activeTab === "pay"
                ? "border-amber-500 text-amber-400 bg-amber-500/5"
                : "border-transparent text-zinc-500 hover:text-zinc-300"
            }`}
          >
            1. Scan & Pay (₹{price})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("verify")}
            className={`flex-1 py-2.5 text-center font-bold transition-all border-b-2 ${
              activeTab === "verify"
                ? "border-amber-500 text-amber-400 bg-amber-500/5"
                : "border-transparent text-zinc-500 hover:text-zinc-300"
            }`}
          >
            2. Client & Proof
          </button>
        </div>

        {/* Modal Main Content (2-Column Grid on Desktop) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
          
          {/* Left Column: QR Code & UPI Information */}
          <div className={`md:col-span-6 space-y-4 ${activeTab === "pay" ? "block" : "hidden md:block"}`}>
            
            {/* QR Card Container */}
            <div className="bg-[#070709] border border-zinc-800 rounded-xl p-4 text-center space-y-3 relative shadow-inner">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 border-b border-zinc-850 pb-2">
                <span className="flex items-center space-x-1.5">
                  <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-zinc-300 font-bold uppercase">INSTANT UPI QR</span>
                </span>
                <span className="text-amber-400 font-bold">₹{price}.00</span>
              </div>

              {/* Dynamic QR Display with Corner Highlights */}
              <div className="relative inline-block mx-auto p-2 bg-white rounded-xl shadow-xl">
                {qrCodeUrl ? (
                  <img
                    src={qrCodeUrl}
                    alt="UPI Payment QR Code"
                    className="w-40 h-40 sm:w-44 sm:h-44 object-contain rounded-lg"
                  />
                ) : (
                  <div className="w-40 h-40 flex items-center justify-center bg-zinc-100 text-zinc-400 text-xs font-mono">
                    Generating QR...
                  </div>
                )}
                {/* Visual center branding */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-8 h-8 rounded-full bg-amber-500 border-2 border-white flex items-center justify-center shadow-md">
                    <span className="text-black font-black text-[10px] italic">WM</span>
                  </div>
                </div>
              </div>

              {/* Mobile Direct Pay Button */}
              <a
                href={upiIntentUri}
                className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-zinc-900 hover:bg-zinc-850 border border-zinc-750 text-zinc-200 hover:text-white rounded-lg text-[11px] font-mono font-bold transition-all shadow cursor-pointer md:hidden"
              >
                <Smartphone className="size-3.5 text-amber-400" />
                <span>Open UPI App (GPay / PhonePe / Paytm)</span>
                <ExternalLink className="size-3 text-zinc-400" />
              </a>

              {/* Supported UPI Apps Pills */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[9px] font-mono text-zinc-400">
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">Google Pay</span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">PhonePe</span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">Paytm</span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">BHIM / CRED</span>
              </div>
            </div>

            {/* Merchant UPI ID Box with 1-Click Copy */}
            <div className="bg-[#070709] border border-zinc-800 rounded-xl p-3.5 space-y-2">
              <div className="flex justify-between items-center text-[10px] font-mono text-zinc-400">
                <span>MERCHANT UPI ID (VPA):</span>
                {copiedVpa && (
                  <span className="text-emerald-400 font-bold text-[9px] animate-pulse flex items-center space-x-1">
                    <Check className="size-3" />
                    <span>COPIED TO CLIPBOARD!</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between bg-zinc-950 border border-amber-500/25 rounded-lg px-3 py-2">
                <span className="font-mono font-bold text-amber-400 text-xs sm:text-sm tracking-wider">
                  {vpaAddress}
                </span>
                <button
                  type="button"
                  onClick={handleCopyVpa}
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-mono font-bold transition-all cursor-pointer"
                  title="Copy UPI ID"
                >
                  <Copy className="size-3" />
                  <span>{copiedVpa ? "COPIED" : "COPY"}</span>
                </button>
              </div>

              <p className="text-[9px] font-mono text-zinc-500 leading-normal">
                Scan via any banking app or transfer ₹{price} directly to <strong className="text-zinc-300">{vpaAddress}</strong>.
              </p>
            </div>

            {/* Mobile "Next" step trigger */}
            <button
              type="button"
              onClick={() => setActiveTab("verify")}
              className="w-full py-2.5 bg-zinc-850 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg text-xs font-mono font-bold flex items-center justify-center space-x-2 md:hidden cursor-pointer"
            >
              <span>Next: Enter Details & Proof</span>
              <ArrowRight className="size-3.5 text-amber-400" />
            </button>
          </div>

          {/* Right Column: Customer Details & Screenshot Proof Form */}
          <form 
            onSubmit={handleSubmit}
            className={`md:col-span-6 space-y-3.5 flex flex-col justify-between ${activeTab === "verify" ? "block" : "hidden md:flex"}`}
          >
            <div className="space-y-3">
              
              {/* Order Summary Pill */}
              <div className="bg-[#070709] border border-zinc-800 rounded-xl p-3 text-[10px] font-mono space-y-1.5">
                <div className="flex justify-between text-zinc-400">
                  <span>SERVICE:</span>
                  <span className="text-zinc-200 font-bold uppercase">
                    {serviceType === "ai_master" 
                      ? "AI Neural Master WAV" 
                      : serviceType === "pro_master" 
                      ? "Pro Analogue Master (48hr)" 
                      : "Stems Mix & Master (48hr)"}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>FORMAT:</span>
                  <span className="text-zinc-200">24-bit / 48kHz Broadcast WAV</span>
                </div>
                <div className="flex justify-between border-t border-zinc-800/80 pt-1.5 text-xs font-bold">
                  <span className="text-amber-500">PAYABLE TOTAL:</span>
                  <span className="text-amber-400">₹{price}.00 INR</span>
                </div>
              </div>

              {/* Form Input: Name */}
              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-zinc-400 uppercase tracking-wider flex items-center space-x-1">
                  <span>1. Full Name / Artist Alias</span>
                  <span className="text-amber-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Jimmy Page"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#070709] border border-zinc-800 focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 outline-none transition-all"
                />
              </div>

              {/* Form Input: Email */}
              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-zinc-400 uppercase tracking-wider flex items-center space-x-1">
                  <span>2. Delivery Email Address</span>
                  <span className="text-amber-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. producer@studiolabel.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#070709] border border-zinc-800 focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 outline-none transition-all"
                />
              </div>

              {/* Form Input: UPI Ref / UTR (Optional) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-[9px] font-mono font-bold text-zinc-400 uppercase tracking-wider">
                    3. UPI Ref / UTR No. (Optional)
                  </label>
                  <span className="text-[8px] font-mono text-zinc-500">12 digits</span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. 423987123456"
                  value={upiTxnId}
                  onChange={(e) => setUpiTxnId(e.target.value)}
                  className="w-full bg-[#070709] border border-zinc-800 focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 outline-none transition-all"
                />
              </div>

              {/* Drag & Drop Payment Screenshot Upload */}
              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-zinc-400 uppercase tracking-wider">
                  4. Payment Proof Screenshot (Recommended)
                </label>

                {screenshot ? (
                  <div className="flex items-center justify-between p-2.5 bg-[#070709] border border-emerald-500/30 rounded-lg">
                    <div className="flex items-center space-x-2.5 overflow-hidden">
                      <img
                        src={screenshot}
                        alt="Payment Proof"
                        className="w-10 h-10 object-cover rounded border border-zinc-800 shrink-0"
                      />
                      <div className="font-mono text-left truncate">
                        <p className="text-[10px] font-bold text-emerald-400 truncate flex items-center space-x-1">
                          <Check className="size-3" />
                          <span>Screenshot Attached</span>
                        </p>
                        <p className="text-[8px] text-zinc-500">Ready for instant verification</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setScreenshot(null)}
                      className="p-1.5 rounded hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-all cursor-pointer"
                      title="Remove Screenshot"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                        handleFileSelect(e.dataTransfer.files[0]);
                      }
                    }}
                    onClick={() => {
                      const input = document.createElement("input");
                      input.type = "file";
                      input.accept = "image/*";
                      input.onchange = (e: any) => {
                        if (e.target.files && e.target.files[0]) {
                          handleFileSelect(e.target.files[0]);
                        }
                      };
                      input.click();
                    }}
                    className={`border-2 border-dashed rounded-xl p-3.5 text-center cursor-pointer transition-all ${
                      isDragOver
                        ? "border-amber-500 bg-amber-500/10 text-amber-400"
                        : "border-zinc-800 hover:border-zinc-700 bg-[#070709] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <UploadCloud className="size-5 mx-auto mb-1 text-amber-500/80" />
                    <p className="text-[10px] font-mono font-bold">CLICK OR DRAG SCREENSHOT HERE</p>
                    <p className="text-[8px] font-mono text-zinc-500 mt-0.5">PNG, JPG or WEBP up to 10MB</p>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="p-2 bg-red-950/40 border border-red-800/60 rounded-lg text-[10px] font-mono text-red-400 text-center">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="space-y-2 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:opacity-50 text-black font-mono font-extrabold text-xs uppercase tracking-widest rounded-xl transition-all shadow-[0_0_20px_rgba(245,158,11,0.25)] hover:shadow-[0_0_25px_rgba(245,158,11,0.4)] flex items-center justify-center space-x-2 cursor-pointer active:scale-[0.98]"
              >
                {isSubmitting ? (
                  <>
                    <div className="size-4 rounded-full border-2 border-black border-t-transparent animate-spin" />
                    <span>VERIFYING &amp; UNLOCKING...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4 fill-black" />
                    <span>CONFIRM PAYMENT &bull; ₹{price}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-center space-x-1.5 text-[8px] font-mono text-zinc-500 uppercase tracking-wider">
                <ShieldCheck className="size-3 text-emerald-500" />
                <span>256-BIT ENCRYPTED &bull; DIRECT UPI VPA SETTLEMENT</span>
              </div>
            </div>

          </form>

        </div>
      </div>
    </div>
  );
};
