import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api.js';
import { VoiceEngine } from '../services/voiceEngine.js';
import {
  Mic, MicOff, Volume2, VolumeX, Send, AlertCircle, Bot, User,
  Sparkles, Play, Award, RotateCcw, Square, Loader2, Info
} from 'lucide-react';

const SUGGESTED_QUERIES = [
  'What are your pricing plans?',
  'Schedule a product demo',
  'What is your refund policy?',
  'Are you SOC2 compliant?',
  'Tell me about SalesPilot AI features',
];

function AudioWaveVisualizer({ color = 'emerald' }) {
  const barClass = color === 'emerald' ? 'bg-emerald-500' : 'bg-blue-600';
  return (
    <div className="flex items-center space-x-1 h-5 px-2">
      <span className={`w-1 rounded-full ${barClass} animate-sound-wave-1`} />
      <span className={`w-1 rounded-full ${barClass} animate-sound-wave-2`} />
      <span className={`w-1 rounded-full ${barClass} animate-sound-wave-3`} />
      <span className={`w-1 rounded-full ${barClass} animate-sound-wave-4`} />
      <span className={`w-1 rounded-full ${barClass} animate-sound-wave-5`} />
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-start space-x-3">
      <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/20">
        SP
      </div>
      <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-sm flex items-center space-x-1.5">
        <span className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        <span className="ml-2 text-sm text-slate-500 font-medium">Alex is thinking...</span>
      </div>
    </div>
  );
}

