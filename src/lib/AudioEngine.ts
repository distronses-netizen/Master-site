import { MasteringChainSettings, AudioAnalytics } from "../types";

export class AudioEngine {
  public ctx: AudioContext | null = null;
  public audioBuffer: AudioBuffer | null = null;
  
  // Audio node references for real-time play
  private source: AudioBufferSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private lowShelf: BiquadFilterNode | null = null;
  private midBell: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  
  // Mid/Side Matrix reference nodes
  private splitter: ChannelSplitterNode | null = null;
  private midGainL: GainNode | null = null;
  private midGainR: GainNode | null = null;
  private midCombine: GainNode | null = null;
  private sideGainL: GainNode | null = null;
  private sideGainR: GainNode | null = null;
  private sideCombine: GainNode | null = null;
  private midLevel: GainNode | null = null;
  private sideLevel: GainNode | null = null;
  private sideInverter: GainNode | null = null;
  private reconstructL: GainNode | null = null;
  private reconstructR: GainNode | null = null;
  private merger: ChannelMergerNode | null = null;
  
  // Limiter & Output GAIN nodes
  private lmtInputGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  
  // Bypass Node
  private bypassDryGain: GainNode | null = null;
  private bypassWetGain: GainNode | null = null;
  
  // Analysers
  public inputAnalyser: AnalyserNode | null = null;
  public outputAnalyser: AnalyserNode | null = null;
  
  // Playback parameters
  private isPlaying: boolean = false;
  private startTime: number = 0; // Epoch of play trigger
  private pauseOffset: number = 0; // offset in seconds inside the buffer
  private activeSettings: MasteringChainSettings;
  private isBypassed: boolean = false;
  
  private onPlaybackEndedCallback: (() => void) | null = null;

  constructor(initialSettings: MasteringChainSettings) {
    this.activeSettings = { ...initialSettings };
  }

