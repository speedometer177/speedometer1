/* הסיכום החודשי באדמין (08.12.2026)
   המשימה המתוזמנת (ב-1 לכל חודש) שומרת שורה ב-public.admin_monthly_reports: חודש, כותרת, תקציר, מספרים וקישור למצגת.
   כאן: כרטיס בראש האדמין עם הסיכום האחרון, תגית "חדש" עד שפותחים אותו, וגישה לחודשים הקודמים. */
(function () {
  'use strict';
  var SB_URL = 'https://kaykrrnmykqrfhawgtqt.supabase.co', SB_KEY = 'sb_publishable_Ms6YFTnADm-qAd9617Ey9A_D3x-Zumi';
  var SEEN = 'sp_report_seen', client = null, loaded = false;
  function sb() {
    if (client) return client;
    if (window.sbClient) return (client = window.sbClient);
    if (window.supabase) try { client = window.supabase.createClient(SB_URL, SB_KEY); } catch (e) {}
    return client;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  function monthLabel(d) { var m = String(d || '').match(/^(\d{4})-(\d{2})/); return m ? HE_MONTHS[+m[2] - 1] + ' ' + m[1] : esc(d); }
  function fmt(n) { return typeof n === 'number' ? n.toLocaleString('he-IL') : esc(n); }
  function css() {
    if (document.getElementById('sp-rep-css')) return;
    var st = document.createElement('style'); st.id = 'sp-rep-css';
    st.textContent = '.sp-rep{margin:0 0 18px;padding:18px 20px;border-radius:18px;background:linear-gradient(135deg,#10263d,#1c3d5e);color:#fff;position:relative}' +
      '.sp-rep h3{margin:0 0 4px;font-size:1.05rem;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.sp-rep small{opacity:.75}' +
      '.sp-rep-new{background:#e30613;color:#fff;border-radius:999px;padding:2px 10px;font-size:.72rem;font-weight:700;animation:spRepPulse 1.6s ease-in-out infinite}' +
      '@keyframes spRepPulse{50%{transform:scale(1.08)}}@media(prefers-reduced-motion:reduce){.sp-rep-new{animation:none}}' +
      '.sp-rep p{margin:10px 0;line-height:1.65;font-size:.9rem;white-space:pre-line}.sp-rep-kpis{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}' +
      '.sp-rep-kpi{background:rgba(255,255,255,.1);border-radius:12px;padding:8px 12px;min-width:110px}.sp-rep-kpi b{display:block;font-size:1.1rem}.sp-rep-kpi span{font-size:.75rem;opacity:.8}' +
      '.sp-rep-kpi i{font-style:normal;font-size:.72rem;margin-inline-start:4px}.sp-rep-up{color:#7ee2a8}.sp-rep-dn{color:#ff9a9a}' +
      '.sp-rep a.sp-rep-btn{display:inline-block;background:#fff;color:#10263d;border-radius:10px;padding:8px 14px;font-weight:700;text-decoration:none;font-size:.85rem}' +
      '.sp-rep details{margin-top:12px;font-size:.82rem}.sp-rep details a{color:#fff}.sp-rep ul{margin:6px 0 0;padding-inline-start:18px}';
    document.head.appendChild(st);
  }
  function kpis(m) {
    if (!m || typeof m !== 'object') return '';
    var rows = Array.isArray(m) ? m : Object.keys(m).map(function (k) { var v = m[k]; return (v && typeof v === 'object') ? Object.assign({ label: k }, v) : { label: k, value: v }; });
    return rows.length ? '<div class="sp-rep-kpis">' + rows.slice(0, 6).map(function (r) {
      var ch = typeof r.change === 'number' ? '<i class="' + (r.change >= 0 ? 'sp-rep-up' : 'sp-rep-dn') + '">' + (r.change >= 0 ? '▲' : '▼') + Math.abs(r.change) + '%</i>' : '';
      return '<div class="sp-rep-kpi"><b>' + fmt(r.value) + ch + '</b><span>' + esc(r.label) + '</span></div>';
    }).join('') + '</div>' : '';
  }
  function render(rows) {
    var host = document.getElementById('sp-rep');
    if (!host) { host = document.createElement('section'); host.id = 'sp-rep'; host.className = 'sp-rep'; var a = document.getElementById('adm-analytics'); if (!a) return; a.parentNode.insertBefore(host, a); }
    if (!rows || !rows.length) { host.innerHTML = '<h3>📊 סיכום חודשי</h3><small>הסיכום הראשון יופיע כאן ב-1 בחודש הבא.</small>'; return; }
    var r = rows[0], seen = ''; try { seen = localStorage.getItem(SEEN) || ''; } catch (e) {}
    var isNew = seen !== String(r.id);
    host.innerHTML = '<h3>📊 סיכום ' + monthLabel(r.month) + (isNew ? ' <span class="sp-rep-new">חדש</span>' : '') + '</h3>' +
      (r.title ? '<small>' + esc(r.title) + '</small>' : '') + kpis(r.metrics) +
      (r.summary ? '<p>' + esc(r.summary) + '</p>' : '') +
      (r.deck_url ? '<a class="sp-rep-btn" href="' + esc(r.deck_url) + '" target="_blank" rel="noopener" data-rep-open>▶ למצגת המלאה</a>' : '') +
      (rows.length > 1 ? '<details><summary>חודשים קודמים</summary><ul>' + rows.slice(1).map(function (x) {
        return '<li>' + monthLabel(x.month) + (x.deck_url ? ' · <a href="' + esc(x.deck_url) + '" target="_blank" rel="noopener">מצגת</a>' : '') + '</li>'; }).join('') + '</ul></details>' : '');
    var mark = function () { try { localStorage.setItem(SEEN, String(r.id)); } catch (e) {} var b = host.querySelector('.sp-rep-new'); if (b) b.remove(); };
    host.addEventListener('click', function (e) { if (e.target.closest('[data-rep-open]')) mark(); });
    if (isNew) setTimeout(mark, 20000); // נצפה 20 שניות = נקרא
  }
  function load() {
    var c = sb(); if (!c) return;
    loaded = true; css();
    c.from('admin_monthly_reports').select('id,month,title,summary,metrics,deck_url,created_at').order('month', { ascending: false }).limit(12)
      .then(function (res) { if (res.error) return; render(res.data || []); }); // אין טבלה עדיין — לא מציגים כלום
  }
  function visible() { var p = document.getElementById('admin-page'); return p && p.offsetParent !== null; }
  setInterval(function () { if (!loaded && visible()) load(); }, 1500);
})();
