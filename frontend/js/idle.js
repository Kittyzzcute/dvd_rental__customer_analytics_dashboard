// ═══════════════════════════════════════════════════════
// IDLE.JS — User idle detection (mouse, keyboard)
// Setelah idle > X detik, trigger proactive AI message.
// ═══════════════════════════════════════════════════════

const IdleDetector = {
  idleTimer:    null,
  idleSeconds:  30,
  triggered:    false,
  lastActivity: Date.now(),

  init(seconds = 30) {
    this.idleSeconds = seconds;
    this.reset();

    let lastMove = 0;
    document.addEventListener('mousemove', () => {
      const now = Date.now();
      if (now - lastMove > 2000) {
        lastMove = now;
        this.reset();
      }
    });
    document.addEventListener('keydown', () => this.reset());
    document.addEventListener('click', () => this.reset());

    console.log(`✅ IdleDetector active (trigger after ${seconds}s)`);
  },

  reset() {
    this.lastActivity = Date.now();
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.triggered = false;
    this.idleTimer = setTimeout(() => this.onIdle(), this.idleSeconds * 1000);
  },

  async onIdle() {
    if (this.triggered) return;
    this.triggered = true;

    console.log('💤 User idle detected, triggering proactive AI...');

    // FIX: Chatbot adalah const literal, bukan attached ke window
    // Cek langsung dengan typeof, bukan window.Chatbot
    if (typeof Chatbot === 'undefined') {
      console.error('❌ Chatbot global not found');
      return;
    }

    try {
      await Chatbot.triggerProactive();
      console.log('✅ Proactive AI triggered successfully');
    } catch (e) {
      console.error('❌ Proactive AI failed:', e);
      if (typeof Toast !== 'undefined') {
        Toast.show('Proactive AI error: ' + e.message, 'danger');
      }
    }
  },
};
