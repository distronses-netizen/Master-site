export interface MasteringChainSettings {
  highpassCutoff: number;
  lowShelfFreq: number;
  lowShelfGain: number;
  midFreq: number;
  midQ: number;
  midGain: number;
  highShelfFreq: number;
  highShelfGain: number;
  
  compressorThreshold: number;
  compressorRatio: number;
  compressorAttack: number; // in seconds
  compressorRelease: number; // in seconds
  compressorKnee: number;
  
  stereoWidth: number; // 0.5 to 1.8 (1.0 is neutral)
  
  limiterInputGain: number; // in dB
  limiterCeiling: number; // in dB
}

export interface AudioAnalytics {
  peak: number;
  rms: number;
  crestFactor: number;
  bassEnergy: number;
  midEnergy: number;
  trebleEnergy: number;
  stereoCorrelation: number;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  settings: MasteringChainSettings;
}

export type MasteringStyle = "warm_punch" | "modern_loud" | "air_clarity" | "dynamic_streaming";

export interface AIResponse extends MasteringChainSettings {
  engineerComments: string;
  isDemo: boolean;
  warning?: string;
}

export const DEFAULT_SETTINGS: MasteringChainSettings = {
  highpassCutoff: 30,
  lowShelfFreq: 100,
  lowShelfGain: 0,
  midFreq: 1200,
  midQ: 1.0,
  midGain: 0,
  highShelfFreq: 12000,
  highShelfGain: 0,
  
  compressorThreshold: -18,
  compressorRatio: 2.0,
  compressorAttack: 0.03,
  compressorRelease: 0.15,
  compressorKnee: 12,
  
  stereoWidth: 1.0,
  
  limiterInputGain: 0,
  limiterCeiling: -0.5,
};

export const STANDARD_PRESETS: Preset[] = [
  {
    id: "flat",
    name: "Pure Bypass Balance",
    description: "Flat responses for transparent listening and clinical monitoring.",
    settings: { ...DEFAULT_SETTINGS }
  },
  {
    id: "punchy_warm",
    name: "Analog Warmth & Glue",
    description: "Adds mild low shelf warmth, pulls back mid harshness, and tightens dynamics with standard slow-attack compression.",
    settings: {
      ...DEFAULT_SETTINGS,
      lowShelfFreq: 105,
      lowShelfGain: 2.5,
      midFreq: 1500,
      midQ: 0.8,
      midGain: -1.2,
      highShelfFreq: 11000,
      highShelfGain: 1.0,
      compressorThreshold: -15,
      compressorRatio: 2.2,
      compressorAttack: 0.045,
      compressorRelease: 0.18,
      stereoWidth: 1.15,
      limiterInputGain: 2.0
    }
  },
  {
    id: "modern_pop",
    name: "Modern Commercial Master",
    description: "Aggressive presence and dynamic saturation. Injects high shelf air, compresses transients firmly, and drives limiter inputs.",
    settings: {
      ...DEFAULT_SETTINGS,
      highpassCutoff: 35,
      lowShelfFreq: 90,
      lowShelfGain: 1.2,
      midFreq: 2400,
      midQ: 1.2,
      midGain: 1.5,
      highShelfFreq: 12500,
      highShelfGain: 3.2,
      compressorThreshold: -22,
      compressorRatio: 3.2,
      compressorAttack: 0.012,
      compressorRelease: 0.1,
      stereoWidth: 1.35,
      limiterInputGain: 5.5,
      limiterCeiling: -0.3
    }
  },
  {
    id: "audiophile_air",
    name: "Symphonic Air & Depth",
    description: "Prioritizes extreme clarity, soft dynamics, and broad acoustic side-channel widening for spacious, non-fatiguing masters.",
    settings: {
      ...DEFAULT_SETTINGS,
      highpassCutoff: 20,
      lowShelfFreq: 120,
      lowShelfGain: -0.5,
      midFreq: 1800,
      midQ: 0.7,
      midGain: 0.5,
      highShelfFreq: 13500,
      highShelfGain: 4.8,
      compressorThreshold: -12,
      compressorRatio: 1.6,
      compressorAttack: 0.08,
      compressorRelease: 0.25,
      stereoWidth: 1.5,
      limiterInputGain: 1.5,
      limiterCeiling: -0.8
    }
  },
  {
    id: "lofi_vibe",
    name: "Warm Cassette Vibe",
    description: "Slightly rolls off low shelf and boosts mids, with soft tape-style compression gluing elements down.",
    settings: {
      ...DEFAULT_SETTINGS,
      highpassCutoff: 45,
      lowShelfFreq: 140,
      lowShelfGain: -1.0,
      midFreq: 900,
      midQ: 1.5,
      midGain: 2.0,
      highShelfFreq: 9000,
      highShelfGain: -2.5,
      compressorThreshold: -26,
      compressorRatio: 3.5,
      compressorAttack: 0.005,
      compressorRelease: 0.28,
      stereoWidth: 0.85,
      limiterInputGain: 3.0
    }
  }
];
