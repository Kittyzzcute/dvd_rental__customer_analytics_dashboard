// ═══════════════════════════════════════════════════════
// CHATBOT.JS — Chatbot UI logic + kirim/terima pesan via API
// ═══════════════════════════════════════════════════════

const Chatbot = {
  bubble: null, panel: null, msgArea: null,
  input: null, sendBtn: null, typing: null, badge: null,
  isOpen: false, isSending: false,

  init() {
    this.bubble  = document.getElementById('chatbot-bubble');
    this.panel   = document.getElementById('chatbot-panel');
    this.msgArea = document.getElementById('chatbot-messages');
    this.input   = document.getElementById('chatbot-input');
    this.sendBtn = document.getElementById('chatbot-send');
    this.typing  = document.getElementById('chatbot-typing');
    this.badge   = document.getElementById('chatbot-badge');

    this.bubble.addEventListener('click', () => {
      if (this.bubble._dragJustHappened) return;
      this.toggle();
    });

    Draggable.make(this.bubble, this.bubble, null, (x, y) => {
      State.set('chatbot_position', { x, y });
    });
    const header = this.panel.querySelector('.chatbot-header');
    if (header) Draggable.make(header, this.panel);

    State.subscribe('chatbot_position', (pos) => {
      if (pos && pos.x !== null) Draggable.restorePosition(this.bubble, pos.x, pos.y);
    });

    document.getElementById('chatbot-close').addEventListener('click', () => this.close());
    document.getElementById('chatbot-clear').addEventListener('click', async () => {
      if (confirm('Hapus semua chat history?')) {
        await API.clearChatHistory();
        State.chat_history = [];
        this.renderMessages();
      }
    });

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !this.isSending) {
        e.preventDefault();
        this.sendMessage();
      }
    });
    this.sendBtn.addEventListener('click', () => {
      if (!this.isSending) this.sendMessage();
    });
    document.querySelectorAll('.quick-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const msg = btn.getAttribute('data-msg');
        this.input.value = msg;
        this.sendMessage();
      });
    });

    // ── Voice input (mic button) ──
    const micBtn = document.getElementById('chatbot-mic');
    if (micBtn) {
      micBtn.addEventListener('click', () => {
        if (typeof Voice === 'undefined') return;
        if (Voice.isListening) Voice.stopListening();
        else Voice.startListening();
      });
    }

    // ── Voice toggle (Aria reply pakai suara atau tidak) ──
    const voiceToggle = document.getElementById('chatbot-voice-toggle');
    if (voiceToggle) {
      voiceToggle.addEventListener('click', () => {
        if (typeof Voice === 'undefined') return;
        const enabled = Voice.toggleVoiceReply();
        voiceToggle.textContent = enabled ? '🔊' : '🔇';
        voiceToggle.classList.toggle('voice-off', !enabled);
        voiceToggle.title = enabled ? 'Voice reply ON' : 'Voice reply OFF';
        if (typeof Toast !== 'undefined') {
          Toast.show(enabled ? '🔊 Aria akan reply pakai suara' : '🔇 Voice reply OFF', 'info', 2000);
        }
      });
    }

    State.subscribe('chat_history', () => this.renderMessages());
    setTimeout(() => this.renderMessages(), 100);
  },

  toggle() { this.isOpen ? this.close() : this.open(); },

  open() {
    this.panel.classList.add('open');
    this.isOpen = true;
    const bubbleRect = this.bubble.getBoundingClientRect();
    const panelW = 380, panelH = 580;
    let left = bubbleRect.left - panelW + bubbleRect.width;
    let top  = bubbleRect.top - panelH - 12;
    if (top < 12) top = bubbleRect.bottom + 12;
    if (left < 12) left = 12;
    if (left + panelW > window.innerWidth - 12) left = window.innerWidth - panelW - 12;
    this.panel.style.left = left + 'px';
    this.panel.style.top  = top + 'px';
    this.panel.style.right = 'auto';
    this.panel.style.bottom = 'auto';
    this.bubble.style.display = 'none';
    this.hideBadge();
    setTimeout(() => this.input.focus(), 200);
    if (typeof IdleDetector !== 'undefined') IdleDetector.reset();
  },

  close() {
    this.panel.classList.remove('open');
    this.isOpen = false;
    this.bubble.style.display = 'flex';
  },

  showBadge(count = 1) {
    this.badge.textContent = count;
    this.badge.style.display = 'flex';
  },
  hideBadge() { this.badge.style.display = 'none'; },

  renderMessages() {
    const history = State.chat_history || [];
    if (history.length === 0) {
      this.msgArea.innerHTML = `
        <div class="msg msg-assistant">
          <div class="msg-avatar">🤖</div>
          <div class="msg-content">
            <div class="msg-name">Aria</div>
            <div class="msg-bubble">
              Halo! Aku Aria, AI assistant dashboard ini.<br><br>
              Coba: <i>"Pindahkan KPI ke bawah"</i>, <i>"Buka halaman forecasting"</i>, atau
              <i>"Berapa revenue terbaik?"</i>
            </div>
          </div>
        </div>`;
      return;
    }
    this.msgArea.innerHTML = '';
    history.forEach(msg => this.appendMessage(msg.role, msg.content));
    this.scrollToBottom();
  },

  appendMessage(role, content, cmdResult = null) {
    const displayContent = content.replace(/<DASHBOARD_CMD>[\s\S]*?<\/DASHBOARD_CMD>/g, '').trim();
    const html = this.escapeHtml(displayContent).replace(/\n/g, '<br>');
    const isUser = role === 'user';
    // Don't show "NAVIGATE:" prefix to user
    const cleanCmdResult = cmdResult && cmdResult.startsWith('NAVIGATE:')
      ? '✅ Navigasi ke halaman ' + cmdResult.replace('NAVIGATE:', '')
      : cmdResult;
    const cmdResultHtml = cleanCmdResult
      ? `<div class="msg-cmd-result">✅ ${this.escapeHtml(cleanCmdResult.replace('✅ ', ''))}</div>` : '';

    const msgEl = document.createElement('div');
    msgEl.className = `msg msg-${isUser ? 'user' : 'assistant'}`;
    msgEl.innerHTML = `
      <div class="msg-avatar">${isUser ? '👤' : '🤖'}</div>
      <div class="msg-content">
        <div class="msg-name">${isUser ? 'You' : 'Aria'}</div>
        <div class="msg-bubble">${html}${cmdResultHtml}</div>
      </div>`;
    this.msgArea.appendChild(msgEl);
    this.scrollToBottom();
  },

  scrollToBottom() { this.msgArea.scrollTop = this.msgArea.scrollHeight; },
  showTyping() { this.typing.style.display = 'flex'; this.scrollToBottom(); },
  hideTyping() { this.typing.style.display = 'none'; },

  async sendMessage(text = null) {
    const message = (text !== null ? text : this.input.value).trim();
    if (!message || this.isSending) return;
    this.input.value = '';
    this.isSending = true;
    this.sendBtn.disabled = true;
    this.appendMessage('user', message);
    this.showTyping();
    if (typeof IdleDetector !== 'undefined') IdleDetector.reset();

    try {
      const response = await API.chat(message, State.current_page);
      this.hideTyping();
      this.appendMessage('assistant', response.reply, response.cmd_result);

      // Speak reply pakai voice (kalau voice enabled)
      if (typeof Voice !== 'undefined' && Voice.voiceEnabled) {
        Voice.speak(response.reply);
      }

      if (response.command) {
        await this.applyCommand(response.command, response.cmd_result);
      }
      State.chat_history = [
        ...State.chat_history,
        { role: 'user', content: message },
        { role: 'assistant', content: response.reply },
      ];
      if (response.cmd_result && !response.cmd_result.startsWith('NAVIGATE:')) {
        Toast.show(response.cmd_result, 'success');
      }
    } catch (e) {
      this.hideTyping();
      this.appendMessage('assistant', '❌ Error: ' + e.message);
      Toast.show('Error: ' + e.message, 'danger');
    } finally {
      this.isSending = false;
      this.sendBtn.disabled = false;
      this.input.focus();
    }
  },

  /** Apply dashboard command yang dikirim oleh AI */
  async applyCommand(cmd, cmdResult) {
    const action = cmd.action;
    const params = cmd.params || {};

    switch (action) {
      case 'set_theme':
        await State.set('theme', this._normalizeTheme(params.theme));
        Toast.show(`✅ Tema diubah ke ${params.theme}`, 'success');
        break;
      case 'set_color':
        document.documentElement.style.setProperty('--accent', params.color);
        break;
      case 'set_kpi_position':
        await State.set('kpi_position', params.position || 'top');
        // Re-render current page supaya KPI pindah posisi
        if (typeof Router !== 'undefined') await Router.render(State.current_page);
        break;
      case 'override_kpi':
        // If value is null/empty, DELETE the override
        if (params.value === null || params.value === '' || params.value === undefined) {
          const cleared = { ...State.kpi_overrides };
          delete cleared[params.key];
          await State.set('kpi_overrides', cleared);
        } else {
          const overrides = { ...State.kpi_overrides, [params.key]: params.value };
          await State.set('kpi_overrides', overrides);
        }
        if (typeof Router !== 'undefined') await Router.render(State.current_page);
        break;
      case 'reset_kpi':
        // Explicit reset
        const cleared = { ...State.kpi_overrides };
        delete cleared[params.key];
        await State.set('kpi_overrides', cleared);
        if (typeof Router !== 'undefined') await Router.render(State.current_page);
        Toast.show(`✅ KPI '${params.key}' direset ke nilai asli`, 'success');
        break;
      case 'hide_widget': {
        const hidden = [...(State.hidden_widgets || [])];
        if (!hidden.includes(params.widget_id)) hidden.push(params.widget_id);
        await State.set('hidden_widgets', hidden);
        Theme.applyVisibility();
        break;
      }
      case 'show_widget': {
        const hidden = (State.hidden_widgets || []).filter(w => w !== params.widget_id);
        await State.set('hidden_widgets', hidden);
        Theme.applyVisibility();
        break;
      }
      case 'navigate': {
        // Backend return "NAVIGATE:pagename"
        let page = (params.page || '').toLowerCase();
        if (cmdResult && cmdResult.startsWith('NAVIGATE:')) {
          page = cmdResult.replace('NAVIGATE:', '').trim();
        }
        // Normalize
        const pageMap = {
          'snapshot': 'snapshot', 'business snapshot': 'snapshot',
          'customers': 'customers', 'customers & segments': 'customers',
          'opportunities': 'opportunities', 'growth opportunities': 'opportunities',
          'predictions': 'predictions', 'predictions & risk': 'predictions',
          'forecasting': 'forecasting', 'ai forecasting': 'forecasting',
        };
        const target = pageMap[page] || page;
        if (typeof Router !== 'undefined' && Router.pages[target]) {
          Toast.show(`📍 Navigating to ${target}...`, 'info');
          await Router.navigate(target);
        } else {
          Toast.show(`⚠️ Halaman "${page}" tidak ditemukan`, 'warning');
        }
        break;
      }
      case 'set_layout_mode':
        await State.set('layout_mode', params.mode || 'default');
        break;
      case 'move_widget':
        Toast.show(`📦 Widget "${params.widget_id}" → ${params.position}`, 'info');
        break;
      case 'set_chart_type':
        if (typeof ChartTypes !== 'undefined') {
          ChartTypes.applyCommand(params.chart_id, params.chart_type);
        }
        break;
      case 'set_language':
        if (typeof Voice !== 'undefined') Voice.setLanguage(params.lang || 'id');
        Toast.show(`🌐 Language set to ${params.lang}`, 'info');
        break;
    }
  },

  _normalizeTheme(theme) {
    if (!theme) return 'default';
    const t = theme.toLowerCase();
    const valid = ['default', 'blue', 'dark', 'green', 'purple', 'red'];
    return valid.find(v => t.includes(v)) || 'default';
  },

  /** Show proactive message dari AI saat user idle */
  async triggerProactive() {
    try {
      console.log('📡 Calling /api/proactive-idle...');
      const response = await API.proactiveIdle(State.current_page);
      console.log('✅ Proactive response received:', response.message);

      const message = response.message;

      // 1. Tambah ke chat history (akan muncul di panel)
      this.appendMessage('assistant', message);
      State.chat_history = [
        ...State.chat_history,
        { role: 'assistant', content: message },
      ];

      // 2. Tampilkan floating notification card yang IMPOSSIBLE missed
      this.showFloatingNotification(message);

      // 3. Bubble bounce animation + show badge
      if (this.bubble) {
        this.bubble.classList.add('shake');
        setTimeout(() => this.bubble.classList.remove('shake'), 600);
        if (!this.isOpen) this.showBadge();
      }

      // 4. Toast notification
      if (typeof Toast !== 'undefined') {
        Toast.show('🤖 Aria mulai percakapan!', 'info', 4000);
      }

      // 5. Speak proactive message pakai voice
      if (typeof Voice !== 'undefined' && Voice.voiceEnabled) {
        Voice.speak(message);
      }

      console.log('✅ Proactive AI displayed successfully');
    } catch (e) {
      console.error('❌ Proactive triggerProactive error:', e);
      if (typeof Toast !== 'undefined') Toast.show('Proactive error: ' + e.message, 'danger');
    }
  },

  /** Tampilkan floating notification card di pojok kanan bawah (di atas bubble) */
  showFloatingNotification(message) {
    // Hapus existing notification kalau ada
    const existing = document.getElementById('proactive-floating-card');
    if (existing) existing.remove();

    const card = document.createElement('div');
    card.id = 'proactive-floating-card';
    card.className = 'proactive-floating';
    card.innerHTML = `
      <div class="proactive-floating-header">
        <div class="proactive-floating-avatar">🤖</div>
        <div class="proactive-floating-name">Aria says</div>
        <div class="proactive-floating-tag">PROACTIVE</div>
      </div>
      <div class="proactive-floating-msg">${this.escapeHtml(message)}</div>
      <div class="proactive-floating-actions">
        <button class="proactive-floating-btn primary" id="proactive-open-chat">
          💬 Open Chat
        </button>
        <button class="proactive-floating-btn secondary" id="proactive-dismiss">
          Later
        </button>
      </div>
    `;
    document.body.appendChild(card);

    // Wire up buttons
    document.getElementById('proactive-open-chat').addEventListener('click', () => {
      card.remove();
      if (!this.isOpen) this.open();
    });
    document.getElementById('proactive-dismiss').addEventListener('click', () => {
      card.style.animation = 'proactiveSlide 0.3s reverse';
      setTimeout(() => card.remove(), 300);
    });

    // Auto-dismiss setelah 15 detik
    setTimeout(() => {
      if (document.getElementById('proactive-floating-card')) {
        card.style.animation = 'proactiveSlide 0.4s reverse';
        setTimeout(() => card.remove(), 400);
      }
    }, 15000);
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },
};