  // Initialize AudioContext
  public initContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) {
        throw new Error("Web Audio API is not supported in this browser environment.");
      }
      this.ctx = new AudioCtxClass();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch((err) => {
        console.warn("AudioContext resume blocked by browser autoplay/security policy:", err);
      });
    }
    return this.ctx;
  }

  public setAudioBuffer(buffer: AudioBuffer) {
    this.audioBuffer = buffer;
    this.pauseOffset = 0;
    this.isPlaying = false;
    this.stop();
  }

  public setOnPlaybackEnded(callback: () => void) {
    this.onPlaybackEndedCallback = callback;
  }

  // Build the DSP chain in real time
  private buildChain() {
    if (!this.ctx || !this.audioBuffer) return;
    
    // Clean existing graph connections safely
    this.disconnectAll();

    // 1. Instantiation
    this.inputAnalyser = this.ctx.createAnalyser();
    this.inputAnalyser.fftSize = 2048;
    this.inputAnalyser.smoothingTimeConstant = 0.85;

    this.outputAnalyser = this.ctx.createAnalyser();
    this.outputAnalyser.fftSize = 2048;
    this.outputAnalyser.smoothingTimeConstant = 0.85;

    this.highpass = this.ctx.createBiquadFilter();
    this.highpass.type = "highpass";

    this.lowShelf = this.ctx.createBiquadFilter();
    this.lowShelf.type = "lowshelf";

    this.midBell = this.ctx.createBiquadFilter();
    this.midBell.type = "peaking";

    this.highShelf = this.ctx.createBiquadFilter();
    this.highShelf.type = "highshelf";

    this.compressor = this.ctx.createDynamicsCompressor();

    // Re-construct the dry / wet parallel gain pathways for real time A/B bypass
    this.bypassDryGain = this.ctx.createGain();
    this.bypassWetGain = this.ctx.createGain();
    
    // Configure default levels based on bypass status
    this.bypassDryGain.gain.value = this.isBypassed ? 1.0 : 0.0;
    this.bypassWetGain.gain.value = this.isBypassed ? 0.0 : 1.0;

    // 2. Build Mid/Side Matrix
    this.splitter = this.ctx.createChannelSplitter(2);
    this.midGainL = this.ctx.createGain(); this.midGainL.gain.value = 0.5;
    this.midGainR = this.ctx.createGain(); this.midGainR.gain.value = 0.5;
    this.midCombine = this.ctx.createGain();

    this.sideGainL = this.ctx.createGain(); this.sideGainL.gain.value = 0.5;
    this.sideGainR = this.ctx.createGain(); this.sideGainR.gain.value = -0.5; // Phase inverter
    this.sideCombine = this.ctx.createGain();

    this.midLevel = this.ctx.createGain();
    this.sideLevel = this.ctx.createGain();

    this.sideInverter = this.ctx.createGain(); this.sideInverter.gain.value = -1.0; // Invert back
    this.reconstructL = this.ctx.createGain();
    this.reconstructR = this.ctx.createGain();
    this.merger = this.ctx.createChannelMerger(2);

    // 3. Connect Mid/Side Matrix
    // Split input
    this.splitter.connect(this.midGainL, 0); // L out connects to Mid L
    this.splitter.connect(this.midGainR, 1); // R out connects to Mid R
    this.midGainL.connect(this.midCombine);
    this.midGainR.connect(this.midCombine);

    this.splitter.connect(this.sideGainL, 0); // L out connects to Side L
    this.splitter.connect(this.sideGainR, 1); // R out connects to Side R
    this.sideGainL.connect(this.sideCombine);
    this.sideGainR.connect(this.sideCombine);

    // Boost/Width controllers
    this.midCombine.connect(this.midLevel);
    this.sideCombine.connect(this.sideLevel);

    // Reconstruct Left = Mid + Side
    this.midLevel.connect(this.reconstructL);
    this.sideLevel.connect(this.reconstructL);

    // Reconstruct Right = Mid - Side
    this.midLevel.connect(this.reconstructR);
    this.sideLevel.connect(this.sideInverter);
    this.sideInverter.connect(this.reconstructR);

    // Merge back into stereo
    this.reconstructL.connect(this.merger, 0, 0);
    this.reconstructR.connect(this.merger, 0, 1);

    // 4. Limiter Setup (combining Makeup gain and aggressive brickwall peak limiter compressor)
    this.lmtInputGain = this.ctx.createGain();
    this.limiter = this.ctx.createDynamicsCompressor();
    // Configure dynamics node to act as a clean wall limiter
    this.limiter.threshold.value = this.activeSettings.limiterCeiling;
    this.limiter.ratio.value = 20.0;
    this.limiter.attack.value = 0.001; // 1 ms attack
    this.limiter.release.value = 0.08; // 80 ms release
    this.limiter.knee.value = 3.0; // hard tight knee

    // Now connect the physical audio chain together!
    // Source -> pre-analyser
    this.inputAnalyser.connect(this.highpass);
    this.inputAnalyser.connect(this.bypassDryGain); // Raw audio goes directly to bypassDryGain
    
    // Connected Processed Chain:
    this.highpass.connect(this.lowShelf);
    this.lowShelf.connect(this.midBell);
    this.midBell.connect(this.highShelf);
    this.highShelf.connect(this.compressor);
    
    // Compressor outputs into Mid/Side widening matrix
    this.compressor.connect(this.splitter);
    
    // Side matrix outputs into limiter input drive
    this.merger.connect(this.lmtInputGain);
    this.lmtInputGain.connect(this.limiter);
    this.limiter.connect(this.bypassWetGain); // Mastered output reaches bypassWetGain

    // Dry & Wet paths both output into Master Level & output analyser
    this.bypassDryGain.connect(this.outputAnalyser);
    this.bypassWetGain.connect(this.outputAnalyser);
    this.outputAnalyser.connect(this.ctx.destination);

    // Apply active parameters onto nodes
    this.applyNodeParameters();
  }

  private applyNodeParameters() {
    if (!this.ctx) return;
    const s = this.activeSettings;
    const now = this.ctx.currentTime;

    if (this.highpass) {
      this.highpass.frequency.setValueAtTime(s.highpassCutoff, now);
    }
    if (this.lowShelf) {
      this.lowShelf.frequency.setValueAtTime(s.lowShelfFreq, now);
      this.lowShelf.gain.setValueAtTime(s.lowShelfGain, now);
    }
    if (this.midBell) {
      this.midBell.frequency.setValueAtTime(s.midFreq, now);
      this.midBell.gain.setValueAtTime(s.midGain, now);
      this.midBell.Q.setValueAtTime(s.midQ, now);
    }
    if (this.highShelf) {
      this.highShelf.frequency.setValueAtTime(s.highShelfFreq, now);
      this.highShelf.gain.setValueAtTime(s.highShelfGain, now);
    }
    if (this.compressor) {
      this.compressor.threshold.setValueAtTime(s.compressorThreshold, now);
      this.compressor.ratio.setValueAtTime(s.compressorRatio, now);
      this.compressor.attack.setValueAtTime(s.compressorAttack, now);
      this.compressor.release.setValueAtTime(s.compressorRelease, now);
      this.compressor.knee.setValueAtTime(s.compressorKnee, now);
    }
    if (this.sideLevel) {
      // 1.0 is default. >1.0 boosts the sides.
      this.sideLevel.gain.setValueAtTime(s.stereoWidth, now);
    }
    if (this.lmtInputGain) {
      // Input Makeup/saturation gain drive
      const gainVolume = Math.pow(10, s.limiterInputGain / 20); // convert dB to multiplier
      this.lmtInputGain.gain.setValueAtTime(gainVolume, now);
    }
    if (this.limiter) {
      this.limiter.threshold.setValueAtTime(s.limiterCeiling, now);
    }
  }

  // Update real-time settings on the fly while playing!
  public updateSettings(newSettings: MasteringChainSettings) {
    this.activeSettings = { ...newSettings };
    if (this.isPlaying) {
      this.applyNodeParameters();
    }
  }

  // Toggle real-time A/B bypass
  public setBypass(bypass: boolean) {
    this.isBypassed = bypass;
    if (!this.ctx || !this.bypassDryGain || !this.bypassWetGain) return;
    const now = this.ctx.currentTime;
    
    // Crossfade smoothly (50ms) to prevent clicks
    if (bypass) {
      this.bypassDryGain.gain.setTargetAtTime(1.0, now, 0.015);
      this.bypassWetGain.gain.setTargetAtTime(0.0, now, 0.015);
    } else {
      this.bypassDryGain.gain.setTargetAtTime(0.0, now, 0.015);
      this.bypassWetGain.gain.setTargetAtTime(1.0, now, 0.015);
    }
  }

  public getBypassedState() {
    return this.isBypassed;
  }

  // Play audio buffer
  public play() {
    if (!this.audioBuffer) return;
    this.initContext();
    if (this.isPlaying) return;

    this.isPlaying = true;
    this.buildChain();

    // Create source buffer node
    this.source = this.ctx!.createBufferSource();
    this.source.buffer = this.audioBuffer;
    this.source.connect(this.inputAnalyser!);

    // Start playing at offset
    const offset = Math.max(0, Math.min(this.pauseOffset, this.audioBuffer.duration));
    this.source.start(0, offset);
    
    this.startTime = this.ctx!.currentTime - offset;

    // Handle standard stream ending
    this.source.onended = () => {
      // Re-check playing state, onended can fire inside manual stop()
      if (this.isPlaying && this.ctx) {
        const currentPos = this.ctx.currentTime - this.startTime;
        // Verify we actually completed the buffer
        if (currentPos >= this.audioBuffer!.duration - 0.1) {
          this.isPlaying = false;
          this.pauseOffset = 0;
          if (this.onPlaybackEndedCallback) {
            this.onPlaybackEndedCallback();
          }
        }
      }
    };
  }

  // Pause audio buffer
  public pause() {
    if (!this.isPlaying || !this.ctx) return;
    this.isPlaying = false;
    this.pauseOffset = this.ctx.currentTime - this.startTime;
    
    if (this.source) {
      try {
        this.source.stop();
      } catch (err) {}
      this.source = null;
    }
  }

  // Stop playback completely, reset position
  public stop() {
    this.isPlaying = false;
    this.pauseOffset = 0;
    if (this.source) {
      try {
        this.source.stop();
      } catch (err) {}
      this.source = null;
    }
  }

  public seek(percent: number) {
    if (!this.audioBuffer) return;
    const targetOffset = percent * this.audioBuffer.duration;
    
    const wasPlaying = this.isPlaying;
    this.stop();
    this.pauseOffset = targetOffset;
    if (wasPlaying) {
      this.play();
    }
  }

  public getCurrentTime(): number {
    if (!this.audioBuffer) return 0;
    if (this.isPlaying && this.ctx) {
      const position = this.ctx.currentTime - this.startTime;
      return Math.min(position, this.audioBuffer.duration);
    }
    return this.pauseOffset;
  }

  public getDuration(): number {
    return this.audioBuffer ? this.audioBuffer.duration : 0;
  }

  public getPlaybackState(): boolean {
    return this.isPlaying;
  }

  private disconnectAll() {
    try { if (this.source) this.source.disconnect(); } catch (e) {}
    try { if (this.highpass) this.highpass.disconnect(); } catch (e) {}
    try { if (this.lowShelf) this.lowShelf.disconnect(); } catch (e) {}
    try { if (this.midBell) this.midBell.disconnect(); } catch (e) {}
    try { if (this.highShelf) this.highShelf.disconnect(); } catch (e) {}
    try { if (this.compressor) this.compressor.disconnect(); } catch (e) {}
    
    try { if (this.splitter) this.splitter.disconnect(); } catch (e) {}
    try { if (this.midCombine) this.midCombine.disconnect(); } catch (e) {}
    try { if (this.sideCombine) this.sideCombine.disconnect(); } catch (e) {}
    try { if (this.midLevel) this.midLevel.disconnect(); } catch (e) {}
    try { if (this.sideLevel) this.sideLevel.disconnect(); } catch (e) {}
    try { if (this.sideInverter) this.sideInverter.disconnect(); } catch (e) {}
    try { if (this.reconstructL) this.reconstructL.disconnect(); } catch (e) {}
    try { if (this.reconstructR) this.reconstructR.disconnect(); } catch (e) {}
    try { if (this.merger) this.merger.disconnect(); } catch (e) {}
    
    try { if (this.lmtInputGain) this.lmtInputGain.disconnect(); } catch (e) {}
    try { if (this.limiter) this.limiter.disconnect(); } catch (e) {}
    try { if (this.bypassDryGain) this.bypassDryGain.disconnect(); } catch (e) {}
    try { if (this.bypassWetGain) this.bypassWetGain.disconnect(); } catch (e) {}
    try { if (this.inputAnalyser) this.inputAnalyser.disconnect(); } catch (e) {}
    try { if (this.outputAnalyser) this.outputAnalyser.disconnect(); } catch (e) {}
  }

  // Core Static analysis of an Audio Buffer (Calculates Peak, RMS, Spectral bounds, and correlation)
  public static analyzeBuffer(buffer: AudioBuffer): AudioAnalytics {
    const channels = buffer.numberOfChannels || 1;
    let samplesL: Float32Array;
    try {
      samplesL = buffer.numberOfChannels > 0 ? buffer.getChannelData(0) : new Float32Array(0);
    } catch (e) {
      samplesL = new Float32Array(0);
    }
    const samplesR = channels > 1 ? buffer.getChannelData(1) : samplesL;
    const totalSamples = samplesL.length;
    
    let peak = 0;
    let sumSquares = 0;
    
    // We can sample heavily (e.g. up to 100,000 steps) to remain super accurate yet performant
    const step = Math.max(1, Math.floor(totalSamples / 50000));
    let counts = 0;
    
    // Step for phase correlation calculations
    let numeratorSum = 0;
    let sumL2 = 0;
    let sumR2 = 0;

    for (let i = 0; i < totalSamples; i += step) {
      const valL = samplesL[i];
      const valR = samplesR[i];
      
      const absL = Math.abs(valL);
      const absR = Math.abs(valR);
      
      if (absL > peak) peak = absL;
      if (absR > peak) peak = absR;
      
      sumSquares += (valL * valL + valR * valR) / 2;
      counts++;
      
      // Phase Correlation sum metrics
      numeratorSum += (valL * valR);
      sumL2 += (valL * valL);
      sumR2 += (valR * valR);
    }
    
    // Convert to Decibels
    const peakDb = peak > 0 ? 20 * Math.log10(peak) : -120;
    const rmsValue = Math.sqrt(sumSquares / counts);
    const rmsDb = rmsValue > 0 ? 20 * Math.log10(rmsValue) : -120;
    const crestFactor = peakDb - rmsDb; // DB differences
    
    // Stereo phase correlation coefficient calculation
    const l2_rms = Math.sqrt(sumL2);
    const r2_rms = Math.sqrt(sumR2);
    let stereoCorrelation = 1.0;
    if (l2_rms > 0 && r2_rms > 0) {
      stereoCorrelation = numeratorSum / (l2_rms * r2_rms);
    }
    
    // Generate approximate high/mid/low ratios
    let bassWeight = 0.35;
    let midWeight = 0.45;
    let trebleWeight = 0.20;

    // We can do a mini-analysis of spectral energy by checking adjacent transition patterns (surrogate for frequency rate)
    let zeroCrossCountL = 0;
    for (let i = 1; i < totalSamples; i += step) {
      // count transitions which signal pitch ranges
      if ((samplesL[i - 1] >= 0 && samplesL[i] < 0) || (samplesL[i - 1] < 0 && samplesL[i] >= 0)) {
        zeroCrossCountL++;
      }
    }
    
    // Calculate ratio relative to total length - can seed variance profiles for the prompt
    const rate = zeroCrossCountL / counts;
    if (rate < 0.15) {
      // Substantial low end
      bassWeight = 0.52;
      midWeight = 0.35;
      trebleWeight = 0.13;
    } else if (rate > 0.45) {
      // Bright, sibilant
      bassWeight = 0.22;
      midWeight = 0.42;
      trebleWeight = 0.36;
    } else {
      // Neutral
      bassWeight = 0.33;
      midWeight = 0.47;
      trebleWeight = 0.20;
    }

    return {
      peak: isFinite(peakDb) ? parseFloat(peakDb.toFixed(1)) : -3.0,
      rms: isFinite(rmsDb) ? parseFloat(rmsDb.toFixed(1)) : -18.0,
      crestFactor: isFinite(crestFactor) ? parseFloat(crestFactor.toFixed(1)) : 12.0,
      bassEnergy: bassWeight,
      midEnergy: midWeight,
      trebleEnergy: trebleWeight,
      stereoCorrelation: isNaN(stereoCorrelation) ? 0.95 : parseFloat(stereoCorrelation.toFixed(2))
    };
  }

  // Render the entire track using OfflineAudioContext (high fidelity compilation)
  public renderMaster(buffer: AudioBuffer, settings: MasteringChainSettings): Promise<AudioBuffer> {
    const offlineCtx = new OfflineAudioContext(
      buffer.numberOfChannels,
      buffer.length,
      buffer.sampleRate
    );

    // Reconstruct identical signal path inside the Render Context
    const offlineSource = offlineCtx.createBufferSource();
    offlineSource.buffer = buffer;

    const hpNode = offlineCtx.createBiquadFilter();
    hpNode.type = "highpass";
    hpNode.frequency.value = settings.highpassCutoff;

    const lsNode = offlineCtx.createBiquadFilter();
    lsNode.type = "lowshelf";
    lsNode.frequency.value = settings.lowShelfFreq;
    lsNode.gain.value = settings.lowShelfGain;

    const mbNode = offlineCtx.createBiquadFilter();
    mbNode.type = "peaking";
    mbNode.frequency.value = settings.midFreq;
    mbNode.gain.value = settings.midGain;
    mbNode.Q.value = settings.midQ;

    const hsNode = offlineCtx.createBiquadFilter();
    hsNode.type = "highshelf";
    hsNode.frequency.value = settings.highShelfFreq;
    hsNode.gain.value = settings.highShelfGain;

    const compNode = offlineCtx.createDynamicsCompressor();
    compNode.threshold.value = settings.compressorThreshold;
    compNode.ratio.value = settings.compressorRatio;
    compNode.attack.value = settings.compressorAttack;
    compNode.release.value = settings.compressorRelease;
    compNode.knee.value = settings.compressorKnee;

    // M/S Widener
    const splNode = offlineCtx.createChannelSplitter(2);
    const mGl = offlineCtx.createGain(); mGl.gain.value = 0.5;
    const mGr = offlineCtx.createGain(); mGr.gain.value = 0.5;
    const mCb = offlineCtx.createGain();
    
    const sGl = offlineCtx.createGain(); sGl.gain.value = 0.5;
    const sGr = offlineCtx.createGain(); sGr.gain.value = -0.5; // Phase invert Right
    const sCb = offlineCtx.createGain();

    const mLvl = offlineCtx.createGain(); mLvl.gain.value = 1.0;
    const sLvl = offlineCtx.createGain(); sLvl.gain.value = settings.stereoWidth;

    const sInv = offlineCtx.createGain(); sInv.gain.value = -1.0;
    const recL = offlineCtx.createGain();
    const recR = offlineCtx.createGain();
    const mrgNode = offlineCtx.createChannelMerger(2);

    // M/S Routing
    splNode.connect(mGl, 0);
    splNode.connect(mGr, 1);
    mGl.connect(mCb);
    mGr.connect(mCb);

    splNode.connect(sGl, 0);
    splNode.connect(sGr, 1);
    sGl.connect(sCb);
    sGr.connect(sCb);

    mCb.connect(mLvl);
    sCb.connect(sLvl);

    mLvl.connect(recL);
    sLvl.connect(recL);

    mLvl.connect(recR);
    sLvl.connect(sInv);
    sInv.connect(recR);

    recL.connect(mrgNode, 0, 0);
    recR.connect(mrgNode, 0, 1);

    // Limiter
    const lmtInGain = offlineCtx.createGain();
    const gainVolume = Math.pow(10, settings.limiterInputGain / 20);
    lmtInGain.gain.value = gainVolume;

    const limitNode = offlineCtx.createDynamicsCompressor();
    limitNode.threshold.value = settings.limiterCeiling;
    limitNode.ratio.value = 20.0;
    limitNode.attack.value = 0.001;
    limitNode.release.value = 0.08;
    limitNode.knee.value = 3.0;

    // Chain Hookup
    offlineSource.connect(hpNode);
    hpNode.connect(lsNode);
    lsNode.connect(mbNode);
    mbNode.connect(hsNode);
    hsNode.connect(compNode);
    compNode.connect(splNode);
    mrgNode.connect(lmtInGain);
    lmtInGain.connect(limitNode);
    limitNode.connect(offlineCtx.destination);

    // Start playback & rendering
    offlineSource.start(0);
    return offlineCtx.startRendering();
  }

  // Core 16-bit PCM WAV File Encoder (Standard stereo audio packaging)
  public static exportWAV(buffer: AudioBuffer): Blob {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1; // 1 = raw PCM (uncompressed)
    const bitDepth = 16;
    
    const resultL = buffer.getChannelData(0);
    const resultR = numChannels > 1 ? buffer.getChannelData(1) : resultL;
    
    const bufferLen = resultL.length;
    const wavBuffer = new ArrayBuffer(44 + bufferLen * numChannels * 2);
    const view = new DataView(wavBuffer);
    
    // WAV Header Formatting
    /* RIFF identifier */
    writeString(view, 0, "RIFF");
    /* file length */
    view.setUint32(4, 36 + bufferLen * numChannels * 2, true);
    /* RIFF type */
    writeString(view, 8, "WAVE");
    /* format chunk identifier */
    writeString(view, 12, "fmt ");
    /* format chunk length */
    view.setUint32(16, 16, true);
    /* sample format (raw PCM = 1) */
    view.setUint16(20, format, true);
    /* channel count */
    view.setUint16(22, numChannels, true);
    /* sample rate */
    view.setUint32(24, sampleRate, true);
    /* byte rate (sample rate * block align) */
    view.setUint32(28, sampleRate * numChannels * 2, true);
    /* block align (channel count * bytes per sample) */
    view.setUint16(32, numChannels * 2, true);
    /* bits per sample */
    view.setUint16(34, bitDepth, true);
    /* data chunk identifier */
    writeString(view, 36, "data");
    /* chunk length */
    view.setUint32(40, bufferLen * numChannels * 2, true);
    
    // Write Stereo interleaving 16bit integers (clamped appropriately)
    let index = 44;
    for (let i = 0; i < bufferLen; i++) {
      // Left channel sample
      let sampleL = Math.max(-1, Math.min(1, resultL[i])); // clamp float
      let intSampleL = sampleL < 0 ? sampleL * 0x8000 : sampleL * 0x7FFF;
      view.setInt16(index, intSampleL, true);
      index += 2;
      
      // Right channel sample
      if (numChannels > 1) {
        let sampleR = Math.max(-1, Math.min(1, resultR[i])); // clamp float
        let intSampleR = sampleR < 0 ? sampleR * 0x8000 : sampleR * 0x7FFF;
        view.setInt16(index, intSampleR, true);
        index += 2;
      }
    }
    
    return new Blob([wavBuffer], { type: "audio/wav" });
  }
}

// Inline helper to write ASCII descriptors directly into headers
function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}
