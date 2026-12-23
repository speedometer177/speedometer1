// scripts/security-check.mjs
// SECURITY-CHECK: 2026-12-20
//
// בדיקות אבטחה סטטיות על הריפו. רץ ב-GitHub Actions בכל שינוי, לפני הפרסום.
// בלי חבילות חיצוניות: רק Node עצמו ו-npm audit.
//
// חוסם פרסום (שגיאה):
//   1. מפתח סודי בקובץ כלשהו בריפו
//   2. ספרייה מ-CDN בלי גרסה מדויקת, או בתבנית HTML בלי SRI
//   3. חולשה ידועה ברמת high או critical, בתלויות או בספריות ה-CDN
//      (חוץ מחריגות מאושרות ב-security/audit-allowlist.json, עם תאריך תפוגה)
//   4. רגרסיה של חולשה שכבר תוקנה, או קישור שנבנה מכתובת חיצונית בלי בדיקת http/https
// מזהיר בלבד: ספרייה שנטענת מקוד JS בלי SRI.

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];
const warnings = [];
const err = (id, msg) => errors.push(`[${id}] ${msg}`);
const warn = (id, msg) => warnings.push(`[${id}] ${msg}`);

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const TEXT_EXT = /\.(html?|js|mjs|cjs|ts|json|ya?ml|txt|md|xml|css|sql|env|sh|ps1|cfg|ini|toml)$/i;
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

