// ═══════════════════════════════════════════════════════
// API.JS — Wrapper untuk semua HTTP request ke FastAPI backend
// ═══════════════════════════════════════════════════════

const API = {
  base: '',  // sama dengan origin (FastAPI serve kedua-duanya)

  async _fetch(url, opts = {}) {
    const res = await fetch(this.base + url, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    return res.json();
  },

  get(url)         { return this._fetch(url); },
  post(url, body)  { return this._fetch(url, { method: 'POST', body: JSON.stringify(body) }); },
  del(url)         { return this._fetch(url, { method: 'DELETE' }); },

  // ─── Endpoints ───
  health()                   { return this.get('/api/health'); },
  snapshot()                 { return this.get('/api/snapshot'); },
  customers(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.get('/api/customers' + (qs ? '?' + qs : ''));
  },
  customer(id)               { return this.get(`/api/customer/${id}`); },
  opportunities()            { return this.get('/api/opportunities'); },
  predictions()              { return this.get('/api/predictions'); },
  predictRisk(customerId, modelName) {
    return this.post('/api/predict-risk', { customer_id: customerId, model_name: modelName });
  },
  forecasting(horizon = 3)   { return this.get('/api/forecasting?horizon=' + horizon); },

  chat(message, page = 'snapshot') {
    return this.post('/api/chat', { message, page });
  },
  proactiveIdle(page = 'snapshot') {
    return this.post('/api/proactive-idle', { page });
  },
  proactivePage(page = 'snapshot') {
    return this.post('/api/proactive-page', { page });
  },
  proactiveTriggers(page = 'snapshot') {
    return this.get('/api/proactive-triggers?page=' + page);
  },

  getDashboardState()             { return this.get('/api/dashboard-state'); },
  setDashboardState(key, value)   { return this.post('/api/dashboard-state', { key, value }); },
  clearChatHistory()              { return this.del('/api/chat-history'); },
  resetState()                    { return this.post('/api/reset-state', {}); },
};
