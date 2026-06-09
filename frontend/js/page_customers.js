// ═══════════════════════════════════════════════════════
// PAGE_CUSTOMERS.JS — Halaman Customers & Segments
// ═══════════════════════════════════════════════════════

const PageCustomers = {
  filters: { segment: '', risk: '', country: '', tier: '', sort_by: 'spending_desc' },
  selected_id: null,

  async render(container) {
    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">👥 Customers & Segments</div>
        <div class="page-sub">Filter pelanggan dan buka detail 360° tiap customer.</div>
      </div>
      <div id="customers-content"><div class="loader-spinner" style="margin:60px auto"></div></div>
    `;

    if (this.selected_id) {
      await this.renderDetail(this.selected_id);
    } else {
      await this.renderList();
    }
  },

  async renderList() {
    try {
      const params = {};
      if (this.filters.segment) params.segment = this.filters.segment;
      if (this.filters.risk)    params.risk    = this.filters.risk;
      if (this.filters.country) params.country = this.filters.country;
      if (this.filters.tier)    params.tier    = this.filters.tier;
      params.sort_by = this.filters.sort_by;

      const data = await API.customers(params);
      const segs = data.segments;
      const segDefs = {
        Champions: { icon: '🏆', color: '#f59e0b', desc: 'High recency, frequency & spend' },
        Loyal:     { icon: '💙', color: '#3b82f6', desc: 'Regular renters — high potential' },
        'At Risk': { icon: '⚠️', color: '#ef4444', desc: 'Declining activity — act now' },
        Lost:      { icon: '💤', color: '#94a3b8', desc: 'Low across all dimensions' },
      };

      const segHtml = Object.entries(segDefs).map(([seg, def]) => {
        const s = segs[seg] || { count: 0, revenue: 0, pct: 0 };
        const segId = seg.toLowerCase().replace(/\s+/g, '_');
        return `
          <div class="kpi-card" data-widget-id="cust_segment_${segId}" style="border-left:4px solid ${def.color}">
            <div style="font-size:1.05rem">${def.icon}</div>
            <div style="font-weight:700;font-size:0.88rem;margin-top:3px">${seg}</div>
            <div style="font-size:1.6rem;font-weight:800;color:${def.color};line-height:1.1">${s.count}</div>
            <div style="background:#e5e7eb;border-radius:99px;height:5px;margin:5px 0">
              <div style="background:${def.color};width:${Math.round(s.pct)}%;height:5px;border-radius:99px"></div>
            </div>
            <div style="font-size:0.7rem;color:var(--text-muted)">
              ${s.pct.toFixed(1)}% · $${Math.round(s.revenue).toLocaleString()} revenue
            </div>
            <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px">${def.desc}</div>
          </div>
        `;
      }).join('');

      const filterHtml = `
        <div class="filter-bar" data-widget-id="cust_filter_bar">
          <div>
            <label>Segment</label>
            <select id="f-segment">
              <option value="">All segments</option>
              <option value="Champions">Champions</option>
              <option value="Loyal">Loyal</option>
              <option value="At Risk">At Risk</option>
              <option value="Lost">Lost</option>
            </select>
          </div>
          <div>
            <label>Risk</label>
            <select id="f-risk">
              <option value="">All</option>
              <option value="high">High Risk Only</option>
              <option value="low">Low Risk Only</option>
            </select>
          </div>
          <div>
            <label>Country</label>
            <select id="f-country">
              <option value="">All countries</option>
              ${(data.all_countries || []).map(c => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Sort by</label>
            <select id="f-sort">
              <option value="spending_desc">Spending ↓</option>
              <option value="spending_asc">Spending ↑</option>
              <option value="rentals_desc">Rentals ↓</option>
              <option value="risk_desc">Risk Score ↓</option>
              <option value="name_asc">Name (A-Z)</option>
            </select>
          </div>
        </div>
      `;

      const tableRows = data.customers.map(c => `
        <tr>
          <td>#${c.customer_id}</td>
          <td><b>${c.full_name}</b></td>
          <td>${c.city}, ${c.country}</td>
          <td>${c.total_rentals}</td>
          <td>$${Number(c.total_spending).toFixed(0)}</td>
          <td>${(c.late_return_rate * 100).toFixed(0)}%</td>
          <td><span class="badge badge-${c.rfm_segment.replace(' ', '')}">${c.rfm_segment}</span></td>
          <td>
            ${c.is_high_risk
              ? '<span class="badge badge-high">⚠ High</span>'
              : '<span class="badge badge-low">✓ Low</span>'}
          </td>
          <td>
            <button class="btn-link" onclick="PageCustomers.showDetail(${c.customer_id})">
              Profile →
            </button>
          </td>
        </tr>
      `).join('');

      document.getElementById('customers-content').innerHTML = `
        <span class="section-label">SEGMENT OVERVIEW</span>
        <div class="kpi-grid" data-widget-id="cust_segment_overview">${segHtml}</div>

        <span class="section-label">FILTER CUSTOMERS</span>
        ${filterHtml}

        <span class="section-label">CUSTOMER TABLE — ${data.total.toLocaleString()} RESULTS</span>
        <div class="callout info" style="margin-bottom:8px">
          Click <b>Profile →</b> on any row untuk lihat 360° detail customer.
        </div>
        <div class="table-wrap" data-widget-id="cust_table">
          <table class="dtable">
            <thead>
              <tr>
                <th>ID</th><th>Name</th><th>Location</th><th>Rentals</th>
                <th>Spending</th><th>Late %</th><th>Segment</th><th>Risk</th><th></th>
              </tr>
            </thead>
            <tbody>${tableRows || '<tr><td colspan="9">No customers match filters</td></tr>'}</tbody>
          </table>
        </div>
        ${data.total > data.showing
          ? `<div style="text-align:center;color:var(--text-muted);font-size:0.8rem;margin-top:8px">Showing first ${data.showing} of ${data.total.toLocaleString()}.</div>`
          : ''}
      `;

      // Restore filter values & wire up changes
      document.getElementById('f-segment').value = this.filters.segment;
      document.getElementById('f-risk').value    = this.filters.risk;
      document.getElementById('f-country').value = this.filters.country;
      document.getElementById('f-sort').value    = this.filters.sort_by;

      ['f-segment', 'f-risk', 'f-country', 'f-sort'].forEach(id => {
        document.getElementById(id).addEventListener('change', (e) => {
          const key = id.replace('f-', '').replace('sort', 'sort_by');
          this.filters[key] = e.target.value;
          this.renderList();
        });
      });
    } catch (e) {
      document.getElementById('customers-content').innerHTML = `
        <div class="callout danger">❌ Error: ${e.message}</div>`;
    }
  },

  async showDetail(id) {
    this.selected_id = id;
    await this.renderDetail(id);
  },

  async renderDetail(id) {
    try {
      const data = await API.customer(id);
      const c = data.customer;
      const initials = (c.full_name || '').split(' ').slice(0, 2)
        .map(n => n[0]).join('').toUpperCase();
      const avColor = c.is_high_risk ? '#ef4444' : '#22c55e';

      document.getElementById('customers-content').innerHTML = `
        <button class="btn btn-secondary" onclick="PageCustomers.backToList()" style="margin-bottom:14px">
          ← Back to customer list
        </button>

        <div style="display:flex;gap:14px;align-items:center;margin-bottom:18px">
          <div style="background:${avColor};color:white;border-radius:50%;width:64px;height:64px;
                      display:flex;align-items:center;justify-content:center;
                      font-size:1.5rem;font-weight:700">${initials}</div>
          <div>
            <h2 style="margin:0;color:var(--text-main)">${c.full_name}</h2>
            <div style="margin-top:4px">
              <span class="badge" style="background:#f3f4f6;color:#374151">ID #${c.customer_id}</span>
              <span class="badge" style="background:#f3f4f6;color:#374151">${c.city}, ${c.country}</span>
              <span class="badge badge-${c.rfm_segment.replace(' ', '')}">${c.rfm_segment}</span>
              ${c.is_high_risk
                ? '<span class="badge badge-high">⚠ High Risk</span>'
                : '<span class="badge badge-low">✓ Low Risk</span>'}
            </div>
          </div>
        </div>

        <span class="section-label">CUSTOMER HEALTH METRICS</span>
        <div class="kpi-grid" data-widget-id="cust_detail_kpis">
          <div class="kpi-card" data-widget-id="cust_kpi_total_rentals">
            <div class="kpi-label">Total Rentals</div>
            <div class="kpi-value">${c.total_rentals}</div>
            <div class="kpi-delta">${Number(c.avg_rentals_per_month).toFixed(1)}/mo</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Spending</div>
            <div class="kpi-value">$${Number(c.total_spending).toFixed(2)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Avg per Rental</div>
            <div class="kpi-value">$${Number(c.avg_spend_per_rental).toFixed(2)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Customer Since</div>
            <div class="kpi-value" style="font-size:1.2rem">
              ${c.first_rental_date ? new Date(c.first_rental_date).toLocaleDateString('id-ID', { year: 'numeric', month: 'short' }) : '—'}
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Weekend Rentals</div>
            <div class="kpi-value">${Number(c.pct_weekend).toFixed(0)}%</div>
          </div>
        </div>

        <span class="section-label">RENTAL TIMELINE</span>
        <div class="chart-card" data-widget-id="cust_chart_timeline">
          <div id="chart-customer-timeline" class="plotly-container"></div>
        </div>

        <span class="section-label" style="margin-top:18px">GENRE PREFERENCES</span>
        <div class="chart-card" data-widget-id="cust_chart_genres">
          <div id="chart-customer-genres" class="plotly-container"></div>
        </div>
      `;

      // Render charts
      if (data.timeline?.length) {
        const t = data.timeline;
        const c = Charts.getColors();
        Plotly.newPlot('chart-customer-timeline', [
          {
            x: t.map(x => x.rental_month),
            y: t.map(x => x.rentals),
            name: 'Rentals',
            type: 'bar',
            marker: { color: c.accent },
          },
          {
            x: t.map(x => x.rental_month),
            y: t.map(x => x.spending),
            name: 'Spending ($)',
            yaxis: 'y2',
            type: 'scatter',
            mode: 'lines+markers',
            line: { color: c.success, width: 2 },
          },
        ], {
          ...Charts.baseLayout(),
          height: 280,
          yaxis: { ...Charts.baseLayout().yaxis, title: 'Rentals' },
          yaxis2: { title: 'Spending ($)', overlaying: 'y', side: 'right', gridcolor: 'transparent' },
        }, Charts.config());
      }

      if (data.genres?.length) {
        Charts.barChartH('chart-customer-genres',
          [...data.genres].sort((a, b) => a.rentals - b.rentals),
          'rentals', 'category');
      }
    } catch (e) {
      document.getElementById('customers-content').innerHTML = `
        <div class="callout danger">❌ Error: ${e.message}</div>`;
    }
  },

  backToList() {
    this.selected_id = null;
    this.renderList();
  },
};