// ─── 1. מפתחות סודיים ───
const SECRET_PATTERNS = [
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['supabase-secret-key', /\bsb_secret_[A-Za-z0-9_-]{10,}/],
  ['github-token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ['google-api-key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['openai-key', /\bsk-(proj-)?[A-Za-z0-9_-]{32,}/],
  ['slack-token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['service-account-json', /"type"\s*:\s*"service_account"/],
];
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{10,}/g;
for (const f of tracked) {
  if (!TEXT_EXT.test(f) || f.startsWith('security/')) continue;
  let st; try { st = statSync(path.join(ROOT, f)); } catch { continue; }
  if (st.size > 5 * 1024 * 1024) continue;
  const s = read(f);
  for (const [id, re] of SECRET_PATTERNS) if (re.test(s)) err('secret', `${f}: נמצא ${id}`);
  for (const m of s.matchAll(JWT_RE)) {
    let payload = {};
    try { payload = JSON.parse(Buffer.from(m[0].split('.')[1], 'base64url').toString('utf8')); } catch { continue; }
    if (payload.role === 'service_role') err('secret', `${f}: מפתח service_role של Supabase`);
    else if (payload.role === 'anon') warn('legacy-key', `${f}: מפתח anon ישן (JWT). עדיף sb_publishable`);
  }
  if (!f.startsWith('scripts/') && !f.startsWith('.github/') && /SERVICE_ROLE|service_role_key/i.test(s) && /\.(html?|js)$/.test(f)) {
    err('secret', `${f}: אזכור של service role בקוד שרץ בדפדפן`);
  }
}

// ─── 2. ספריות מ-CDN: גרסה מדויקת ו-SRI ───
const CDN_RE = /https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|esm\.sh)\/(@[^/@"'\s]+\/[^/@"'\s]+|[^/@"'\s]+)@([^/"'\s?#]+)/g;
const EXACT = /^\d+\.\d+\.\d+$/;
const cdnLibs = new Map(); // name -> Set(version)
// תבניות HTML שנכתבות ביד (הדפים שנוצרים אוטומטית נבנים מהן)
const templates = tracked.filter((f) => /^[^/]+\.html$/.test(f) || /^(about|contact|terms)\/index\.html$/.test(f));
for (const f of templates) {
  const s = read(f);
  for (const tag of s.match(/<(script|link)\b[^>]*>/gi) || []) {
    const src = (tag.match(/\b(?:src|href)="([^"]+)"/i) || [])[1] || '';
    CDN_RE.lastIndex = 0;
    const m = CDN_RE.exec(src);
    if (!m) {
      if (/^<script/i.test(tag) && /\b(?:cdn\.jsdelivr\.net|unpkg\.com|esm\.sh)\//.test(src)) err('cdn-pin', `${f}: ספרייה בלי גרסה: ${src}`);
      continue;
    }
    const [, name, ver] = m;
    (cdnLibs.get(name) || cdnLibs.set(name, new Set()).get(name)).add(ver);
    if (!EXACT.test(ver)) err('cdn-pin', `${f}: ${name}@${ver} אינה גרסה מדויקת`);
    const isScript = /^<script/i.test(tag) || /\bas="script"/i.test(tag);
    if (isScript && !/\bintegrity="sha(256|384|512)-/i.test(tag)) err('cdn-sri', `${f}: ${name}@${ver} בלי integrity (SRI)`);
    if (isScript && /\bintegrity=/i.test(tag) && !/\bcrossorigin=/i.test(tag)) err('cdn-sri', `${f}: ${name}@${ver} עם integrity בלי crossorigin`);
  }
}
const siteJs = tracked.filter((f) => /^[^/]+\.js$/.test(f));
for (const f of siteJs) {
  const s = read(f);
  for (const m of s.matchAll(CDN_RE)) {
    const [, name, ver] = m;
    (cdnLibs.get(name) || cdnLibs.set(name, new Set()).get(name)).add(ver);
    if (!EXACT.test(ver)) err('cdn-pin', `${f}: ${name}@${ver} אינה גרסה מדויקת`);
    else warn('cdn-sri', `${f}: ${name}@${ver} נטען מקוד JS בלי SRI`);
  }
}

// ─── 3. חולשות ידועות (npm audit) ───
const allow = existsSync(path.join(ROOT, 'security/audit-allowlist.json'))
  ? JSON.parse(read('security/audit-allowlist.json')).exceptions || [] : [];
const today = new Date().toISOString().slice(0, 10);
function audit(dir, label, directOnly = false) {
  let out;
  try {
    out = execFileSync('npm', ['audit', '--package-lock-only', '--json'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    out = e.stdout; // npm audit מחזיר קוד שגיאה כשיש חולשות
  }
  let j;
  try { j = JSON.parse(out); } catch { err('audit', `${label}: npm audit לא החזיר תשובה תקינה (בעיית רשת?). נסה להריץ שוב.`); return; }
  if (j.error) { err('audit', `${label}: npm audit נכשל: ${j.error.summary || j.error.code}`); return; }
  const lock = JSON.parse(readFileSync(path.join(dir, 'package-lock.json'), 'utf8'));
  for (const [name, v] of Object.entries(j.vulnerabilities || {})) {
    for (const adv of (v.via || []).filter((x) => typeof x === 'object')) {
      if (!['high', 'critical'].includes(adv.severity)) continue;
      const ghsa = String(adv.url || '').split('/').pop();
      for (const node of (v.nodes || [`node_modules/${name}`])) {
      const installed = lock.packages?.[node]?.version;
      // ספריית CDN היא קובץ אחד מוכן. תלות פנימית שלה לא נטענת לאתר בנפרד.
      if (directOnly && node !== `node_modules/${name}`) { warn('audit-nested', `${label}: ${node.replace(/node_modules\//g, '')}@${installed} ${ghsa} (תלות פנימית של ספרייה, לא נטענת לאתר)`); continue; }
      const ex = allow.find((a) => a.package === name && a.version === installed && (a.advisories || []).includes(ghsa));
      if (ex && ex.expires >= today) { warn('audit-allowed', `${label}: ${name}@${installed} ${ghsa} (${adv.severity}) חריגה מאושרת עד ${ex.expires}`); continue; }
      if (ex) { err('audit', `${label}: החריגה ל-${name}@${installed} פגה ב-${ex.expires}. לשדרג או להאריך במודע.`); continue; }
      err('audit', `${label}: ${name}@${installed || '?'} [${adv.severity}] ${adv.title} ${adv.url}`);
      }
    }
  }
}
// א. התלויות של סקריפט הבנייה
if (!existsSync(path.join(ROOT, 'package-lock.json'))) err('lockfile', 'חסר package-lock.json');
else audit(ROOT, 'package.json');
// ב. ספריות ה-CDN, כאילו היו תלויות (רק פענוח גרסאות, בלי התקנה)
const exactCdn = {};
for (const [name, vers] of cdnLibs) for (const v of vers) if (EXACT.test(v)) {
  if (exactCdn[name] && exactCdn[name] !== v) warn('cdn-versions', `${name} נטען בשתי גרסאות: ${exactCdn[name]}, ${v}`);
  exactCdn[name] = v;
}
if (Object.keys(exactCdn).length) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'cdn-audit-'));
  try {
    writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'cdn-audit', private: true, dependencies: exactCdn }));
    execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: tmp, stdio: 'ignore' });
    audit(tmp, 'CDN', true);
  } catch (e) {
    err('audit', 'CDN: לא הצלחתי לפענח את גרסאות הספריות (בעיית רשת?). נסה להריץ שוב.');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// ─── 4. רגרסיות של חולשות שתוקנו + אימות קלט ───
const has = (f) => tracked.includes(f);
// 4א. קישורים שנבנים מכתובת חיצונית חייבים לעבור בדיקת http/https
const URL_HREF = /href="'\s*\+\s*escapeAttr\(\s*[\w.]*(url|link|href|src)\w*\s*\)/gi;
for (const f of siteJs) {
  const s = read(f);
  for (const m of s.matchAll(URL_HREF)) err('input-url', `${f}: קישור נבנה מ-${m[0].replace(/.*escapeAttr\(/, '').replace(')', '')} בלי בדיקת http/https (השתמש ב-safeHref)`);
}
if (has('news.js')) {
  const s = read('news.js');
  if (!/function safeHref\(/.test(s) || !/safeHref\(h\.source_url\)/.test(s)) err('regression', 'news.js: קישור "מקור" בפאנל חזר לפעול בלי safeHref (תוקן 20.12.2026)');
}
// 4ב. ניקוי HTML של גוף הכתבה, CSP והגנה מהטמעה
if (has('app.js') && !/DOMPurify\.sanitize\(/.test(read('app.js'))) err('regression', 'app.js: גוף הכתבה כבר לא עובר DOMPurify');
for (const f of ['index.html', '404.html'].filter(has)) {
  const s = read(f);
  if (!/http-equiv="Content-Security-Policy"/i.test(s)) err('regression', `${f}: חסר CSP`);
  if (!/top!==self/.test(s.replace(/\s/g, ''))) err('regression', `${f}: חסרה ההגנה מפני הטמעה בדף אחר`);
  const dp = s.match(/dompurify@(\d+)\.(\d+)\.(\d+)/);
  if (!dp) err('regression', `${f}: DOMPurify לא נטען`);
  else if (+dp[1] < 3 || (+dp[1] === 3 && +dp[2] < 5) || (+dp[1] === 3 && +dp[2] === 5 && +dp[3] < 2)) err('regression', `${f}: DOMPurify ${dp.slice(1).join('.')} ישן מ-3.5.2 (תוקן 20.12.2026)`);
}
// 4ג. שרשרת האספקה של הבנייה
for (const f of tracked.filter((x) => /^\.github\/workflows\/.+\.ya?ml$/.test(x))) {
  const s = read(f);
  for (const m of s.matchAll(/uses:\s*([^\s#]+)/g)) {
    if (m[1].startsWith('./')) continue;
    if (!/@[0-9a-f]{40}$/.test(m[1])) err('actions-pin', `${f}: ${m[1]} לא נעול לפי SHA`);
  }
  if (/\bnpm install\b/.test(s.replace(/npm install --package-lock-only/g, ''))) err('regression', `${f}: npm install במקום npm ci --ignore-scripts`);
  if (/\bnpm ci\b(?![^\n]*--ignore-scripts)/.test(s)) err('regression', `${f}: npm ci בלי --ignore-scripts`);
}
if (has('package.json')) {
  const pj = JSON.parse(read('package.json'));
  for (const [n, v] of Object.entries({ ...(pj.dependencies || {}), ...(pj.devDependencies || {}) })) {
    if (!EXACT.test(v)) err('dep-pin', `package.json: ${n}@${v} אינה גרסה מדויקת`);
  }
}

// ─── סיכום ───
for (const w of warnings) console.log('⚠️  ' + w);
for (const e of errors) console.log('❌ ' + e);
console.log(`\nתבניות HTML: ${templates.length}, קבצי JS: ${siteJs.length}, ספריות CDN: ${[...cdnLibs.keys()].join(', ') || '-'}`);
if (errors.length) {
  console.log(`\n❌ ${errors.length} בעיות אבטחה. הפרסום נחסם.`);
  process.exit(1);
}
console.log(`\n✅ כל בדיקות האבטחה הסטטיות עברו (${warnings.length} אזהרות).`);
