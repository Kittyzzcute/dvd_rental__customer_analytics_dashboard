// ═══════════════════════════════════════════════════════
// VOICE.JS — Speech-to-text input + Text-to-speech output
// Pakai Web Speech API native browser (no library, no API key)
// ═══════════════════════════════════════════════════════

const Voice = {
  recognition: null,    // SpeechRecognition instance
  synthesis: null,      // SpeechSynthesis (window.speechSynthesis)
  isListening: false,
  isSpeaking: false,
  voiceEnabled: true,   // Toggle untuk enable/disable Aria voice reply
  currentLang: 'id-ID', // Default Indonesia

  init() {
    // ── Setup Speech Recognition (input) ──
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      console.warn('⚠️ SpeechRecognition not supported (try Chrome/Edge)');
      return;
    }
    this.recognition = new SR();
    this.recognition.lang = this.currentLang;
    this.recognition.continuous = false;
    this.recognition.interimResults = false;

    this.recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      console.log('🎤 Voice input:', transcript);
      // Inject ke chatbot input dan auto-send
      if (typeof Chatbot !== 'undefined') {
        Chatbot.input.value = transcript;
        Chatbot.sendMessage();
      }
    };

    this.recognition.onerror = (event) => {
      console.error('❌ Speech recognition error:', event.error);
      this.stopListening();
      if (typeof Toast !== 'undefined') {
        Toast.show('Voice error: ' + event.error, 'danger');
      }
    };

    this.recognition.onend = () => {
      this.stopListening();
    };

    // ── Setup Speech Synthesis (output) ──
    if (window.speechSynthesis) {
      this.synthesis = window.speechSynthesis;
      console.log('✅ Voice ready (input + output)');
    } else {
      console.warn('⚠️ SpeechSynthesis not supported');
    }
  },

  /** Start listening to mic, kemudian stop otomatis setelah dapat result */
  startListening() {
    if (!this.recognition) {
      if (typeof Toast !== 'undefined') {
        Toast.show('Voice tidak supported di browser ini. Coba Chrome/Edge.', 'warning');
      }
      return;
    }
    if (this.isListening) return;
    this.isListening = true;
    this.recognition.lang = this.currentLang;
    try {
      this.recognition.start();
      this.updateMicButton(true);
      console.log('🎤 Listening...');
    } catch (e) {
      console.error(e);
      this.isListening = false;
    }
  },

  stopListening() {
    if (!this.recognition) return;
    try { this.recognition.stop(); } catch (e) {}
    this.isListening = false;
    this.updateMicButton(false);
  },

  /** Speak teks pakai TTS (suara Aria) */
  speak(text) {
    if (!this.synthesis || !this.voiceEnabled || !text) return;
    
    // Bersihkan markdown / emoji untuk TTS yang lebih natural
    const clean = text
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`(.*?)`/g, '$1')
      .replace(/[#_~]/g, '')
      .replace(/[^\w\s.,!?;:'"()-]/g, ' ') // strip emoji
      .replace(/\s+/g, ' ')
      .trim();

    if (!clean) return;

    // Cancel speech sebelumnya
    this.synthesis.cancel();

    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = this.currentLang;
    utter.rate = 1.05;
    utter.pitch = 1.0;
    utter.volume = 1.0;

    // Pilih voice yang sesuai bahasa
    const voices = this.synthesis.getVoices();
    const matchVoice = voices.find(v =>
      v.lang.startsWith(this.currentLang.split('-')[0])
    );
    if (matchVoice) utter.voice = matchVoice;

    utter.onstart = () => { this.isSpeaking = true; };
    utter.onend = () => { this.isSpeaking = false; };
    utter.onerror = () => { this.isSpeaking = false; };

    this.synthesis.speak(utter);
  },

  stopSpeaking() {
    if (this.synthesis) this.synthesis.cancel();
    this.isSpeaking = false;
  },

  toggleVoiceReply() {
    this.voiceEnabled = !this.voiceEnabled;
    if (!this.voiceEnabled) this.stopSpeaking();
    return this.voiceEnabled;
  },

  setLanguage(lang) {
    // 'id' → 'id-ID', 'en' → 'en-US'
    const langMap = {
      'id': 'id-ID', 'en': 'en-US',
      'es': 'es-ES', 'fr': 'fr-FR',
      'de': 'de-DE', 'ja': 'ja-JP',
    };
    this.currentLang = langMap[lang] || lang;
    if (this.recognition) this.recognition.lang = this.currentLang;
  },

  updateMicButton(isActive) {
    const btn = document.getElementById('chatbot-mic');
    if (!btn) return;
    btn.classList.toggle('listening', isActive);
    btn.title = isActive ? 'Listening... (klik untuk stop)' : 'Klik untuk bicara';
  },
};
