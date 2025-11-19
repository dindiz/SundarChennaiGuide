import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Phone, PhoneOff, MapPin, Coffee, Info, Loader2 } from 'lucide-react';
import { GeminiLiveService } from './services/geminiLive';
import Visualizer from './components/Visualizer';
import { ConnectionState } from './types';

// Chennai-themed quotes
const QUOTES = [
  "Vanakkam! Ready to explore Chennai?",
  "Filter coffee loading...",
  "Mind the auto-rickshaws!",
  "It's not Madras, it's Chennai!",
  "Let's go to Marina Beach?",
];

const App: React.FC = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [volumeState, setVolumeState] = useState({ input: 0, output: 0 });
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const liveServiceRef = useRef<GeminiLiveService | null>(null);

  // Cycle quotes while connecting
  useEffect(() => {
    let interval: any;
    if (connectionState === ConnectionState.CONNECTING) {
      interval = setInterval(() => {
        setQuoteIndex((prev) => (prev + 1) % QUOTES.length);
      }, 2000);
    }
    return () => clearInterval(interval);
  }, [connectionState]);

  const handleVolumeChange = useCallback((input: number, output: number) => {
    // Smooth out the volume updates slightly for React state to avoid thrashing too hard
    // though usually doing this via ref or canvas direct update is better, for this scale it's fine.
    setVolumeState({ input, output });
  }, []);

  const handleDisconnect = useCallback(() => {
    setConnectionState(ConnectionState.DISCONNECTED);
    setVolumeState({ input: 0, output: 0 });
    liveServiceRef.current = null;
  }, []);

  const handleError = useCallback((e: any) => {
    console.error(e);
    setConnectionState(ConnectionState.ERROR);
    setErrorMsg("Failed to connect. Please check your API key or network.");
    liveServiceRef.current = null;
  }, []);

  const toggleConnection = async () => {
    if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) {
      // Disconnect
      if (liveServiceRef.current) {
        await liveServiceRef.current.disconnect();
      }
    } else {
      // Connect
      setErrorMsg(null);
      setConnectionState(ConnectionState.CONNECTING);
      
      const apiKey = process.env.API_KEY;
      if (!apiKey) {
        setConnectionState(ConnectionState.ERROR);
        setErrorMsg("API Key not found in environment.");
        return;
      }

      const service = new GeminiLiveService(apiKey);
      liveServiceRef.current = service;

      try {
        await service.connect(
          handleDisconnect,
          handleError,
          handleVolumeChange
        );
        setConnectionState(ConnectionState.CONNECTED);
      } catch (err) {
        handleError(err);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col items-center justify-center p-4">
      
      {/* Header Section */}
      <div className="max-w-md w-full mb-8 text-center space-y-2">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-orange-500/20 text-orange-500 mb-4 ring-4 ring-orange-500/10 animate-pulse-slow">
          <MapPin size={32} />
        </div>
        <h1 className="text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-orange-400 to-yellow-400">
          Sundar
        </h1>
        <p className="text-slate-400 font-light text-lg">
          Your humorous local guide to <span className="text-white font-medium">Chennai</span>
        </p>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-md bg-slate-800/50 border border-slate-700 rounded-3xl p-6 shadow-2xl backdrop-blur-xl">
        
        {/* Status Display */}
        <div className="mb-8 text-center min-h-[60px] flex items-center justify-center">
          {connectionState === ConnectionState.DISCONNECTED && (
            <div className="text-slate-400 flex items-center gap-2">
              <Coffee className="w-5 h-5" />
              <span>Ready to chat? Press start.</span>
            </div>
          )}
          
          {connectionState === ConnectionState.CONNECTING && (
            <div className="text-orange-400 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-sm font-medium animate-pulse">{QUOTES[quoteIndex]}</span>
            </div>
          )}

          {connectionState === ConnectionState.CONNECTED && (
            <div className="px-4 py-1 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 text-sm font-medium flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
              Live with Sundar
            </div>
          )}

          {connectionState === ConnectionState.ERROR && (
            <div className="text-red-400 text-sm text-center px-4">
              {errorMsg || "Something went wrong. Aiyo!"}
            </div>
          )}
        </div>

        {/* Visualizer Area */}
        <div className="mb-8 relative">
          <Visualizer 
            isActive={connectionState === ConnectionState.CONNECTED}
            inputVolume={volumeState.input}
            outputVolume={volumeState.output}
          />
          
          {/* Decor items */}
          <div className="absolute -top-2 -right-2 w-8 h-8 bg-yellow-500/10 rounded-full flex items-center justify-center border border-yellow-500/20">
             <span className="text-xs">☀️</span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex justify-center gap-6">
          <button
            onClick={toggleConnection}
            disabled={connectionState === ConnectionState.CONNECTING}
            className={`
              relative group flex items-center justify-center w-20 h-20 rounded-full transition-all duration-300 shadow-lg
              ${connectionState === ConnectionState.CONNECTED 
                ? 'bg-red-500 hover:bg-red-600 text-white ring-4 ring-red-500/20' 
                : 'bg-gradient-to-tr from-orange-500 to-yellow-500 hover:scale-105 text-white ring-4 ring-orange-500/20'}
              disabled:opacity-50 disabled:scale-100
            `}
          >
            {connectionState === ConnectionState.CONNECTED ? (
              <PhoneOff size={32} />
            ) : (
              <Mic size={32} />
            )}
            
            {/* Ripple effect when connected */}
            {connectionState === ConnectionState.CONNECTED && (
              <span className="absolute inset-0 rounded-full border border-red-400 opacity-0 animate-ping"></span>
            )}
          </button>
        </div>

        <div className="mt-8 text-center">
          <p className="text-xs text-slate-500">
            {connectionState === ConnectionState.CONNECTED 
              ? "Tap to hang up" 
              : "Tap the mic to start talking"}
          </p>
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-12 max-w-lg text-center space-y-4">
         <div className="flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Info size={14} />
            <span>Powered by Gemini 2.5 Flash Live API</span>
         </div>
         <p className="text-xs text-slate-600">
           Allow microphone access to talk to Sundar. <br/>
           He might judge your filter coffee preference.
         </p>
      </div>

    </div>
  );
};

export default App;