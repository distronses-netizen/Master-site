import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "15mb" }));

// Lazy check for Gemini Key to avoid crashing on startup, failing gracefully instead.
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// REST api route for AI Mastering Settings Calculation
app.post("/api/ai-master", async (req, res) => {
  try {
    const { style, analysis, filename, genre } = req.body;
    
    if (!analysis) {
      return res.status(400).json({ error: "Audio analysis metadata is required." });
    }

    const ai = getGeminiClient();
    if (!ai) {
      // Return highly explanatory fallback parameters if the user doesn't have an API key configured yet.
      // This ensures the application remains fully testable and informative.
      const fallbackTemplates: Record<string, any> = {
        warm_punch: {
          highpassCutoff: 32,
          lowShelfFreq: 110,
          lowShelfGain: 2.2,
          midFreq: 1400,
          midQ: 0.8,
          midGain: -1.0,
          highShelfFreq: 11500,
          highShelfGain: 1.2,
          compressorThreshold: -18.5,
          compressorRatio: 2.2,
          compressorAttack: 0.045,
          compressorRelease: 0.18,
          compressorKnee: 12,
          stereoWidth: 1.25,
          limiterInputGain: 3.5,
          limiterCeiling: -0.5,
          engineerComments: "Note: Running in local sandbox preview mode. Calculated a target punch curve. Added low-shelf weight (+2.2dB) and subtle compression to glue transients together, with 25% stereo widening for an wide acoustic soundstage."
        },
        modern_loud: {
          highpassCutoff: 35,
          lowShelfFreq: 95,
          lowShelfGain: 1.5,
          midFreq: 2200,
          midQ: 1.2,
          midGain: 1.5,
          highShelfFreq: 12000,
          highShelfGain: 3.0,
          compressorThreshold: -24.0,
          compressorRatio: 3.5,
          compressorAttack: 0.015,
          compressorRelease: 0.12,
          compressorKnee: 8,
          stereoWidth: 1.4,
          limiterInputGain: 6.2,
          limiterCeiling: -0.2,
          engineerComments: "Note: Running in local sandbox preview mode. Calibrated for aggressive presence. Boosted air (+3.0dB @ 12kHz) and center definition, dialed in an intensive 3.5:1 dynamic threshold, and drove limiter gain (+6.2dB) to maximize dynamic saturation."
        },
        air_clarity: {
          highpassCutoff: 25,
          lowShelfFreq: 120,
          lowShelfGain: -0.8,
          midFreq: 1800,
          midQ: 0.7,
          midGain: 0.8,
          highShelfFreq: 13500,
          highShelfGain: 4.5,
          compressorThreshold: -15.0,
          compressorRatio: 1.8,
          compressorAttack: 0.08,
          compressorRelease: 0.25,
          compressorKnee: 18,
          stereoWidth: 1.45,
          limiterInputGain: 2.5,
          limiterCeiling: -0.7,
          engineerComments: "Note: Running in local sandbox preview mode. Sculpted an audiophile air profile. Attenuated low resonance, injected massive high-register shelf shine (+4.5dB) above 13.5kHz, configured a very soft-knee gentle compressor, and expanded side channels by 45%."
        },
        dynamic_streaming: {
          highpassCutoff: 30,
          lowShelfFreq: 105,
          lowShelfGain: 0.5,
          midFreq: 1100,
          midQ: 0.9,
          midGain: 0.5,
          highShelfFreq: 10000,
          highShelfGain: 1.0,
          compressorThreshold: -14.0,
          compressorRatio: 1.6,
          compressorAttack: 0.06,
          compressorRelease: 0.22,
          compressorKnee: 15,
          stereoWidth: 1.15,
          limiterInputGain: 2.0,
          limiterCeiling: -1.0,
          engineerComments: "Note: Running in local sandbox preview mode. Calibrated for strictly compliant streaming standards (-14 LUFS target). Used conservative compression and clean limiting with a safe -1.0dB ceiling to prevent inter-sample clipping on downstream transcoding."
        }
      };

      const selectedProfile = fallbackTemplates[style] || fallbackTemplates.dynamic_streaming;
      return res.json({
        ...selectedProfile,
        isDemo: true,
        warning: "Gemini API Key is not set in Secrets. Using local DSP engineering heuristics."
      });
    }

    const { peak, rms, crestFactor, bassEnergy, midEnergy, trebleEnergy, stereoCorrelation } = analysis;
    
    // Build highly rich prompt explaining the acoustic parameters of the mix
    const prompt = `You are an elite, multi-platinum master-grade audio engineer. 
    You have been provided with real digital acoustic analysis parameters of a full stereo-mix track.
    
    FILE metadata:
    - Name: "${filename || 'Uploaded Track'}"
    - Presumed genre: "${genre || 'Not specified'}"
    - Target Mastering Vibe/Style requested by artist: "${style}"

    ACOUSTIC ANALYSIS REPORT:
    - Peak Amplitude: ${peak.toFixed(1)} dB (Mix headroom)
    - Average RMS Amplitude: ${rms.toFixed(1)} dB (General mix energy)
    - Crest Factor (Dynamic Range): ${crestFactor.toFixed(1)} dB ratio
    - Bass Frequency Spectral Energy (20Hz - 250Hz): ${(bassEnergy * 100).toFixed(0)}% of total energy
    - Midrange Frequency Spectral Energy (250Hz - 4kHz): ${(midEnergy * 100).toFixed(0)}% of total energy
    - Treble/Air Frequency Spectral Energy (4kHz - 20kHz): ${(trebleEnergy * 100).toFixed(0)}% of total energy
    - Stereo Phase Correlation (Goniometer average): ${stereoCorrelation.toFixed(2)} (-1.0 to +1.0 where >0 is healthy stereo, <0 indicates phase cancellation)

    Based on this acoustic profile, calculate exact, highly corrective mastering parameters for our Web Audio API digital signal processing chain.
    Be smart:
    1. If phase correlation is low (< 0.2), minimize stereo width to avoid phase cancellations. If it is high (> 0.6), you can widen the image.
    2. If Crest Factor is very large (> 12dB), the mix is very dynamic, so apply slightly firmer compression. If Crest Factor is low (< 6dB), the mix is already heavily compressed, so use subtle threshold, low ratio (e.g., 1.5:1), and rely on limiter.
    3. If Bass frequency energy is high, do not add too much low shelf, maybe even control it. If Bass energy is low, give it a warm low-shelf boost.
    4. Adjust highpassCutoff to safely clean out sub-bass rumble (frequencies below 25-35Hz are inaudible and distort limiters).
    5. Formulate precise values. Ensure the limiterInputGain brings the RMS level up toward a professional range (e.g., -10 to -14 dB RMS), based on the raw mix RMS.
    6. Supply highly educational, inspiring, and professional 'engineerComments' (3-4 sentences in markdown) detailing why you chose these settings (explain low-cut cleanup, parametric EQ notch/gains, transient gluing, and stereo image treatment specifically referencing our analyzed parameters).`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "You operate as a high-fidelity Audio DSP Parameter Solver. You translate acoustic metadata metrics directly into specialized web audio filter settings. Output ONLY schema-compliant clean JSON.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: [
            "highpassCutoff",
            "lowShelfFreq",
            "lowShelfGain",
            "midFreq",
            "midQ",
            "midGain",
            "highShelfFreq",
            "highShelfGain",
            "compressorThreshold",
            "compressorRatio",
            "compressorAttack",
            "compressorRelease",
            "compressorKnee",
            "stereoWidth",
            "limiterInputGain",
            "limiterCeiling",
            "engineerComments"
          ],
          properties: {
            highpassCutoff: {
              type: Type.NUMBER,
              description: "High-pass sweep frequency in Hz to clear out sub-rumble, usually between 20.0 and 45.0."
            },
            lowShelfFreq: {
              type: Type.NUMBER,
              description: "Low shelf EQ center frequency in Hz, between 60.0 and 150.0."
            },
            lowShelfGain: {
              type: Type.NUMBER,
              description: "Low shelf EQ gain adjustment in dB, between -6.0 and +6.0."
            },
            midFreq: {
              type: Type.NUMBER,
              description: "Midrange bell EQ center frequency in Hz, between 500.0 and 3000.0."
            },
            midQ: {
              type: Type.NUMBER,
              description: "Q-Factor/bandwidth of midrange bell, between 0.4 and 3.0."
            },
            midGain: {
              type: Type.NUMBER,
              description: "Midrange EQ gain in dB, between -4.0 and +4.0."
            },
            highShelfFreq: {
              type: Type.NUMBER,
              description: "High shelf/air EQ frequency in Hz, between 7000.0 and 16000.0."
            },
            highShelfGain: {
              type: Type.NUMBER,
              description: "High shelf/air EQ gain adjustment in dB, between -4.0 and +6.0."
            },
            compressorThreshold: {
              type: Type.NUMBER,
              description: "Dynamic threshold in dB, between -40.0 and -8.0."
            },
            compressorRatio: {
              type: Type.NUMBER,
              description: "Compression ratio, between 1.3 and 5.0."
            },
            compressorAttack: {
              type: Type.NUMBER,
              description: "Attack speed in seconds, between 0.005 and 0.2."
            },
            compressorRelease: {
              type: Type.NUMBER,
              description: "Release speed in seconds, between 0.05 and 0.5."
            },
            compressorKnee: {
              type: Type.NUMBER,
              description: "Compression transition knee curve in dB, between 0.0 and 30.0."
            },
            stereoWidth: {
              type: Type.NUMBER,
              description: "Stereo widening multiplier coefficient, where 1.0 is neutral, 0.8 is narrower (mono-focused), and up to 1.8 is extreme side boost."
            },
            limiterInputGain: {
              type: Type.NUMBER,
              description: "Loudness boost input drive gain in dB, between 0.0 and 12.0."
            },
            limiterCeiling: {
              type: Type.NUMBER,
              description: "Safe output limiter ceiling in dB, between -1.5 and -0.1."
            },
            engineerComments: {
              type: Type.STRING,
              description: "Premium engineering insights (3-4 markdown sentences) addressing details of the specific file and justifying the EQ notches and compressor glue chosen."
            }
          }
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json({
      ...parsedData,
      isDemo: false
    });
  } catch (error: any) {
    console.error("Gemini Mastering API Error:", error);
    res.status(500).json({ error: "Failed to generate AI mastering profile. " + error.message });
  }
});

// Setup dev vs production environments
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    // Mount Vite middleware so static assets and dev code serve perfectly on port 3000
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Audio Mastering server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