function MessageBubble({ message, onPlayAudio }) {
  const isUser = message.sender === 'user';
  const time = new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 shadow-xs ${
        isUser 
          ? 'bg-slate-200 text-slate-700' 
          : 'bg-blue-600 text-white shadow-blue-500/20'
      }`}>
        {isUser ? <User className="w-4 h-4" /> : 'SP'}
      </div>

      {/* Bubble */}
      <div className={`max-w-[80%] rounded-2xl px-5 py-4 shadow-xs ${
        isUser
          ? 'bg-blue-600 text-white rounded-tr-sm shadow-blue-500/15'
          : 'bg-white border border-slate-200/90 text-slate-800 rounded-tl-sm'
      }`}>
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>

        {/* Tool badges */}
        {message.tools && message.tools.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
            {message.tools.map((t, i) => (
              <span key={i} className="inline-flex items-center gap-1 text-xs font-mono bg-blue-50 text-blue-700 border border-blue-200/80 px-2.5 py-0.5 rounded-lg">
                <Sparkles className="w-2.5 h-2.5" />
                {t.name}
              </span>
            ))}
          </div>
        )}

        {/* Footer row */}
        <div className={`mt-2.5 flex items-center gap-3 text-xs ${isUser ? 'text-blue-100 justify-end' : 'text-slate-400 justify-between'}`}>
          <span>{time}</span>
          {!isUser && (
            <button
              type="button"
              onClick={() => onPlayAudio(message.content)}
              className="flex items-center gap-1 text-blue-600 hover:text-blue-800 transition-colors font-semibold"
              title="Listen aloud"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Listen</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VoiceAgentView({ onLeadCreated }) {
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loadingTurn, setLoadingTurn] = useState(false);
  const [activeLead, setActiveLead] = useState(null);
  const [sttSupported, setSttSupported] = useState(true);

  const voiceEngineRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const conversationIdRef = useRef(null);

  // Keep ref in sync with state for async callbacks
  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  // Initialize voice engine and session
  useEffect(() => {
    const engine = new VoiceEngine({
      onTranscript: ({ text }) => {
        if (text) setInputText(text);
      },
      onError: (err) => setErrorMsg(err),
      onStateChange: ({ isListening: l, isSpeaking: s }) => {
        setIsListening(l);
        setIsSpeaking(s);
      }
    });

    voiceEngineRef.current = engine;
    setSttSupported(VoiceEngine.isSTTSupported());

    // Boot session and load history
    (async () => {
      const id = await ensureSession();
      if (id) fetchHistory(id);
    })();

    return () => engine.cleanup();
  }, []);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loadingTurn]);

  const ensureSession = async () => {
    if (conversationIdRef.current) return conversationIdRef.current;
    try {
      const res = await api.post('/ai/conversations/start', { channel: 'voice' });
      const newId = res.data.conversationId;
      setConversationId(newId);
      conversationIdRef.current = newId;
      return newId;
    } catch (e) {
      console.error('[VoiceAgent] Session start error:', e);
      return null;
    }
  };

  const fetchHistory = async (convId) => {
    if (!convId) return;
    try {
      const res = await api.get(`/ai/conversations/${convId}/messages`);
      const fetched = res.data.messages || [];
      if (fetched.length > 0) {
        setMessages(fetched);
      } else {
        setMessages([{
          sender: 'assistant',
          content: "Hello! I'm Alex, your AI Sales Representative at SalesPilot AI.\n\nI can answer any questions about our products, help you explore pricing, qualify your requirements, and schedule a live demo. Feel free to type or use the microphone below.\n\nHow can I assist you today?",
          timestamp: new Date().toISOString()
        }]);
      }
    } catch (_) {
      // Fallback greeting on network error
      setMessages([{
        sender: 'assistant',
        content: "Hello! I'm Alex, your AI Sales Representative. How can I help you today?",
        timestamp: new Date().toISOString()
      }]);
    }
  };

  const toggleRecording = async () => {
    setErrorMsg('');
    const engine = voiceEngineRef.current;
    if (!engine) return;

    if (isListening) {
      // Stop and keep text in input
      const recorded = engine.stopListening();
      if (recorded?.trim()) setInputText(recorded.trim());
      return;
    }

    // Check mic permission first
    const perm = await engine.checkPermission();
    if (!perm.granted) {
      setErrorMsg(
        perm.error === 'NotFoundError'
          ? 'No microphone detected. Please connect a microphone and try again.'
          : 'Microphone access was denied. Please allow microphone permissions in your browser address bar and refresh.'
      );
      return;
    }

    // Interrupt AI speech if speaking
    if (isSpeaking) engine.stopSpeaking();

    // Start continuous speech accumulation
    engine.startListening(inputText);
  };

  const handleSendMessage = useCallback(async (textOverride) => {
    const engine = voiceEngineRef.current;

    // If recording, flush transcript and stop microphone before sending
    let text = textOverride;
    if (isListening && engine) {
      const flushed = engine.stopListening();
      if (!text) text = flushed || inputText;
    } else if (!text) {
      text = inputText;
    }

    text = (text || '').trim();
    if (!text || loadingTurn) return;

    setInputText('');
    setErrorMsg('');
    setLoadingTurn(true);

    const userTurn = { sender: 'user', content: text, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, userTurn]);

    try {
      const activeId = await ensureSession();
      if (!activeId) throw new Error('Could not initialize session.');

      const res = await api.post('/ai/chat', {
        conversationId: activeId,
        userMessage: text,
        channel: 'voice'
      });

      const reply = res.data.assistantReply;
      const assistantTurn = {
        sender: 'assistant',
        content: reply,
        timestamp: new Date().toISOString(),
        tools: res.data.executedTools || []
      };

      setMessages(prev => [...prev, assistantTurn]);

      // Check if lead was qualified
      const qualTool = res.data.executedTools?.find(t => t.name === 'qualify_lead');
      if (qualTool?.result?.success) {
        setActiveLead(qualTool.result);
        onLeadCreated?.();
      }

      // Speak response if audio not muted
      if (!audioMuted && VoiceEngine.isTTSSupported() && engine) {
        engine.speak(reply);
      }
    } catch (err) {
      const errMsg = err.response?.data?.error || err.message || 'Failed to generate response. Please try again.';
      setErrorMsg(errMsg);
      // Remove the optimistic user turn on error
      setMessages(prev => prev.filter(m => m !== userTurn));
    } finally {
      setLoadingTurn(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [inputText, isListening, loadingTurn, audioMuted]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handlePlayAudio = (text) => {
    if (VoiceEngine.isTTSSupported() && voiceEngineRef.current) {
      voiceEngineRef.current.speak(text);
    }
  };

  const handleMuteToggle = () => {
    if (!audioMuted && isSpeaking) voiceEngineRef.current?.stopSpeaking();
    setAudioMuted(m => !m);
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Page Header */}
      <div className="bg-white border border-slate-200/80 rounded-2xl px-6 py-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Voice Console</h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full">
                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                Live Session
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Speak or type anything. Alex uses Gemini AI with RAG knowledge retrieval to answer questions and qualify leads.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Lead Score Badge */}
            {activeLead && (
              <div className="flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-200 px-4 py-2 rounded-xl text-sm font-bold shadow-sm">
                <Award className="w-4 h-4 text-emerald-600" />
                <span>Lead Score: {activeLead.leadScore}/100</span>
              </div>
            )}

            {/* Mute Toggle */}
            <button
              type="button"
              onClick={handleMuteToggle}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-all shadow-sm ${
                audioMuted
                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200'
              }`}
              title={audioMuted ? 'Enable AI voice' : 'Mute AI voice'}
            >
              {audioMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-blue-600" />}
              <span>{audioMuted ? 'Voice Muted' : 'Voice On'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">{errorMsg}</p>
          </div>
          <button onClick={() => setErrorMsg('')} className="text-amber-600 hover:text-amber-900 font-bold text-lg leading-none">&times;</button>
        </div>
      )}

      {/* Chat Container */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col overflow-hidden" style={{ minHeight: '560px', maxHeight: '72vh' }}>

        {/* Messages Area */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6 thin-scrollbar bg-slate-50/40">
          {messages.map((m, idx) => (
            <MessageBubble key={idx} message={m} onPlayAudio={handlePlayAudio} />
          ))}

          {loadingTurn && <TypingIndicator />}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Prompts Strip */}
        {messages.length <= 1 && !loadingTurn && (
          <div className="px-6 py-3 border-t border-slate-100 bg-white">
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">Suggested questions</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUERIES.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(q)}
                  disabled={loadingTurn}
                  className="text-xs bg-slate-50 hover:bg-blue-50/70 text-slate-700 hover:text-blue-700 border border-slate-200/80 hover:border-blue-200 rounded-lg px-3 py-1.5 transition-colors font-medium shadow-sm"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Voice Recording Status Bar */}
        {isListening && (
          <div className="px-6 py-3 bg-gradient-to-r from-emerald-50 to-teal-50 border-t border-emerald-200/80 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AudioWaveVisualizer color="emerald" />
              <span className="text-sm font-bold text-emerald-800">Microphone Listening</span>
              <span className="text-xs text-emerald-700 hidden sm:inline">- Speak freely, pauses are kept. Click mic or Send when done.</span>
            </div>
            <button
              type="button"
              onClick={toggleRecording}
              className="text-xs font-bold text-emerald-900 bg-white border border-emerald-300 px-3 py-1 rounded-lg hover:bg-emerald-100 flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Square className="w-3 h-3 fill-current text-emerald-700" />
              Stop Recording
            </button>
          </div>
        )}

        {/* Speaking Status Bar */}
        {isSpeaking && !isListening && (
          <div className="px-6 py-2.5 bg-gradient-to-r from-blue-50 to-indigo-50 border-t border-blue-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <AudioWaveVisualizer color="blue" />
              <span className="text-sm font-bold text-blue-900">Alex is speaking...</span>
            </div>
            <button
              type="button"
              onClick={() => voiceEngineRef.current?.stopSpeaking()}
              className="text-xs font-bold text-blue-900 bg-white border border-blue-200 px-3 py-1 rounded-lg hover:bg-blue-100 transition-colors shadow-sm"
            >
              Stop Voice
            </button>
          </div>
        )}

        {/* Input Bar */}
        <div className="p-4 border-t border-slate-200/80 bg-white">
          {!sttSupported && (
            <div className="flex items-center gap-2 mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>Voice input requires Google Chrome or Microsoft Edge. Use text input below.</span>
            </div>
          )}

          <div className="flex items-center gap-3">
            {/* Text Input with embedded Mic button */}
            <div className="relative flex-1">
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? 'Listening... Keep speaking, pauses are okay.'
                    : 'Ask about pricing, features, or book a demo...'
                }
                disabled={loadingTurn}
                className={`w-full text-sm border rounded-xl pl-4 pr-14 py-3.5 focus:outline-none focus:ring-2 transition-all placeholder:text-slate-400 ${
                  isListening
                    ? 'border-emerald-400 ring-2 ring-emerald-100 bg-emerald-50/20 text-slate-900'
                    : 'border-slate-200/90 focus:border-blue-600 focus:ring-blue-100 bg-slate-50/40 focus:bg-white text-slate-900'
                }`}
              />

              {/* Mic Button - embedded inside input */}
              {sttSupported && (
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={loadingTurn}
                  title={isListening ? 'Stop recording' : 'Start voice recording'}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all ${
                    isListening
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-500/30 animate-pulse'
                      : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50'
                  }`}
                >
                  {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              )}
            </div>

            {/* Send Button */}
            <button
              type="button"
              onClick={() => handleSendMessage()}
              disabled={loadingTurn || (!inputText.trim() && !isListening)}
              className="flex items-center gap-2 px-5 py-3.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition-all disabled:opacity-40 shadow-sm shadow-blue-500/20 shrink-0"
            >
              {loadingTurn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{loadingTurn ? 'Sending...' : 'Send'}</span>
            </button>
          </div>

          <p className="mt-2 text-xs text-slate-400 text-center">
            {isListening
              ? 'Recording is active. Click the red mic to stop, then Send to submit.'
              : 'Press Enter to send, or click the microphone to speak.'}
          </p>
        </div>
      </div>
    </div>
  );
}
