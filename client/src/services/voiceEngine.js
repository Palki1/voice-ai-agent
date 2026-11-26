/**
 * VoiceEngine: Continuous Speech-to-Text and Text-to-Speech Engine.
 * Features:
 * - Robust continuous listening across pauses: auto-restarts safely when browser silence timeout occurs.
 * - Prevents audio feedback loops: pauses microphone intake while AI is speaking so speaker output is not captured as user speech.
 * - Accumulates full transcripts across multiple sentences.
 * - Does NOT prematurely submit; lets the user speak freely until they choose to stop or send.
 * - High-clarity Text-to-Speech playback with natural voice selection, markdown cleaning, and sentence chunking.
 */
export class VoiceEngine {
  constructor({ onTranscript, onError, onStateChange }) {
    this.onTranscript = onTranscript || (() => {});
    this.onError = onError || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.recognition = null;
    this.shouldBeListening = false;
    this.isListening = false;
    this.isSpeaking = false;
    this.activeUtterances = [];
    this.accumulatedText = '';
    this.interimText = '';
    this.restartTimeout = null;
    this.voices = [];

    this.initVoices();
    this.initRecognition();
  }

  static isSTTSupported() {
    return typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  }

  static isTTSSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  initVoices() {
    if (!VoiceEngine.isTTSSupported()) return;
    const loadVoices = () => {
      try {
        this.voices = window.speechSynthesis.getVoices() || [];
      } catch (_) {
        this.voices = [];
      }
    };
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  getBestVoice() {
    if (!this.voices || this.voices.length === 0) {
      if (VoiceEngine.isTTSSupported()) {
        try {
          this.voices = window.speechSynthesis.getVoices() || [];
        } catch (_) {}
      }
    }
    // Prefer natural English voices (Google US English, Microsoft Natural, Samantha)
    const englishVoices = this.voices.filter(v => v.lang && v.lang.startsWith('en'));
    const preferred = englishVoices.find(v => 
      /natural|google|jenny|guy|samantha|zira|george/i.test(v.name)
    );
    return preferred || englishVoices[0] || this.voices[0] || null;
  }

  initRecognition() {
    if (!VoiceEngine.isSTTSupported()) {
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;
    this.recognition.lang = navigator.language || 'en-US';

    this.recognition.onstart = () => {
      this.isListening = true;
      this.onStateChange({ isListening: true, isSpeaking: this.isSpeaking });
    };

    this.recognition.onresult = (event) => {
      // If AI is currently speaking, ignore audio to prevent microphone feedback loop
      if (this.isSpeaking) {
        return;
      }

      let newFinal = '';
      let currentInterim = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcriptPart = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          newFinal += transcriptPart;
        } else {
          currentInterim += transcriptPart;
        }
      }

      if (newFinal) {
        const trimmedFinal = newFinal.trim();
        if (trimmedFinal) {
          this.accumulatedText = this.accumulatedText
            ? `${this.accumulatedText} ${trimmedFinal}`
            : trimmedFinal;
          this.accumulatedText = this.accumulatedText.replace(/\s+/g, ' ').trim();
        }
        this.interimText = '';
      } else {
        this.interimText = currentInterim;
      }

      const fullLiveText = (this.accumulatedText + ' ' + this.interimText).replace(/\s+/g, ' ').trim();
      this.onTranscript({
        text: fullLiveText,
        accumulated: this.accumulatedText,
        interim: this.interimText
      });
    };

    this.recognition.onerror = (event) => {
      if (event.error === 'no-speech') {
        // Natural pause during speech: ignore, onend will safely restart if shouldBeListening is true
        return;
      }
      if (event.error === 'aborted') {
        // Speech recognition intentionally paused/stopped
        return;
      }

      console.warn('[VoiceEngine STT Warning]', event.error);
      if (event.error === 'not-allowed') {
        this.shouldBeListening = false;
        this.isListening = false;
        this.onStateChange({ isListening: false, isSpeaking: this.isSpeaking });
        this.onError('Microphone permission was denied. Please allow microphone access in your browser.');
      }
    };

    this.recognition.onend = () => {
      this.isListening = false;
      // Auto-restart safely with a debounce to prevent Chrome InvalidStateError
      if (this.shouldBeListening && !this.isSpeaking) {
        if (this.restartTimeout) clearTimeout(this.restartTimeout);
        this.restartTimeout = setTimeout(() => {
          if (this.shouldBeListening && !this.isSpeaking && !this.isListening) {
            try {
              this.recognition.start();
            } catch (e) {
              // Ignore restart error if already started
            }
          }
        }, 150);
        return;
      }
      this.onStateChange({ isListening: false, isSpeaking: this.isSpeaking });
    };
  }

