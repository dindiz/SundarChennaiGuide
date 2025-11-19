import { Modality } from "@google/genai";

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export interface LiveConfig {
  model: string;
  systemInstruction: string;
  voiceName: string;
}

export interface AudioVolumeState {
  inputVolume: number;
  outputVolume: number;
}
