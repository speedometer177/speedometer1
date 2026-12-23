// scripts/security-live-check.mjs
// SECURITY-CHECK: 2026-12-20
//
// בדיקות אבטחה חיות מול Supabase, בתור גולש אנונימי (עם המפתח הציבורי שכבר נמצא באתר).
// לא כותב כלום ולא מפעיל שום עבודה: רק קריאות ובקשות שאמורות להיחסם.
//
// חוסם פרסום (שגיאה): כשמשהו נפתח בוודאות. למשל טבלה פרטית שמחזירה שורות,
//   פונקציה שעונה בלי התחברות, או בדיקת המסד (security_selftest) שנכשלה.
// אזהרה בלבד: תקלת רשת או תשובה לא צפויה, כדי ש-Supabase שנפל לרגע לא יעצור את האתר.

import { readFileSync } from 'node:fs';

const BASE = 'https://kaykrrnmykqrfhawgtqt.supabase.co';
const KEY = (readFileSync('app.js', 'utf8').match(/sb_publishable_[A-Za-z0-9_-]+/) || [])[0];
const errors = [];
const warnings = [];
const err = (id, msg) => errors.push(`[${id}] ${msg}`);
const warn = (id, msg) => warnings.push(`[${id}] ${msg}`);

if (!KEY) { console.log('❌ לא נמצא המפתח הציבורי ב-app.js'); process.exit(1); }

async function call(path, { method = 'GET', body, headers = {} } = {}) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(BASE + path, {
        method,
        headers: { apikey: KEY, 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* לא JSON */ }
      return { status: res.status, json, text };
    } catch (e) {
      if (attempt === 2) return { status: 0, error: String(e) };
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

// 1. בדיקת המסד המלאה (RLS, הרשאות, אחסון, הגבלת פרסומות)
{
  const r = await call('/rest/v1/rpc/security_selftest', { method: 'POST', body: {} });
  if (r.status === 0) warn('selftest', `אין חיבור ל-Supabase: ${r.error}`);
  else if (r.status === 404) err('selftest', 'הפונקציה security_selftest חסרה במסד. צריך להריץ את security-fix-2026-12-20.sql');
  else if (r.status !== 200 || !r.json) warn('selftest', `תשובה לא צפויה ${r.status}: ${String(r.text).slice(0, 200)}`);
  else {
    for (const c of r.json.checks || []) {
      if (c.ok) console.log(`✅ מסד: ${c.id}`);
      else err('db', `${c.id} נכשל: ${JSON.stringify(c.bad)}`);
    }
  }
}

// 2. טבלאות פרטיות: גולש לא אמור לקבל אף שורה
const PRIVATE_TABLES = ['newsletter_subscribers', 'news_drafts', 'car_drafts', 'news_headlines', 'news_pipeline_config',
  'news_source_cache', 'news_source_state', 'admin_monthly_reports', 'push_subscriptions', 'push_state', 'ad_event_log'];
for (const t of PRIVATE_TABLES) {
  const r = await call(`/rest/v1/${t}?select=*&limit=1`);
  if (r.status === 0) warn('table', `${t}: אין חיבור`);
  else if (r.status === 200 && Array.isArray(r.json) && r.json.length > 0) err('table', `${t}: גולש אנונימי קיבל נתונים!`);
  else if (r.status === 200 || [401, 403, 404].includes(r.status)) console.log(`✅ טבלה פרטית: ${t}`);
  else warn('table', `${t}: תשובה לא צפויה ${r.status}`);
}

// 3. אחסון: אסור למשוך רשימת קבצים
for (const b of ['article-images', 'car-photos', 'ad-images', 'car-spec-sheets']) {
  const r = await call(`/storage/v1/object/list/${b}`, { method: 'POST', body: { prefix: '', limit: 1 } });
  if (r.status === 0) warn('storage', `${b}: אין חיבור`);
  else if (r.status === 200 && Array.isArray(r.json) && r.json.length > 0) err('storage', `${b}: גולש יכול למשוך רשימת קבצים!`);
  else if (r.status === 200 || (r.status >= 400 && r.status < 500)) console.log(`✅ רשימת קבצים חסומה: ${b}`);
  else warn('storage', `${b}: תשובה לא צפויה ${r.status}`);
}

// 4. פונקציות Edge: בלי התחברות, עם טוקן מזויף, ועם סיסמת תזמון שגויה, הכול חייב להיחסם (401).
//    כל הפונקציות האלה בודקות הרשאה לפני כל עבודה, כך שהבקשה לא מפעילה כלום.
//    reindex-batch לא נבדקת בכוונה: לפני שמוחקים אותה, קריאה אליה הייתה מריצה אותה.
const FUNCTIONS = ['draft-news-article', 'fetch-car-news', 'verify-draft-article', 'extract-car-spec',
  'verify-car-spec', 'notify-publish', 'admin-push', 'headline-images'];
const FAKE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJzZWN1cml0eS1jaGVjayIsImVtYWlsIjoic3BlZWRvbWV0ZXIxNzdAZ21haWwuY29tIiwicm9sZSI6ImF1dGhlbnRpY2F0ZWQifQ.invalidsignature';
for (const fn of FUNCTIONS) {
  const variants = [
    ['בלי התחברות', {}],
    ['טוקן מזויף של המנהל', { Authorization: `Bearer ${FAKE_JWT}` }],
    ['סיסמת תזמון שגויה', { 'x-cron-secret': 'security-check-wrong-secret' }],
  ];
  for (const [label, headers] of variants) {
    const r = await call(`/functions/v1/${fn}`, { method: 'POST', body: { draftId: -1, headline_id: -1, articleId: -1 }, headers });
    if (r.status === 0) warn('function', `${fn} (${label}): אין חיבור`);
    else if (r.status >= 200 && r.status < 300) err('function', `${fn} (${label}): ענתה ${r.status} בלי הרשאה!`);
    else if (r.status === 401 || r.status === 403) console.log(`✅ ${fn}: חסומה (${label})`);
    else warn('function', `${fn} (${label}): תשובה לא צפויה ${r.status}: ${String(r.text).slice(0, 120)}`);
  }
}

for (const w of warnings) console.log('⚠️  ' + w);
for (const e of errors) console.log('❌ ' + e);
if (errors.length) {
  console.log(`\n❌ ${errors.length} בעיות אבטחה בשרת. הפרסום נחסם.`);
  process.exit(1);
}
console.log(`\n✅ כל הבדיקות החיות עברו (${warnings.length} אזהרות).`);