  async checkPermission() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { supported: false, granted: false };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      return { supported: true, granted: true };
    } catch (err) {
      return { supported: true, granted: false, error: err.name };
    }
  }

  startListening(initialText = '') {
    if (!this.recognition) {
      this.onError('Speech recognition is not supported in this browser. Please use Google Chrome or Microsoft Edge.');
      return;
    }

    // Stop speaking if AI is talking when user clicks mic
    if (this.isSpeaking) {
      this.stopSpeaking();
    }

    this.shouldBeListening = true;
    this.accumulatedText = (initialText || '').trim();
    this.interimText = '';

    if (!this.isListening) {
      try {
        this.recognition.start();
      } catch (err) {
        // Recognition may already be running
      }
    }
  }

  /**
   * Stops listening and returns the total accumulated transcript.
   */
  stopListening() {
    this.shouldBeListening = false;
    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }

    const finalText = (this.accumulatedText + ' ' + this.interimText).replace(/\s+/g, ' ').trim();

    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch (err) {
        // Ignored
      }
    }

    this.isListening = false;
    this.accumulatedText = '';
    this.interimText = '';
    this.onStateChange({ isListening: false, isSpeaking: this.isSpeaking });
    return finalText;
  }

  /**
   * Clean text for high-quality SpeechSynthesis output without markdown glitches
   */
  static cleanSpeechText(text) {
    if (!text) return '';
    return text
      .replace(/https?:\/\/\S+/g, '') // remove URLs
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [title](url) -> title
      .replace(/[*#_`~\[\]\(\)\{\}\<\>|\\]/g, ' ') // remove markdown symbols
      .replace(/•|\-|\+/g, ' ') // remove bullet markers
      .replace(/\s+/g, ' ')
      .trim();
  }

  speak(text) {
    if (!VoiceEngine.isTTSSupported() || !text) {
      return;
    }

    this.stopSpeaking();

    // Temporarily pause speech recognition while speaking to avoid recording AI speech
    const wasListening = this.shouldBeListening;
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch (_) {}
    }

    const cleanText = VoiceEngine.cleanSpeechText(text);
    if (!cleanText) return;

    // Split long text into sentences for reliable Chrome playback
    const sentences = cleanText.match(/[^.!?]+[.!?]+|\S+/g) || [cleanText];
    const voice = this.getBestVoice();
    this.isSpeaking = true;
    this.onStateChange({ isListening: false, isSpeaking: true });

    this.activeUtterances = [];
    let currentIndex = 0;

    const speakNextSentence = () => {
      if (currentIndex >= sentences.length || !this.isSpeaking) {
        this.isSpeaking = false;
        this.activeUtterances = [];
        this.onStateChange({ isListening: this.isListening, isSpeaking: false });
        
        // If user was previously listening, resume after speech echo clears
        if (wasListening && this.shouldBeListening) {
          setTimeout(() => {
            if (this.shouldBeListening && !this.isSpeaking && !this.isListening) {
              try {
                this.recognition.start();
              } catch (_) {}
            }
          }, 300);
        }
        return;
      }

      const sentenceText = sentences[currentIndex].trim();
      currentIndex++;
      if (!sentenceText) {
        speakNextSentence();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(sentenceText);
      if (voice) utterance.voice = voice;
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.lang = 'en-US';

      utterance.onend = () => {
        speakNextSentence();
      };

      utterance.onerror = (err) => {
        console.warn('[VoiceEngine TTS Chunk Error]', err);
        speakNextSentence();
      };

      this.activeUtterances.push(utterance);
      window.speechSynthesis.speak(utterance);
    };

    speakNextSentence();
  }

  stopSpeaking() {
    if (VoiceEngine.isTTSSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch (err) {
        // Ignored
      }
    }
    this.isSpeaking = false;
    this.activeUtterances = [];
    this.onStateChange({ isListening: this.isListening, isSpeaking: false });
  }

  cleanup() {
    this.shouldBeListening = false;
    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }
    this.stopListening();
    this.stopSpeaking();
  }
}
