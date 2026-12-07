/* Google Analytics GA4 לכל האתר (08.12.2026)
   - נטען אחרי window.load (+1.2 שניות) כדי לא להתחרות ב-LCP
   - page_view נשלח רק אחרי שהכותרת של העמוד כבר קיימת (קודם נרשם "(not set)")
   - מעבר בין עמודים בלי טעינה מחדש (pushState) נספר כצפייה נפרדת
   - מנהל האתר לא נספר: אחרי כניסה לאדמין, או בביקור אחד עם ?notrack=1 */
(function () {
  'use strict';
  var ID = 'G-9H371FM362';
  try {
    if (/[?&]notrack=1\b/.test(location.search)) localStorage.setItem('sp_no_track', '1');
    if (/[?&]notrack=0\b/.test(location.search)) localStorage.removeItem('sp_no_track');
    if (localStorage.getItem('sp_no_track') === '1') return;
  } catch (e) {}
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', ID, { send_page_view: false });
  var last = '', started = false;
  function pv() {
    if (!started) return;
    try { if (localStorage.getItem('sp_no_track') === '1') return; } catch (e) {}
    var u = location.href.split('#')[0];
    if (u === last) return;
    last = u;
    gtag('event', 'page_view', { page_title: document.title, page_location: u, page_path: location.pathname + location.search });
  }
  function start() {
    started = true; pv();
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') setTimeout(start, 1200);
  else window.addEventListener('load', function () { setTimeout(start, 1200); });
  var push = history.pushState;
  history.pushState = function () { var r = push.apply(this, arguments); setTimeout(pv, 500); return r; };
  window.addEventListener('popstate', function () { setTimeout(pv, 500); });
})();
