// ═══════════════════════════════════════════════════════
// ROUTER.JS — Page navigation handler
// ═══════════════════════════════════════════════════════

const Router = {
  pages: {
    snapshot:      PageSnapshot,
    customers:     PageCustomers,
    opportunities: PageOpportunities,
    predictions:   PagePredictions,
    forecasting:   PageForecasting,
  },

  init() {
    // Wire up sidebar navigation
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const page = btn.getAttribute('data-page');
        this.navigate(page);
      });
    });
  },

  async navigate(pageName) {
    if (!this.pages[pageName]) {
      console.warn('Unknown page:', pageName);
      return;
    }

    // Update active sidebar item
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    const activeBtn = document.querySelector(`.nav-item[data-page="${pageName}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    State.current_page = pageName;

    // Reset idle saat ganti page
    if (typeof IdleDetector !== 'undefined') IdleDetector.reset();

    // Render
    await this.render(pageName);
  },

  async render(pageName) {
    const container = document.getElementById('page-content');
    container.innerHTML = '';
    await this.pages[pageName].render(container);

    // Apply theme/layout settings ke page baru
    Theme.applyVisibility();
    Theme.applyKpiPosition(State.kpi_position);

    // Enable drag-and-drop untuk semua widget di page ini
    if (typeof WidgetDnD !== 'undefined') {
      const pageContainer = document.getElementById('page-content');
      if (pageContainer) {
        // Apply saved order, then enable DnD
        setTimeout(() => {
          WidgetDnD.applyOrder(pageContainer, pageName);
          WidgetDnD.enableForContainer(pageContainer, pageName);
        }, 100);
      }
    }

    // Load proactive triggers (data anomalies)
    this.loadProactiveTriggers();
    
    // Load proactive PAGE comment dari AI (setiap kali ganti page)
    this.loadPageProactive(pageName);
  },

  async loadPageProactive(pageName) {
    // Throttle: jangan trigger 2x untuk page yang sama dalam 30 detik
    const lastKey = `proactive_page_last_${pageName}`;
    const lastTime = parseInt(sessionStorage.getItem(lastKey) || '0');
    const now = Date.now();
    if (now - lastTime < 30000) return;
    sessionStorage.setItem(lastKey, now.toString());

    try {
      const response = await API.proactivePage(pageName);
      if (response.message && response.message.trim()) {
        // Show floating comment di pojok kanan atas (berbeda dari idle popup)
        this.showPageInsight(response.message, pageName);
      }
    } catch (e) {
      console.warn('Page proactive failed:', e);
    }
  },

  showPageInsight(message, page) {
    // Hapus existing card kalau ada
    const existing = document.getElementById('page-insight-card');
    if (existing) existing.remove();

    const card = document.createElement('div');
    card.id = 'page-insight-card';
    card.className = 'page-insight';
    card.innerHTML = `
      <div class="page-insight-header">
        <div class="page-insight-avatar">🤖</div>
        <div class="page-insight-name">Aria observes</div>
        <button class="page-insight-close" id="page-insight-close">✕</button>
      </div>
      <div class="page-insight-msg">${this.escapeHtml(message)}</div>
      <button class="page-insight-action" id="page-insight-explain">
        🎙️ Tell me more
      </button>
    `;
    document.body.appendChild(card);

    document.getElementById('page-insight-close').addEventListener('click', () => {
      card.style.animation = 'pageInsightSlide 0.3s reverse';
      setTimeout(() => card.remove(), 300);
    });
    document.getElementById('page-insight-explain').addEventListener('click', () => {
      card.remove();
      if (typeof Chatbot !== 'undefined') {
        Chatbot.input.value = `Jelaskan lebih detail: "${message}"`;
        Chatbot.open();
        Chatbot.sendMessage();
      }
    });

    // Auto-dismiss setelah 12 detik
    setTimeout(() => {
      const c = document.getElementById('page-insight-card');
      if (c) {
        c.style.animation = 'pageInsightSlide 0.3s reverse';
        setTimeout(() => c.remove(), 300);
      }
    }, 12000);
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  async loadProactiveTriggers() {
    try {
      const r = await API.proactiveTriggers(State.current_page);
      const container = document.getElementById('proactive-banners');
      if (!container) return;

      const dismissed = JSON.parse(localStorage.getItem('proactive_dismissed') || '[]');
      const triggers = (r.triggers || []).filter(t => !dismissed.includes(t.id));

      if (triggers.length === 0) {
        container.innerHTML = '';
        return;
      }

      container.innerHTML = triggers.map(t => `
        <div class="proactive-banner ${t.type}" data-trigger-id="${t.id}">
          <div class="proactive-banner-content">
            <div class="proactive-banner-title">${t.icon} Aria — AI Insight</div>
            <div class="proactive-banner-msg">${t.message}</div>
            <div class="proactive-banner-sug">💡 ${t.suggestion}</div>
          </div>
          <button class="proactive-banner-dismiss" onclick="Router.dismissTrigger('${t.id}')">✕</button>
        </div>
      `).join('');
    } catch (e) {
      console.warn('Proactive triggers failed:', e);
    }
  },

  dismissTrigger(id) {
    const dismissed = JSON.parse(localStorage.getItem('proactive_dismissed') || '[]');
    if (!dismissed.includes(id)) dismissed.push(id);
    localStorage.setItem('proactive_dismissed', JSON.stringify(dismissed));
    const el = document.querySelector(`[data-trigger-id="${id}"]`);
    if (el) el.remove();
  },
};
