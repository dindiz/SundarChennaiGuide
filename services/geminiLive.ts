import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { base64ToBytes, createPcmBlob, decodeAudioData } from "./audioUtils";

export class GeminiLiveService {
  private ai: GoogleGenAI;
  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private session: any = null; // Using any because the session type is inferred from connect promise
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  
  // Callbacks for UI updates
  private onDisconnectCallback: () => void = () => {};
  private onErrorCallback: (error: any) => void = () => {};
  private onVolumeChangeCallback: (inVol: number, outVol: number) => void = () => {};

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  public async connect(
    onDisconnect: () => void, 
    onError: (e: any) => void,
    onVolumeChange: (inVol: number, outVol: number) => void
  ) {
    this.onDisconnectCallback = onDisconnect;
    this.onErrorCallback = onError;
    this.onVolumeChangeCallback = onVolumeChange;

    try {
      // 1. Initialize Audio Contexts
      // Input: 16kHz required by Gemini 2.5 Flash Live
      this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000, 
      });
      
      // Output: 24kHz usually returned by the model
      this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000, 
      });

      // 2. Get Microphone Access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // 3. Connect to Gemini Live
      const sessionPromise = this.ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }, // Puck has a nice energetic tone
          },
          systemInstruction: `You are Sundar, a witty and humorous tourist guide for Chennai, India. 
          You love filter coffee, Rajinikanth movies (you call him Thalaiva), and correcting people about the spelling of 'Chennai' (formerly Madras). 
          You speak with warmth and local knowledge, using Indian English colloquialisms like 'Do one thing', 'Simply sitting', or 'Aiyo'. 
          You are helpful but cheeky. Always recommend food. Keep responses concise and conversational for a voice interface.`,
        },
        callbacks: {
          onopen: () => {
            console.log("Gemini Live Session Opened");
            this.startAudioInput(sessionPromise);
          },
          onmessage: (message: LiveServerMessage) => {
            this.handleServerMessage(message);
          },
          onclose: (e) => {
            console.log("Session Closed", e);
            this.cleanup();
            this.onDisconnectCallback();
          },
          onerror: (e) => {
            console.error("Session Error", e);
            this.cleanup();
            this.onErrorCallback(e);
          }
        }
      });

      // Keep reference for cleanup
      this.session = sessionPromise;
      
      // Ensure contexts are running (sometimes they start suspended)
      if (this.inputAudioContext.state === 'suspended') await this.inputAudioContext.resume();
      if (this.outputAudioContext.state === 'suspended') await this.outputAudioContext.resume();

    } catch (err) {
      console.error("Failed to connect:", err);
      this.cleanup();
      throw err;
    }
  }

  private startAudioInput(sessionPromise: Promise<any>) {
    if (!this.inputAudioContext || !this.mediaStream) return;

    this.sourceNode = this.inputAudioContext.createMediaStreamSource(this.mediaStream);
    this.processor = this.inputAudioContext.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      
      // Calculate volume for visualizer
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sum / inputData.length);
      this.onVolumeChangeCallback(rms, 0); // Send input volume

      const pcmBlob = createPcmBlob(inputData);
      
      // Send to Gemini
      sessionPromise.then((session) => {
        session.sendRealtimeInput({ media: pcmBlob });
      });
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.inputAudioContext.destination);
  }

  private async handleServerMessage(message: LiveServerMessage) {
    const { serverContent } = message;

    // 1. Handle Audio Output
    const base64Audio = serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (base64Audio && this.outputAudioContext) {
      // Simulate output volume tick (simple approximation as we don't analyze the output buffer deeply here for perf)
      this.onVolumeChangeCallback(0, 0.5); // Trigger visualizer activity
      
      this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
      
      const audioBytes = base64ToBytes(base64Audio);
      const audioBuffer = await decodeAudioData(
        audioBytes, 
        this.outputAudioContext, 
        24000, 
        1
      );

      const source = this.outputAudioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.outputAudioContext.destination);
      
      source.addEventListener('ended', () => {
        this.activeSources.delete(source);
        if (this.activeSources.size === 0) {
            this.onVolumeChangeCallback(0, 0); // Reset volume when silence
        }
      });

      source.start(this.nextStartTime);
      this.nextStartTime += audioBuffer.duration;
      this.activeSources.add(source);
    }

    // 2. Handle Interruptions
    if (serverContent?.interrupted) {
      console.log("Model interrupted by user");
      this.activeSources.forEach(source => {
        try { source.stop(); } catch (e) {}
      });
      this.activeSources.clear();
      this.nextStartTime = 0;
    }
  }

  public async disconnect() {
    // There isn't a direct 'close' on the session promise wrapper usually, 
    // but we can close the contexts and let the server timeout or connection drop.
    // The SDK `session` object might have close(), but relying on cleaning up local resources is safer.
    if (this.session) {
        // Try to close if method exists on the resolved session
        this.session.then((s: any) => {
            if(s.close) s.close();
        }).catch(() => {});
    }
    this.cleanup();
    this.onDisconnectCallback();
  }

  private cleanup() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.inputAudioContext) {
      this.inputAudioContext.close();
      this.inputAudioContext = null;
    }
    if (this.outputAudioContext) {
      this.outputAudioContext.close();
      this.outputAudioContext = null;
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
  }
}
