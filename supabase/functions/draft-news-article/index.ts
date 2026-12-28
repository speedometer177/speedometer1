// SECURITY-FIX: 2026-12-20-admin (רק המנהל speedometer177@gmail.com, לא כל משתמש מחובר)
// supabase/functions/draft-news-article/index.ts
// SPEEDOMETER-BUILD: 2026-12-28-paste
// (חותמת גרסה — משמשת לאימות עם findstr שהודבק הקובץ הנכון ולא גרסה ישנה)
//
// לוקח כותרת בודדת מ-news_headlines (לפי headline_id), מאתר את כתבת המקור,
// קורא אותה, ומבקש מ-Gemini לכתוב טיוטה מלאה + מבזק "בקליק".
//
// ═══════════════════════════════════════════════════════════════════════════════
// גרסה 2 — 10.11.2026. דורשת את news-v2-1-schema.sql (להריץ לפני הפריסה).
// ═══════════════════════════════════════════════════════════════════════════════
// שלושה מצבי הפעלה:
//   • כתיבה ברקע  — { headline_id, background: true }. הפונקציה עונה מיד,
//                    מסמנת את הכותרת כ"נכתבת" וממשיכה לעבוד. בסיום הכותרת
//                    מסומנת "נכתבה טיוטה" או "נכשלה" עם הסיבה. הפאנל עוקב.
//   • כתיבה רגילה — { headline_id }. מחכה לתשובה, כמו בגרסה הקודמת.
//   • הכנה מראש   — { mode: "prepare" }, מהתזמון כל 10 דקות. מאתר ושולף מראש
//                    את כתבות המקור של הכותרות החשובות ושומר אותן במטמון
//                    (news_source_cache). כשלוחצים "כתוב כתבה" על כותרת כזו,
//                    כל שלב האיתור מדולג — הכתיבה מתחילה מיד ואינה תלויה
//                    בגוגל באותו רגע.
//
// ─── איך מאתרים את כתבת המקור (מ-10.11.2026) ───
// הרקע: ב-10.11 כל הכתיבות נכשלו עם "batchexecute החזיר HTTP 429" — גוגל
// חסמה זמנית את פענוח קישורי Google News, וזו הייתה הדרך היחידה להגיע
// לכתבה. עכשיו יש שש דרכים, אחת אחרי השנייה:
//   0. מטמון — אם ההכנה מראש כבר שלפה את הכתבה, משתמשים בה.
//   1. פענוח מקומי של קישורים בפורמט הישן (בלי רשת בכלל).
//   2. פענוח דרך גוגל (batchexecute) — עם ניסיון חוזר אחרי 429.
//   3. סריקת דף הבית של אתר המקור וחיפוש קישור שהטקסט שלו הוא הכותרת.
//   4. חיפוש הכותרת ב-DuckDuckGo (site:האתר) — לא תלוי בגוגל.
//   5. חיפוש דרך Gemini עם google_search, וחילוץ הכתובת מהמקורות שהוא מצא.
// בדרכים 3-5 כל כתובת מועמדת נשלפת ונבדקת: הדף חייב להכיל את מילות הכותרת
// (70% לפחות) ולהיות באתר הנכון. חוק "אפס המצאה" נשמר במלואו.
// רשת ביטחון אחרונה: אם שום דרך לא החזירה כתובת, הקריאה הראשית ל-Gemini
// מחפשת לפי הכותרת, והעיגון נבדק מול הדומיין של אתר המקור.
//
// ─── 15.11.2026 ───
// התקדמות אמיתית: בכל שלב של הכתיבה הפונקציה כותבת לכותרת את האחוז ואת
// שם השלב (draft_progress, draft_stage), והפאנל מציג אותם. דורשת את
// 03-admin-features.sql (חלק 0). בלי העמודות — הכתיבה עובדת בדיוק כמו קודם,
// רק בלי האחוזים (ראו setStage).
//
// ─── 28.12.2026 ───
// הדבקה ידנית: אתרים כמו כלכליסט חוסמים את השרת, את Gemini וגם את שירות
// הקורא. במקרה כזה המנהל פותח את הכתבה בדפדפן, מעתיק ומדביק בפאנל, והטקסט
// מגיע לכאן כ-source_text. הוא נשמר ב-news_source_cache, ולכן גם הכתיבה וגם
// בדיקת התקינות עובדות מולו. שירות הקורא (r.jina.ai) הוסר: הוא דחה כל
// בקשה (401/403), ולכן לא תרם כלום.
//
// ─── 12.11.2026 ───
// כל טיוטה חדשה נשלחת אוטומטית לבדיקת תקינות (verify-draft-article) מיד
// אחרי שהיא נשמרת. ראו triggerVerify.
//
// ─── היסטוריה (בקצרה) ───
// 11.10.2026 — זיהוי "נגמר הקרדיט" (HTTP 402); חילוץ JSON לפי תוכן.
// 15.9.2026  — חיתוך הכתובת המפוענחת; סוגר מסולסל עודף; נתיב עיגון שלישי.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';

declare const EdgeRuntime: any;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

const VALID_CATEGORIES = ['local', 'world', 'review', 'electric', 'tech', 'buying', 'sport', 'luxury', 'quick'];

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=';

// ═══ הדומיין של כל מקור (10.11.2026) ═══
// כותרת שמגיעה דרך Google News נושאת רק שם מקור וקישור מוצפן. כדי לאתר את
// הכתבה בלי גוגל צריך לדעת באיזה אתר לחפש. השמות זהים לשמות ב-fetch-car-news.
// מקור עם כמה דומיינים (N12 מפנה ל-mako) — כולם מותרים; הראשון משמש לחיפוש.
const SOURCE_HOSTS: Record<string, string[]> = {
  'כלכליסט רכב': ['calcalist.co.il'],
  'iCar': ['icar.co.il'],
  'Ynet רכב': ['icar.co.il', 'ynet.co.il'],
  'אוטו': ['auto.co.il'],
  'Carzone': ['carzone.co.il'],
  'קארטיוב': ['cartube.co.il'],
  'ביזפורטל רכב': ['bizportal.co.il'],
  'N12': ['n12.co.il', 'mako.co.il'],
  'חדשות 13': ['13news.co.il', '13tv.co.il'],
  'i24NEWS': ['i24news.tv'],
  'גיר': ['gear.co.il'],
  'הארץ': ['haaretz.co.il'],
  'מעריב': ['maariv.co.il'],
  'ערוץ 14': ['now14.co.il', 'c14.co.il'],
  'כאן חדשות': ['kan.org.il'],
  'TheMarker': ['themarker.com'],
  'ספורט 5': ['sport5.co.il'],
  'ONE': ['one.co.il'],
  'בחדרי חרדים': ['bhol.co.il'],
  'כיכר השבת': ['kikar.co.il'],
  'כיפה': ['kipa.co.il'],
  'סרוגים': ['srugim.co.il'],
  'ערוץ 7': ['inn.co.il'],
  'Jerusalem Post': ['jpost.com'],
  'Times of Israel': ['timesofisrael.com'],
  'Geektime': ['geektime.co.il'],
  'Ice': ['ice.co.il'],
  'TechTime': ['techtime.co.il'],
  'רוטר': ['rotter.net'],
  'Actualic': ['actualic.co.il'],
  'ישראל היום': ['israelhayom.co.il'],
  // עולמיים — רלוונטי רק כשהפיד הישיר שלהם נפל לגיבוי Google News
  'Road & Track': ['roadandtrack.com'],
  'Autoweek': ['autoweek.com'],
  'CarBuzz': ['carbuzz.com'],
  'Electrive': ['electrive.com'],
  'Autoblog': ['autoblog.com'],
  'Jalopnik': ['jalopnik.com'],
  'The Drive': ['thedrive.com'],
  'MotorTrend': ['motortrend.com'],
  'TopGear': ['topgear.com'],
  'Green Car Reports': ['greencarreports.com'],
  'Motor Authority': ['motorauthority.com'],
  'Automotive News': ['autonews.com'],
  'Auto Express': ['autoexpress.co.uk'],
};

// ═══ זיהוי "נגמר הקרדיט" מול "חריגה מקצב" ═══
// 402 = אין כסף בחשבון, אין טעם לנסות שוב. 429 = שלחנו מהר מדי, כדאי לנסות שוב.
function isCreditDepleted(status: number, errBody: string): boolean {
  if (status === 402) return true;
  const b = (errBody || '').toLowerCase();
  return b.includes('prepayment credits') || b.includes('credits are depleted');
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ═══ התקדמות אמיתית לפאנל (15.11.2026) ═══
// כותב לכותרת באיזה שלב הכתיבה נמצאת. עדכון נפרד ושקט: אם העמודות עוד לא
// קיימות (03-admin-features.sql לא הורץ), הוא נכשל פעם אחת עם הודעה ביומן
// ומשם מדלג — הכתיבה עצמה לא נפגעת לעולם.
let stageColumnsMissing = false;
async function setStage(supabase: any, headlineId: number, pct: number, stage: string): Promise<void> {
  if (stageColumnsMissing || !headlineId) return;
  try {
    const { error } = await supabase.from('news_headlines')
      .update({ draft_progress: Math.max(0, Math.min(100, Math.round(pct))), draft_stage: stage })
      .eq('id', headlineId);
    if (error) {
      stageColumnsMissing = true;
      console.log('[draft-news-article] דיווח התקדמות כבוי (' + error.message + ') — הכתיבה ממשיכה כרגיל');
    }
  } catch { /* לא חשוב */ }
}

function hostOf(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

function hostAllowed(url: string, hosts: string[]): boolean {
  if (!hosts.length) return true;
  const h = hostOf(url);
  if (!h) return false;
  return hosts.some((x) => h === x || h.endsWith('.' + x));
}

// ═══════════════════════════════════════════════════════════════════════════════
// התאמת כותרת — הבסיס לאימות שדף שמצאנו הוא באמת הכתבה הנכונה
// ═══════════════════════════════════════════════════════════════════════════════

// Google News מוסיפה " - שם האתר" בסוף כל כותרת. מסירים את הזנב הזה.
function cleanTitle(title: string): string {
  const t = (title || '').trim();
  const idx = t.lastIndexOf(' - ');
  if (idx > 12) return t.slice(0, idx).trim();
  return t;
}

function tokenize(s: string): string[] {
  return (s || '')
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')          // ניקוד
    .replace(/&[a-z]+;|&#x?[0-9a-f]+;/gi, ' ') // ישויות HTML
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((t) => t.length >= 2);
}

function uniqueTokens(s: string): string[] {
  return Array.from(new Set(tokenize(s)));
}

// איזה חלק ממילות הכותרת מופיע בטקסט (0 עד 1).
function titleScore(titleTokens: string[], haystack: Set<string>): number {
  if (!titleTokens.length) return 0;
  let hits = 0;
  for (const t of titleTokens) if (haystack.has(t)) hits++;
  return hits / titleTokens.length;
}

// ═══════════════════════════════════════════════════════════════════════════════
// שליפת דף והמרתו לטקסט
// ═══════════════════════════════════════════════════════════════════════════════

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;|&apos;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function removeNoise(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

type PageResult = {
  finalUrl: string;   // הכתובת אחרי הפניות
  verifyText: string; // כל הטקסט בדף (כולל <title> ו-<h1>) — לאימות כותרת
  promptText: string; // גוף הכתבה, נקי ככל האפשר — נשלח ל-Gemini
  rawHtml: string;
};

async function fetchPage(url: string, timeoutMs = 9000): Promise<PageResult | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.log('[draft-news-article] שליפה: HTTP ' + res.status + ' עבור ' + url.slice(0, 120));
      try { await res.body?.cancel(); } catch { /* לא חשוב */ }
      return null;
    }
    const rawHtml = (await res.text()).slice(0, 1_500_000);
    const noScripts = removeNoise(rawHtml);
    const verifyText = stripTags(noScripts).slice(0, 60000);

    // גוף הכתבה: מעדיפים את תגית <article> הארוכה ביותר. רק אם אין כזו
    // (או שהיא קצרה מדי) נופלים לכל הדף בלי תפריט/כותרת עליונה/תחתונה.
    let promptText = '';
    const articleBlocks = noScripts.match(/<article\b[\s\S]*?<\/article>/gi) || [];
    for (const block of articleBlocks) {
      const t = stripTags(block);
      if (t.length > promptText.length) promptText = t;
    }
    if (promptText.length < 600) {
      promptText = stripTags(
        noScripts
          .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
          .replace(/<header[\s\S]*?<\/header>/gi, ' ')
          .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      );
    }
    return { finalUrl: res.url || url, verifyText, promptText: promptText.slice(0, 10000), rawHtml };
  } catch (e) {
    console.log('[draft-news-article] שליפה נכשלה (' + url.slice(0, 100) + '): ' + String(e));
    return null;
  }
}

// ─── טקסט שהמנהל הדביק (28.12.2026) ───
const PASTE_MIN_CHARS = 400;
const PASTE_MAX_CHARS = 10000;   // אותה תקרה כמו בשליפה רגילה
const PASTE_MIN_MATCH = 0.25;

function cleanPastedText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.slice(0, 200000).replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

// האם הטקסט שהודבק נראה כמו הכתבה של הכותרת הזו. נבדק רק בכתבות ישראליות:
// כותרות מהעולם מתורגמות לעברית, והמקור שלהן באנגלית.
function pastedTextMatches(headline: any, text: string): boolean {
  if (headline.region !== 'il') return true;
  const hay = new Set(tokenize(text));
  const score = Math.max(
    titleScore(uniqueTokens(cleanTitle(headline.title || '')), hay),
    titleScore(uniqueTokens(headline.snippet || ''), hay),
  );
  console.log('[draft-news-article] טקסט שהודבק: ' + text.length + ' תווים, התאמה לכותרת ' + score.toFixed(2));
  return score >= PASTE_MIN_MATCH;
}

// ═══════════════════════════════════════════════════════════════════════════════
// דרכים 1-2: פענוח קישור Google News
// ═══════════════════════════════════════════════════════════════════════════════

function unescapeGoogleResponse(s: string): string {
  return s
    .replace(/\\\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\\\\//g, '/')
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"');
}

function isRealArticleUrl(u: string): boolean {
  return !u.includes('google.com') && !u.includes('gstatic.com') && !u.includes('googleapis.com') &&
    !u.includes('schema.org') && !u.includes('w3.org') && !u.includes('googleusercontent.com');
}

// דרך 1: בקישורים בפורמט הישן הכתובת האמיתית מקודדת ב-base64 בתוך המזהה
// עצמו. פענוח מקומי, בלי שום בקשת רשת — ולכן אי אפשר לחסום אותו.
function decodeLegacyGoogleNewsId(articleId: string): string | null {
  try {
    let b64 = articleId.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const m = bin.match(/https?:\/\/[\x21-\x7E]+/);
    if (!m) return null;
    const candidate = m[0].replace(/[\x00-\x20].*$/, '');
    if (!isRealArticleUrl(candidate)) return null;
    new URL(candidate); // זורק אם לא כתובת תקינה
    return candidate;
  } catch {
    return null;
  }
}

// דרך 2: פענוח דרך גוגל. מחזיר גם האם נחסמנו (429), לצורך הודעה אמיתית.
async function resolveGoogleNewsUrl(url: string, allowNetwork = true): Promise<{ url: string | null; rateLimited: boolean }> {
  let rateLimited = false;
  try {
    const idMatch = url.match(/\/articles\/([^?&/]+)/);
    if (!idMatch) return { url: null, rateLimited };
    const articleId = idMatch[1];

    const legacy = decodeLegacyGoogleNewsId(articleId);
    if (legacy) {
      console.log('[draft-news-article] פענוח מקומי (פורמט ישן) הצליח');
      return { url: legacy, rateLimited };
    }
    // גוגל כבר חסמה אותנו בריצה הזו — לא מנסים שוב, עוברים ישר לדרכים האחרות.
    if (!allowNetwork) return { url: null, rateLimited: true };

    const pageRes = await fetch('https://news.google.com/rss/articles/' + articleId, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!pageRes.ok) {
      console.log('[draft-news-article] פענוח: דף ההפניה החזיר HTTP ' + pageRes.status);
      if (pageRes.status === 429 || pageRes.status === 503) rateLimited = true;
      try { await pageRes.body?.cancel(); } catch { /* לא חשוב */ }
      return { url: null, rateLimited };
    }
    const html = await pageRes.text();
    const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    const innerId = html.match(/data-n-a-id="([^"]+)"/)?.[1] ?? articleId;
    if (!sg || !ts) {
      console.log('[draft-news-article] פענוח: לא נמצאו signature/timestamp');
      return { url: null, rateLimited };
    }

    const inner = JSON.stringify([
      'garturlreq',
      [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1],
       'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
      innerId,
      Number(ts),
      sg,
    ]);
    const freq = JSON.stringify([[['Fbv4je', inner, null, 'generic']]]);

    // ניסיון חוזר אחד אחרי 429/503. לא יותר: אם גוגל חוסמת, עדיף לעבור
    // מהר לדרכים שלא תלויות בה מאשר לבזבז זמן על המתנה.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const execRes = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': BROWSER_UA,
        },
        body: 'f.req=' + encodeURIComponent(freq),
        signal: AbortSignal.timeout(8000),
      });
      if (!execRes.ok) {
        console.log('[draft-news-article] פענוח: batchexecute החזיר HTTP ' + execRes.status + ' (ניסיון ' + attempt + ')');
        try { await execRes.body?.cancel(); } catch { /* לא חשוב */ }
        if (execRes.status === 429 || execRes.status === 503) {
          rateLimited = true;
          if (attempt < 2) { await sleep(1500); continue; }
        }
        return { url: null, rateLimited };
      }
      const decoded = unescapeGoogleResponse(await execRes.text());
      const candidates = decoded.match(/https?:\/\/[^\s"'<>\\]+/g) || [];
      const real = candidates.find(isRealArticleUrl);
      if (!real) {
        console.log('[draft-news-article] פענוח: לא נמצאה כתובת אמיתית בתשובה');
        return { url: null, rateLimited };
      }
      return { url: real.replace(/[.,;)\]]+$/, ''), rateLimited: false };
    }
    return { url: null, rateLimited };
  } catch (e) {
    console.log('[draft-news-article] פענוח נכשל: ' + String(e));
    return { url: null, rateLimited };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// דרכים 3-5: איתור הכתבה לפי הכותרת, בלי תלות בפענוח של גוגל
// ═══════════════════════════════════════════════════════════════════════════════

// page=null: הכתובת אותרה ואומתה לפי כותרת תוצאת החיפוש, אבל האתר חוסם
// שליפה ישירה. במקרה כזה Gemini קוראת את הדף בעצמה (url_context).
type FoundArticle = { url: string; page: PageResult | null; via: string };

// שולף כתובת מועמדת ומאשר אותה רק אם הדף באמת מכיל את הכותרת ונמצא באתר הנכון.
async function verifyCandidate(
  candidateUrl: string, titleTokens: string[], hosts: string[], via: string, minScore: number,
): Promise<FoundArticle | null> {
  const page = await fetchPage(candidateUrl, 8000);
  if (!page) return null;
  if (!hostAllowed(page.finalUrl, hosts)) {
    console.log('[draft-news-article] ' + via + ': מועמד נדחה (אתר אחר): ' + page.finalUrl.slice(0, 100));
    return null;
  }
  if (page.promptText.length < 200) return null;
  const score = titleScore(titleTokens, new Set(tokenize(page.verifyText)));
  if (score < minScore) {
    console.log('[draft-news-article] ' + via + ': מועמד נדחה (התאמת כותרת ' + score.toFixed(2) + '): ' + page.finalUrl.slice(0, 100));
    return null;
  }
  console.log('[draft-news-article] ' + via + ': כתבה אומתה (התאמת כותרת ' + score.toFixed(2) + ') → ' + page.finalUrl);
  return { url: page.finalUrl, page, via };
}

async function verifyFirst(
  candidates: string[], titleTokens: string[], hosts: string[], via: string, minScore: number,
): Promise<FoundArticle | null> {
  const seen = new Set<string>();
  let tried = 0;
  for (const c of candidates) {
    if (seen.has(c)) continue;
    seen.add(c);
    if (++tried > 4) break;
    const ok = await verifyCandidate(c, titleTokens, hosts, via, minScore);
    if (ok) return ok;
  }
  return null;
}

// דרך 3: כתבה טרייה כמעט תמיד מקושרת מדף הבית של האתר. סורקים את כל
// הקישורים בדף הבית ומחפשים קישור שהטקסט שלו הוא הכותרת.
function findAnchorCandidates(html: string, baseUrl: string, titleTokens: string[], hosts: string[]): string[] {
  const scored: { url: string; score: number }[] = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = re.exec(html)) !== null && guard++ < 6000) {
    const attrs = m[1];
    const href = attrs.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) continue;
    const label = (attrs.match(/(?:title|aria-label)\s*=\s*["']([^"']+)["']/i)?.[1] || '') + ' ' + stripTags(m[2]);
    if (label.length < 8) continue;
    const score = titleScore(titleTokens, new Set(tokenize(label)));
    if (score < 0.8) continue;
    let abs: string;
    try { abs = new URL(decodeEntities(href), baseUrl).toString(); } catch { continue; }
    if (!hostAllowed(abs, hosts)) continue;
    try { if (new URL(abs).pathname.length < 2) continue; } catch { continue; }
    scored.push({ url: abs, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return Array.from(new Set(scored.map((s) => s.url)));
}

async function findViaSiteScan(titleTokens: string[], hosts: string[]): Promise<FoundArticle | null> {
  if (!hosts.length) return null;
  const home = (await fetchPage('https://www.' + hosts[0] + '/', 7000)) || (await fetchPage('https://' + hosts[0] + '/', 7000));
  if (!home) return null;
  const candidates = findAnchorCandidates(home.rawHtml, home.finalUrl, titleTokens, hosts);
  if (!candidates.length) {
    console.log('[draft-news-article] סריקת דף הבית: הכותרת לא נמצאה ב-' + hosts[0]);
    return null;
  }
  return await verifyFirst(candidates, titleTokens, hosts, 'סריקת דף הבית', 0.7);
}

// דרך 4: DuckDuckGo בגרסת ה-HTML. מנוע חיפוש אחר לגמרי — חסימה של גוגל לא נוגעת בו.
function parseDuckDuckGoResults(html: string): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*href\s*=\s*["']([^"']*uddg=[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = re.exec(html)) !== null && guard++ < 200) {
    const enc = m[1].match(/uddg=([^&"'\s]+)/)?.[1];
    if (!enc) continue;
    let url = '';
    try { url = decodeURIComponent(decodeEntities(enc)); } catch { continue; }
    if (!/^https?:\/\//.test(url) || url.includes('duckduckgo.com')) continue;
    const title = stripTags(m[2]);
    if (seen.has(url)) {
      // אותה תוצאה מופיעה פעמיים (כותרת + תקציר) — שומרים את הטקסט הארוך יותר ככותרת.
      const prev = out.find((o) => o.url === url);
      if (prev && !prev.title && title) prev.title = title;
      continue;
    }
    seen.add(url);
    out.push({ url, title });
  }
  return out;
}

async function findViaDuckDuckGo(title: string, titleTokens: string[], hosts: string[], sourceName: string): Promise<FoundArticle | null> {
  try {
    const q = hosts.length ? title + ' site:' + hosts[0] : title + ' ' + sourceName;
    const res = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), {
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'he-IL,he;q=0.9,en;q=0.7' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      console.log('[draft-news-article] DuckDuckGo: HTTP ' + res.status);
      try { await res.body?.cancel(); } catch { /* לא חשוב */ }
      return null;
    }
    const results = parseDuckDuckGoResults(await res.text()).filter((r) => hostAllowed(r.url, hosts));
    if (!results.length) {
      console.log('[draft-news-article] DuckDuckGo: אין תוצאות מתאימות');
      return null;
    }
    // בלי דומיין ידוע אין בדיקת אתר — ולכן דורשים התאמת כותרת גבוהה יותר.
    const verified = await verifyFirst(results.map((r) => r.url), titleTokens, hosts, 'DuckDuckGo', hosts.length ? 0.7 : 0.85);
    if (verified) return verified;
    // הדף לא נשלף (האתר חוסם אותנו), אבל תוצאת החיפוש עצמה באתר הנכון ונושאת
    // את הכותרת. הכתובת מתקבלת, והטקסט ייקרא על ידי Gemini.
    if (hosts.length) {
      const strong = results.find((r) => titleScore(titleTokens, new Set(tokenize(r.title))) >= 0.8);
      if (strong) {
        console.log('[draft-news-article] DuckDuckGo: כתובת אותרה לפי כותרת התוצאה (בלי שליפה) → ' + strong.url);
        return { url: strong.url, page: null, via: 'DuckDuckGo (האתר חוסם שליפה)' };
      }
    }
    return null;
  } catch (e) {
    console.log('[draft-news-article] DuckDuckGo נכשל: ' + String(e));
    return null;
  }
}

// דרך 5: Gemini עם google_search. לא סומכים על הכתובת שהמודל כותב — אוספים
// את המקורות שהחיפוש באמת החזיר (groundingChunks), ואז כל מועמד נשלף ונבדק.
async function findViaGeminiSearch(
  title: string, titleTokens: string[], hosts: string[], sourceName: string, geminiKey: string,
): Promise<FoundArticle | null> {
  try {
    const where = hosts.length ? 'באתר ' + hosts[0] : 'ב-' + sourceName;
    const prompt = 'חפש בגוגל את הכתבה שכותרתה המדויקת היא: "' + title + '" ושפורסמה ' + where + '. ' +
      'החזר רק את כתובת ה-URL המלאה של דף הכתבה עצמה, בלי שום טקסט נוסף. אם לא מצאת — החזר את המילה NONE.';
    const res = await fetch(GEMINI_URL + geminiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { maxOutputTokens: 2000, thinkingConfig: { thinkingLevel: 'LOW' } },
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.log('[draft-news-article] חיפוש Gemini: HTTP ' + res.status + ' — ' + errText.slice(0, 200));
      return null;
    }
    const data = await res.json();
    const cand = data?.candidates?.[0];
    const text: string = (cand?.content?.parts || []).filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join(' ');
    const fromText = (text.match(/https?:\/\/[^\s"'<>)\]]+/g) || []).map((u) => u.replace(/[.,;]+$/, '')).filter((u) => hostAllowed(u, hosts));
    const chunks: any[] = cand?.groundingMetadata?.groundingChunks || [];
    const onHost: string[] = [];
    const others: string[] = [];
    for (const ch of chunks) {
      const uri = ch?.web?.uri;
      if (!uri) continue;
      const label = String(ch?.web?.title || '').toLowerCase();
      if (!hosts.length || hosts.some((h) => label.includes(h)) || hostAllowed(uri, hosts)) onHost.push(uri);
      else others.push(uri);
    }
    // קישורי המקורות הם הפניות של גוגל — fetchPage עוקב אחריהן, והאתר
    // הסופי נבדק ב-verifyCandidate. לכן מותר לנסות גם "others" בסוף.
    const candidates = [...fromText, ...onHost, ...others];
    if (!candidates.length) {
      console.log('[draft-news-article] חיפוש Gemini: לא חזרו מקורות');
      return null;
    }
    return await verifyFirst(candidates, titleTokens, hosts, 'חיפוש Gemini', hosts.length ? 0.7 : 0.85);
  } catch (e) {
    console.log('[draft-news-article] חיפוש Gemini נכשל: ' + String(e));
    return null;
  }
}

// מריץ את דרכים 3-5. סריקת דף הבית ו-DuckDuckGo רצות במקביל (שתיהן זולות
// ומהירות); חיפוש Gemini רץ רק אם שתיהן לא החזירו טקסט, ורק כשמותר
// (בהכנה מראש ברקע הוא כבוי, כדי לא לשרוף קריאות Gemini על כותרות שאולי
// לעולם לא ייכתבו).
async function findArticleByTitle(
  rawTitle: string, sourceName: string, hosts: string[], geminiKey: string, useGemini = true,
): Promise<FoundArticle | null> {
  const title = cleanTitle(rawTitle);
  const titleTokens = uniqueTokens(title);
  if (titleTokens.length < 3) {
    console.log('[draft-news-article] איתור לפי כותרת: הכותרת קצרה מדי לאימות אמין');
    return null;
  }
  const [bySite, byDdg] = await Promise.all([
    findViaSiteScan(titleTokens, hosts),
    findViaDuckDuckGo(title, titleTokens, hosts, sourceName),
  ]);
  if (bySite) return bySite;
  if (byDdg?.page) return byDdg;
  const byGemini = useGemini ? await findViaGeminiSearch(title, titleTokens, hosts, sourceName, geminiKey) : null;
  return byGemini || byDdg;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Gemini — כתיבת הכתבה
// ═══════════════════════════════════════════════════════════════════════════════

type GeminiCallResult = {
  text: string | null;
  wasRateLimited: boolean;
  wasCreditDepleted: boolean;
  urlMeta?: any;
  groundingMeta?: any;
  finishReason?: string;
};

function extractRetryDelayMs(errBody: string): number | null {
  const m = errBody.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (!m) return null;
  const seconds = Number(m[1]);
  return isNaN(seconds) ? null : seconds * 1000;
}

function urlRetrievalSucceeded(urlMeta: any): boolean {
  if (!urlMeta) return false;
  try { return JSON.stringify(urlMeta).includes('SUCCESS'); } catch { return false; }
}

// אם המודל השתמש בחיפוש והמקורות שלו כוללים את הדומיין של אתר המקור —
// זו ראיה אמיתית שהוא קרא משם בפועל.
function groundingMentionsHosts(groundingMeta: any, hosts: string[]): boolean {
  if (!groundingMeta || !hosts.length) return false;
  try {
    const s = JSON.stringify(groundingMeta).toLowerCase();
    return hosts.some((h) => h && s.includes(h));
  } catch { return false; }
}

function extractFinalText(data: any): string | null {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const finalPart = parts.find((p: any) => p.text && !p.thought);
  return finalPart?.text ?? null;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

// ═══ חילוץ JSON עמיד ═══
// הבחירה היא לפי תוכן ולא לפי מיקום: מחפשים את האובייקט שבאמת מכיל
// headline ו-body, בכל מקום בתשובה (עמיד לסוגר עודף, לעטיפה ולטקסט נלווה).

function looksLikeDraft(o: any): boolean {
  return !!o && typeof o === 'object' && !Array.isArray(o)
    && typeof o.headline === 'string' && o.headline.trim().length > 0
    && typeof o.body === 'string' && o.body.trim().length > 0;
}

function findDraftWithin(value: any): any | null {
  if (looksLikeDraft(value)) return value;
  if (Array.isArray(value)) {
    for (const el of value) if (looksLikeDraft(el)) return el;
    return null;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const child = (value as any)[key];
      if (looksLikeDraft(child)) return child;
      if (Array.isArray(child)) {
        for (const el of child) if (looksLikeDraft(el)) return el;
      }
    }
  }
  return null;
}

function balancedObjects(text: string): any[] {
  const out: any[] = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('{', i);
    if (start === -1) break;
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let j = start; j < text.length; j++) {
      const ch = text[j];
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end === -1) break;
    try { out.push(JSON.parse(text.slice(start, end + 1))); } catch { /* לא JSON תקין — ממשיכים הלאה */ }
    i = end + 1;
  }
  return out;
}

function extractJsonObject(raw: string): any | null {
  const text = stripJsonFences(raw);
  try {
    const parsed = JSON.parse(text);
    const found = findDraftWithin(parsed);
    if (found) return found;
  } catch { /* ממשיכים לחילוץ העמיד */ }

  const objects = balancedObjects(text);
  for (const obj of objects) {
    const found = findDraftWithin(obj);
    if (found) {
      console.log('[draft-news-article] הכתבה אותרה בתשובה לפי תוכן (לא האובייקט הראשון / הייתה עטופה)');
      return found;
    }
  }
  return objects[0] ?? null;
}

async function callGeminiWithBrowsing(prompt: string, geminiKey: string): Promise<GeminiCallResult> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(GEMINI_URL + geminiKey, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ url_context: {} }, { google_search: {} }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 16000,
            thinkingConfig: { thinkingLevel: 'LOW' },
          },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.error('[draft-news-article] callGeminiWithBrowsing נכשל: HTTP ' + res.status + ' — ' + errText.slice(0, 400));
        if (isCreditDepleted(res.status, errText)) {
          console.error('[draft-news-article] נגמר הקרדיט ב-Gemini (HTTP ' + res.status + ') — עוצרים ניסיונות מיד');
          return { text: null, wasRateLimited: false, wasCreditDepleted: true };
        }
        if (res.status === 429 && attempt < 3) {
          const delay = extractRetryDelayMs(errText) ?? 2000 * attempt;
          await sleep(delay);
          continue;
        }
        // 500/503 של Gemini הם לרוב חולפים — ניסיון חוזר אחד קצר.
        if (res.status >= 500 && attempt < 2) {
          await sleep(1500);
          continue;
        }
        return { text: null, wasRateLimited: res.status === 429, wasCreditDepleted: false };
      }
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const finishReason = cand?.finishReason;
      const urlMeta = cand?.urlContextMetadata ?? cand?.url_context_metadata;
      const groundingMeta = cand?.groundingMetadata ?? cand?.grounding_metadata;

      console.log('[draft-news-article][META] שדות בתשובה: ' + Object.keys(cand || {}).join(',') +
        ' | urlMeta=' + (urlMeta ? 'yes' : 'no') +
        ' | grounding=' + (groundingMeta ? JSON.stringify(groundingMeta).slice(0, 300) : 'no'));

      const text = extractFinalText(data);
      if (!text) {
        console.error('[draft-news-article] אין טקסט סופי (finishReason=' + finishReason + ')');
      } else if (finishReason === 'MAX_TOKENS') {
        console.error('[draft-news-article] התשובה נקטעה (MAX_TOKENS). סוף: ' + text.slice(-150));
      }
      return { text, wasRateLimited: false, wasCreditDepleted: false, urlMeta, groundingMeta, finishReason };
    } catch (e) {
      console.error('[draft-news-article] callGeminiWithBrowsing חריגה: ' + String(e));
      return { text: null, wasRateLimited: false, wasCreditDepleted: false };
    }
  }
  return { text: null, wasRateLimited: true, wasCreditDepleted: false };
}

async function callGeminiFallback(prompt: string, geminiKey: string): Promise<GeminiCallResult> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const geminiRes = await fetch(GEMINI_URL + geminiKey, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 16000,
            thinkingConfig: { thinkingLevel: 'LOW' },
          },
        }),
      });

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        console.error('[draft-news-article] callGeminiFallback נכשל: HTTP ' + geminiRes.status + ' — ' + errText.slice(0, 400));
        if (isCreditDepleted(geminiRes.status, errText)) {
          console.error('[draft-news-article] נגמר הקרדיט ב-Gemini (HTTP ' + geminiRes.status + ') — עוצרים ניסיונות מיד');
          return { text: null, wasRateLimited: false, wasCreditDepleted: true };
        }
        if (geminiRes.status === 429 && attempt < 3) {
          const delay = extractRetryDelayMs(errText) ?? 2000 * attempt;
          await sleep(delay);
          continue;
        }
        if (geminiRes.status >= 500 && attempt < 2) {
          await sleep(1500);
          continue;
        }
        return { text: null, wasRateLimited: geminiRes.status === 429, wasCreditDepleted: false };
      }

      const geminiData = await geminiRes.json();
      const finishReason = geminiData?.candidates?.[0]?.finishReason;
      const text = extractFinalText(geminiData);
      if (finishReason === 'MAX_TOKENS' && text) {
        console.error('[draft-news-article] fallback נקטע (MAX_TOKENS)');
      }
      return { text, wasRateLimited: false, wasCreditDepleted: false, finishReason };
    } catch (e) {
      console.error('[draft-news-article] callGeminiFallback חריגה: ' + String(e));
      return { text: null, wasRateLimited: false, wasCreditDepleted: false };
    }
  }
  return { text: null, wasRateLimited: true, wasCreditDepleted: false };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// איתור כתבת המקור — מטמון, ואז כל הדרכים לפי הסדר
// ═══════════════════════════════════════════════════════════════════════════════

type Located = {
  effectiveUrl: string;
  sourceLocated: boolean;
  sourceText: string | null;
  locatedVia: string;
  googleRateLimited: boolean;
  fromCache: boolean;
};

type LocateOptions = { useCache: boolean; useGemini: boolean; allowGoogleDecode: boolean };

async function locateSource(supabase: any, headline: any, geminiKey: string, opts: LocateOptions): Promise<Located> {
  const originalUrl: string = headline.source_url || '';
  const isGoogleNews = originalUrl.includes('news.google.com');
  const knownHosts: string[] = SOURCE_HOSTS[headline.source_name] || [];

  // ─── 0. מטמון (הוכן מראש ברקע, או נשמר בניסיון כתיבה קודם) ───
  let cached: any = null;
  {
    const { data, error } = await supabase
      .from('news_source_cache').select('resolved_url,source_text,via,attempts').eq('headline_id', headline.id).maybeSingle();
    if (error) console.log('[draft-news-article] קריאת המטמון נכשלה: ' + error.message);
    cached = data || null;
  }
  if (opts.useCache && cached?.source_text && cached.source_text.length >= 200) {
    console.log('[draft-news-article] תוכן המקור נלקח מהמטמון (' + cached.source_text.length + ' תווים, ' + (cached.via || '?') + ')');
    return {
      effectiveUrl: cached.resolved_url || originalUrl,
      sourceLocated: true,
      sourceText: cached.source_text,
      locatedVia: (cached.via || 'מטמון') + ' · הוכן מראש',
      googleRateLimited: false,
      fromCache: true,
    };
  }

  let effectiveUrl = originalUrl;
  let sourcePage: PageResult | null = null;
  let locatedVia = 'קישור ישיר';
  let googleRateLimited = false;
  let sourceLocated = !isGoogleNews; // קישור ישיר = הכתובת ידועה מראש

  if (isGoogleNews && opts.useCache && cached?.resolved_url) {
    // הכתובת כבר פוענחה בעבר (רק הטקסט חסר) — אין צורך לפענח שוב.
    effectiveUrl = cached.resolved_url;
    sourceLocated = true;
    locatedVia = (cached.via || 'מטמון') + ' · כתובת מהמטמון';
  } else if (isGoogleNews) {
    const g = await resolveGoogleNewsUrl(originalUrl, opts.allowGoogleDecode);
    googleRateLimited = g.rateLimited;
    if (g.url) {
      effectiveUrl = g.url;
      sourceLocated = true;
      locatedVia = 'פענוח Google News';
      console.log('[draft-news-article] קישור Google News פוענח → ' + g.url);
    } else {
      console.log('[draft-news-article] פענוח Google News נכשל' + (googleRateLimited ? ' (גוגל חוסמת — 429)' : '') +
        ' — מאתרים את הכתבה לפי הכותרת ב-' + (knownHosts[0] || headline.source_name));
      const found = await findArticleByTitle(headline.title, headline.source_name || '', knownHosts, geminiKey, opts.useGemini);
      if (found) {
        effectiveUrl = found.url;
        sourcePage = found.page;
        sourceLocated = true;
        locatedVia = found.via;
      } else {
        console.error('[draft-news-article] הכתבה לא אותרה באף דרך');
      }
    }
  }

  // ─── שליפת תוכן המקור (אם עוד לא נשלף בזמן האיתור) ───
  if (sourceLocated && !sourcePage) {
    sourcePage = await fetchPage(effectiveUrl);
    if (sourcePage && sourcePage.promptText.length < 100) {
      console.log('[draft-news-article] שליפה ידנית: הדף החזיר פחות מ-100 תווי טקסט');
      sourcePage = null;
    }
  }
  const sourceText: string | null = sourcePage ? sourcePage.promptText.slice(0, 10000) : null;
  if (sourceText) {
    console.log('[draft-news-article] תוכן המקור נשלף: ' + sourceText.length + ' תווים (' + locatedVia + ')');
  }

  // ─── שמירה למטמון: הניסיון הבא (או הלחיצה על "כתוב כתבה") לא יתחיל מאפס ───
  {
    const { error } = await supabase.from('news_source_cache').upsert({
      headline_id: headline.id,
      resolved_url: sourceLocated ? effectiveUrl : (cached?.resolved_url ?? null),
      source_text: sourceText ?? cached?.source_text ?? null,
      via: sourceLocated ? locatedVia.split(' · ')[0] : (cached?.via ?? null),
      attempts: (cached?.attempts || 0) + 1,
      last_error: sourceText ? null : (!sourceLocated ? (googleRateLimited ? 'גוגל חסמה, והכותרת לא נמצאה באתר' : 'הכתבה לא אותרה') : 'האתר לא החזיר תוכן'),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'headline_id' });
    if (error) console.log('[draft-news-article] שמירה למטמון נכשלה: ' + error.message);
  }

  return { effectiveUrl, sourceLocated, sourceText, locatedVia, googleRateLimited, fromCache: false };
}

// ═══════════════════════════════════════════════════════════════════════════════
// כתיבת הטיוטה — הליבה, משותפת לכתיבה רגילה ולכתיבה ברקע
// ═══════════════════════════════════════════════════════════════════════════════

type DraftOutcome =
  | { ok: true; draft: any; debug: any }
  | { ok: false; status: number; payload: any };

async function produceDraft(supabase: any, headline: any, geminiKey: string): Promise<DraftOutcome> {
  const originalUrl: string = headline.source_url || '';
  const isGoogleNews = originalUrl.includes('news.google.com');
  const knownHosts: string[] = SOURCE_HOSTS[headline.source_name] || [];

  // ═══ שלבים 1-2: איתור ושליפת כתבת המקור ═══
  await setStage(supabase, headline.id, 8, 'מאתר את כתבת המקור');
  const located = await locateSource(supabase, headline, geminiKey, { useCache: true, useGemini: true, allowGoogleDecode: true });
  const { effectiveUrl, sourceLocated, locatedVia, googleRateLimited } = located;
  const fullSourceText: string | null = located.sourceText;
  await setStage(supabase, headline.id, 35,
    fullSourceText ? (located.fromCache ? 'כתבת המקור מוכנה מראש' : 'כתבת המקור נקראה')
      : sourceLocated ? 'המקור חוסם קריאה, Gemini תקרא אותו' : 'המקור לא אותר, Gemini תחפש אותו');

  // הדומיינים שמולם נבדק העיגון: אתר המקור הידוע + הדומיין של הכתובת שאותרה.
  const groundingHosts = Array.from(new Set([
    ...knownHosts,
    ...(sourceLocated ? [hostOf(effectiveUrl)] : []),
  ].filter((h) => h && !h.includes('google.com'))));

  // כשהכתובת לא אותרה, לא נותנים למודל קישור של Google News (הוא לא יכול
  // לפתוח אותו) — מבקשים ממנו לחפש את הכתבה עצמה לפי הכותרת באתר המקור.
  const linkLine = sourceLocated
    ? 'קישור למקור: ' + effectiveUrl
    : 'קישור למקור: לא זמין. חפש את הכתבה לפי הכותרת המקורית המדויקת' +
      (knownHosts.length ? ' באתר ' + knownHosts[0] : ' באתר של ' + (headline.source_name || 'המקור')) +
      ', וקרא אותה משם בלבד.';
  const browseLine = sourceLocated
    ? 'חשוב: יש לך גישה לכלי דפדוף — **גש בפועל לקישור שלמעלה וקרא את הכתבה המלאה**. אם התוכן חלקי, מותר לאמת מול אתרי רכב מבוססים — אך לעולם לא להמציא נתון שלא אושר במקור אמיתי.'
    : 'חשוב: יש לך גישה לכלי חיפוש ודפדוף — **אתר בפועל את הכתבה המקורית לפי הכותרת וקרא אותה במלואה**. אם לא הצלחת לקרוא את הכתבה המקורית עצמה — אל תכתוב מהזיכרון ואל תנחש. לעולם לא להמציא נתון שלא אושר במקור אמיתי.';

  const prompt = `אתה כתב ורפרנט רכב בכיר באתרי הרכב המובילים בישראל. תפקידך לכתוב ידיעות רכב מרתקות, מדויקות, מקצועיות ובעלות צבע עיתונאי אמיתי, המבוססות על מידע גולמי שמסופק לך.

עליך להקפיד ללא פשרות על הכללים הבאים:

### 0. חוק עליון — אפס המצאה (גובר על כל הנחיה אחרת במסמך, כולל דרישת ה"בשר" בהמשך)
אסור בהחלט להמציא הספק, מומנט, קיבולת סוללה, טווח, זמני האצה, ממדים, מחירים, תאריכי השקה או הגעה לישראל, שמות יבואנים, ציוני בטיחות, שמות דגמים מתחרים, ציטוטים, או שמות אנשים — גם לא "לפי הערכה סבירה", גם לא מדגם קודם או דומה. כל נתון בכתבה חייב להיות מוכל במפורש במידע שסופק למטה.
**וכן כל שם של חברה, מותג, יצרן חלקים, בית שיפורים, ספק, סדרת מוצר או טכנולוגיה — אסור להזכיר שם שאינו מופיע במידע שסופק, גם אם הוא נכון לחלוטין ומוכר היטב בתחום.** זו הטעות הנפוצה ביותר בפועל: כתבה על מנוע או על שדרוג מקבלת שמות של יצרני חלקים אמיתיים שכתבת המקור מעולם לא הזכירה. ידע נכון שאינו מהמקור הוא עדיין פסול כאן.
**אסור גם להסיק מספר מתוך מספר אחר.** אם המקור נותן נפח ולא נותן הספק — אין הספק בכתבה. אם הוא נותן הספק של גרסה אחת — אסור לגזור ממנו גרסה אחרת. אין חישובים, אין טווחים משוערים, אין "בסביבות".
נתון חסר — נאמר במפורש בזהירות וכלליות ("היצרנית טרם פרסמה מחירים"), לא מושלם מהזיכרון. חוסר ודאות במקור (הערכה, שמועה, טרם אושר) נשאר מסומן ככזה בכתבה — לא הופך לעובדה ודאית.
כשיש התנגשות בין דרישת ה"בשר" לבין מה שהמקור בפועל מספק — המקור מנצח תמיד. עדיף כתבה קצרה ומדויקת על כתבה עשירה שחלקה מומצא. אבל שים לב: "קצרה ומדויקת" הוא מוצא אחרון למקרה שבו המקור עצמו דל באמת — לא ברירת מחדל נוחה. לפני שאתה בוחר בקיצור, עבור על רשימת הטכניקות בסעיף 1 וודא שניצלת את כולן על הנתונים שכן יש לך — ההבדל בין "בשר" ל"המצאה" הוא בין הרחבה והסבר של עובדה קיימת (מותר ורצוי) לבין הוספת עובדה חדשה שלא נמסרה (אסור).

### 1. דגשים כלליים לכתיבה
- זהות וסגנון: כתוב בגובה העיניים, בצורה חכמה, קולחת ומובנת כך שכל קורא יבין, אך בלי להתפשר על מקצועיות עיתונאית. השתמש בטרמינולוגיה מקצועית (הספקי מנוע, טווחים, מערכות בטיחות, מחירים) אך שלב אותה בטבעיות. משפטים ארוכים ומרובי פסוקיות מותרים ורצויים — לא משפטי AI קצוצים; דחוס נתונים נוספים בסוגריים בתוך משפט (למשל: "מנוע 2.0 ליטר (177 עד 258 כ״ס) עם תיבת 9 הילוכים").
- הימנעות מוחלטת מ"שפת AI": אל תשתמש במילים וביטויים שחוקים כמו "עולם הרכב", "אין ספק ש", "מהפכני", "חוד החנית", "פורץ דרך", "משנה משחק", "טכנולוגיה מתקדמת", "חוויית נהיגה ייחודית", "בסופו של דבר", מקף גדול (—), המילה "מאוד", או פסקאות סיכום רוויות קלישאות בסוף הכתבה. כתוב כמו כתב רכב אמיתי ובשר-ודם.
- עובדה במקום תואר: כל תואר חייב מספר לידו. "חזק" בלי כ״ס, "מרווח" בלי ס״מ, "טווח מרשים" בלי קוט״ש — כולם פסולים.
- טכניקות שמפרידות כתיבה עיתונאית מ"תקציר AI" (להשתמש בהן ככל שהמקור מאפשר):
  * עיגון מוחשי — נתון מופשט מקבל עוגן פיזי מוכר, אם המקור מספק בסיס להשוואה.
  * דלתא וגם ערך מוחלט — לא "גדול יותר" לבד, אלא ההפרש והמספר המלא יחד.
  * מתחרה בשם עם סטטוס מקומי — רק אם המקור מזכיר אותו.
  * לומר מה חסר או עדיין לא נמסר — זה מוסיף אמינות.
  * סוגריים לנתונים כדי לדחוס מספר בלי לשבור את זרימת המשפט.
- עברית תקנית, עשירה ומדויקת, ללא שגיאות כתיב או תחביר.
- SEO: מבנה ברור, מילות מפתח טבעיות (דגם, יצרן, מחיר, טווח נסיעה).
- הקשר ישראלי רק אם יש לו בסיס אמיתי במקור. אחרת דלג עליו.

### 2. פורמט הידיעה הראשית (270-350 מילה)
1. כותרת ראשית (headline, עד 10 מילים): חדה, ממוקדת, מותאמת לחיפושים בישראל. כשהמידע מאפשר, עדיף זווית קצרה לפני נקודתיים ואז העובדה.
2. כותרת משנה (subheadline): קצרה וקולעת, ממצה את עיקר הסיפור או הנתון המרשים.
3. גוף (body, 270-350 מילה): שפה אנושית וטבעית. **הכתבה חייבת "בשר": כל הפרטים הטכניים הקונקרטיים מהמקור (מספרים, מפרטים, הספקים, מחירים, טווחים, תאריכים, שמות דגמים) חייבים להופיע ישירות בטקסט.** הימנע מניסוח גנרי שיכול להתאים לכל רכב. טווח המילים הוא דרישה מחייבת. פסקאות מופרדות ב-\\n\\n. ללא פסקת סיכום מיותרת בסוף.
   * לכתבות עשירות בכמה זוויות — מותר כותרות משנה בפורמט "## כותרת". כתבה עם סיפור יחיד לא צריכה אותן.
   * ציטוט אמיתי מאדם בשם — רצוי, אך **אסור להמציא ציטוט**.
4. בלוק טריוויה (חובה בכל כתבה, מחליף כל פסקת מסקנה): בתוך ה-body, לפני הסיום, פסקה שמתחילה ב-"**אולי לא ידעתם?**" ואחריה פרט טריוויה/רקע היסטורי רלוונטי (כ-50 מילה, לא נכלל בטווח ה-270-350). כאן ורק כאן מותרת עובדת רקע מבוססת וידועה שאינה במקור — לעולם לא ניחוש או מספר מומצא.
5. בולטים "בקצרה" (אופציונלי, לא תבנית קבועה): כשיש 2-3 עובדות חדות — 3 שורות "- **טקסט**" בפתיחה.
6. שאלות ותשובות בסוף (אופציונלי): רק לכתבות שירותיות עם תשובות ודאיות מהמקור.
7. בדיקה עצמית (חובה — שלושה חלקים, לפני החזרת ה-JSON):
   א. **ביקורת מקורות. עבור על הכתבה פעם שנייה, לאט.** אתר כל מספר בטקסט (כ״ס, נ״מ, קוט״ש, ק״מ, שניות, ס״מ, ק״ג, ליטרים, מחירים, שנים, אחוזים) וכל שם פרטי (יצרן, דגם, חברה, מותג, טכנולוגיה, אדם, מקום, יבואן). עבור על כל אחד מהם **בנפרד** ושאל: האם הפריט הזה מופיע במידע שסופק לי למטה? אם לא — מחק אותו, או החלף אותו במשפט שאומר במפורש שהנתון לא נמסר. אל תשאיר אותו בנימוק שהוא נכון. פריט שאינך מוצא במקור — יוצא מהכתבה. זו אינה המלצה: נתון בודד שאינו במקור פוסל את הכתבה כולה.
   ב. ספור מילים ב-body. פחות מ-270 — הרחב את ההסבר, ההקשר וההשלכות של מה שכן נמסר במקור (לא נתונים חדשים) עד שתגיע. אם מיצית את כל מה שבמקור והכתבה עדיין קצרה — החזר אותה קצרה. זו התוצאה הנכונה, לא כישלון.
   ג. ודא שאין בטקסט מקף ארוך (—) באף מקום. החלף בפסיק, בנקודה, או בסוגריים.

### 3. מבזק קצר — flash_headline (עד 8 מילים) ו-flash_body (65-85 מילה)
תמצות עשיר בעובדות: מה הושק, מה השתנה, למה זה מעניין את הנהג הישראלי.

שדות טכניים נוספים:
- meta_description: עד 155 תווים, מאותו תוכן.
- suggested_category: אחת בלבד מ: ${VALID_CATEGORIES.join(', ')}

מקור: ${headline.source_name || 'לא ידוע'}
אזור: ${headline.region === 'il' ? 'ישראל' : 'עולם'}
כותרת מקורית: ${headline.title}
תקציר מקורי (מה-RSS, קצר מאוד): ${headline.snippet || '(אין תקציר)'}
${linkLine}

${browseLine}
${fullSourceText ? `
טקסט שנשלף אוטומטית מדף המקור (ייתכן שכולל שאריות תפריט/פרסומות — התעלם מהן):
${fullSourceText}
` : ''}

החזר אך ורק JSON תקני אחד במבנה הבא, בלי טקסט נוסף מסביב, בלי Markdown fences, ובלי סוגריים עודפים בסוף:
{
  "headline": "כותרת ראשית",
  "subheadline": "כותרת משנה",
  "meta_description": "תיאור SEO",
  "body": "גוף הידיעה",
  "flash_headline": "כותרת מבזק",
  "flash_body": "תמצות מבזק",
  "suggested_category": "קטגוריה"
}`;

  await setStage(supabase, headline.id, 45, 'Gemini כותב את הטיוטה');
  const browsingResult = await callGeminiWithBrowsing(prompt, geminiKey);
  let rawText = browsingResult.text;
  const usedBrowsing = !!rawText;
  let anyRateLimited = browsingResult.wasRateLimited;
  let creditDepleted = browsingResult.wasCreditDepleted;

  // fallback בלי כלי דפדוף הגיוני רק כשיש לנו את טקסט המקור ביד —
  // בלעדיו המודל היה כותב מהזיכרון, והטיוטה ממילא הייתה נפסלת בבדיקת העיגון.
  if (!rawText && creditDepleted) {
    console.error('[draft-news-article] מדלגים על fallback — נגמר הקרדיט, קריאה נוספת תיכשל גם היא');
  } else if (!rawText && fullSourceText) {
    console.log('[draft-news-article] נופל לקריאה בלי כלי דפדוף (fallback)');
    await setStage(supabase, headline.id, 62, 'כותב שוב מטקסט המקור');
    const fb = await callGeminiFallback(prompt, geminiKey);
    rawText = fb.text;
    anyRateLimited = anyRateLimited || fb.wasRateLimited;
    creditDepleted = creditDepleted || fb.wasCreditDepleted;
  }

  if (!rawText) {
    const errorMessage = creditDepleted
      ? 'נגמר הקרדיט בחשבון Gemini (שגיאה 402). זו לא תקלה באתר — פשוט אין יתרה בחשבון החיוב. ' +
        'כדי לחזור לעבוד: Google AI Studio → Billing → Buy credits, ולטעון קרדיט.'
      : anyRateLimited
        ? 'המכסה של Gemini נגמרה כרגע (Rate Limit) — נסו שוב בעוד דקה.'
        : 'Gemini לא החזיר טקסט תקין — נסו שוב.';
    return { ok: false, status: 502, payload: { error: errorMessage, rateLimited: anyRateLimited, creditDepleted } };
  }

  await setStage(supabase, headline.id, 82, 'בודק שהטיוטה נשענת על המקור');

  // ═══ בדיקת עיגון במקור — שלושה נתיבים לגיטימיים ═══
  const byManualFetch = !!fullSourceText;
  const byUrlContext = usedBrowsing && sourceLocated && urlRetrievalSucceeded(browsingResult.urlMeta);
  const bySearchGrounding = usedBrowsing && groundingMentionsHosts(browsingResult.groundingMeta, groundingHosts);
  const groundedInSource = byManualFetch || byUrlContext || bySearchGrounding;

  if (!groundedInSource) {
    console.error('[draft-news-article] אין עיגון. googleNews=' + isGoogleNews +
      ' אותר=' + sourceLocated + ' (' + locatedVia + ') גוגל429=' + googleRateLimited +
      ' שליפה=' + byManualFetch + ' urlCtx=' + byUrlContext + ' search=' + bySearchGrounding +
      ' כתובת: ' + effectiveUrl.slice(0, 200));
    const siteLabel = knownHosts[0] || headline.source_name || 'אתר המקור';
    const errorMessage = !sourceLocated
      ? 'לא הצלחנו לאתר את כתבת המקור. ' +
        (googleRateLimited ? 'גוגל חסמה זמנית את פענוח הקישור, ו' : '') +
        'גם חיפוש הכותרת ישירות ב-' + siteLabel + ' לא מצא אותה. ' +
        'נסו שוב בעוד כמה דקות, או בחרו כותרת אחרת. כדי למנוע כתיבה מבוססת ניחוש, הטיוטה לא נשמרה.'
      : 'האתר ' + (hostOf(effectiveUrl) || siteLabel) + ' לא מאפשר קריאה אוטומטית של הכתבה. ' +
        'פתחו את "מקור", העתיקו את טקסט הכתבה ולחצו "הדבק טקסט מקור". כדי למנוע כתיבה מבוססת ניחוש, הטיוטה לא נשמרה.';
    return { ok: false, status: 502, payload: { error: errorMessage, noGrounding: true, googleRateLimited } };
  }

  // ═══ חילוץ JSON עמיד ═══
  const draft = extractJsonObject(rawText);
  if (!draft) {
    console.error('[draft-news-article] חילוץ JSON נכשל לגמרי. אורך: ' + rawText.length +
      '. פתיחה: ' + rawText.slice(0, 200) + ' ||| סוף: ' + rawText.slice(-200));
    return { ok: false, status: 502, payload: { error: 'Gemini החזיר JSON לא תקין — נסו שוב.', raw: rawText.slice(0, 400) } };
  }

  if (!draft.headline || !draft.body) {
    const keys = Object.keys(draft || {}).join(', ') || '(אובייקט ריק)';
    console.error('[draft-news-article] התקבל JSON בלי כתבה. שדות שחזרו: ' + keys +
      ' | תשובה גולמית: ' + rawText.slice(0, 600));
    return {
      ok: false, status: 502,
      payload: {
        error: 'Gemini החזירה תשובה בלי כתבה — חסר headline או body. השדות שחזרו: ' + keys +
               '. נסו שוב; אם זה חוזר על אותה כותרת, כנראה המקור בעייתי — נסו כותרת אחרת.',
        missingFields: true,
        returnedKeys: keys,
        raw: rawText.slice(0, 400),
      },
    };
  }

  const suggestedCategory = VALID_CATEGORIES.includes(draft.suggested_category)
    ? draft.suggested_category
    : (headline.region === 'il' ? 'local' : 'world');

  await setStage(supabase, headline.id, 93, 'שומר את הטיוטה');
  const { data: inserted, error: insertErr } = await supabase
    .from('news_drafts')
    .insert({
      headline_id: headline.id,
      region: headline.region,
      source_name: headline.source_name,
      source_url: effectiveUrl,
      headline: draft.headline,
      subheadline: draft.subheadline || '',
      meta_description: draft.meta_description || '',
      body: draft.body,
      flash_headline: draft.flash_headline || '',
      flash_body: draft.flash_body || '',
      suggested_category: suggestedCategory,
      status: 'pending',
    })
    .select().single();

  if (insertErr) {
    return { ok: false, status: 500, payload: { error: 'שמירת הטיוטה נכשלה: ' + insertErr.message } };
  }

  console.log('[draft-news-article] ✓ טיוטה נשמרה. אותר דרך: ' + locatedVia + ' | עיגון: שליפה=' + byManualFetch +
    ' urlCtx=' + byUrlContext + ' search=' + bySearchGrounding);

  return {
    ok: true,
    draft: inserted,
    debug: {
      resolvedUrl: sourceLocated && isGoogleNews ? effectiveUrl : null,
      locatedVia, fromCache: located.fromCache, googleRateLimited, byManualFetch, byUrlContext, bySearchGrounding,
    },
  };
}

// מעדכן את הכותרת אחרי ניסיון כתיבה. שני עדכונים נפרדים בכוונה: הראשון
// (status) קיים מאז ומעולם; השני נוגע בעמודות של גרסה 2, ואם הן חסרות הוא
// נכשל בשקט בלי לפגוע בראשון. ההתקדמות (15.11) היא עדכון שלישי, שקט גם הוא.
async function recordOutcome(supabase: any, headlineId: number, outcome: DraftOutcome): Promise<void> {
  if (outcome.ok) {
    await supabase.from('news_headlines').update({ status: 'drafted' }).eq('id', headlineId);
    const { error } = await supabase.from('news_headlines')
      .update({ draft_status: null, draft_error: null }).eq('id', headlineId);
    if (error) console.log('[draft-news-article] עדכון סטטוס כתיבה נכשל: ' + error.message);
    await setStage(supabase, headlineId, 100, 'הטיוטה מוכנה');
  } else {
    const message = String(outcome.payload?.error || 'הכתיבה נכשלה').slice(0, 600);
    const { error } = await supabase.from('news_headlines')
      .update({ draft_status: 'failed', draft_error: message }).eq('id', headlineId);
    if (error) console.log('[draft-news-article] עדכון סטטוס כתיבה נכשל: ' + error.message);
    await setStage(supabase, headlineId, 0, 'נכשל');
  }
}

// ═══ בדיקת תקינות אוטומטית לכל טיוטה חדשה (12.11.2026) ═══
// מפעיל את verify-draft-article ברקע מיד אחרי שהטיוטה נשמרה, עם הסיסמה
// הפנימית. הבדיקה עונה מיד וממשיכה לרוץ, והתוצאה נשמרת בטיוטה עצמה.
// כשל כאן לא פוגע בטיוטה — היא כבר שמורה, ואפשר לבדוק ידנית מהפאנל.
async function triggerVerify(supabase: any, draftId: number): Promise<void> {
  try {
    const { data: cfg } = await supabase.from('news_pipeline_config').select('value').eq('key', 'cron_secret').maybeSingle();
    if (!cfg?.value) { console.log('[draft-news-article] בדיקה אוטומטית: אין סיסמה פנימית — מדלג'); return; }
    const res = await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/verify-draft-article', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cron-secret': cfg.value },
      body: JSON.stringify({ draftId, background: true }),
      signal: AbortSignal.timeout(20000),
    });
    console.log('[draft-news-article] בדיקה אוטומטית לטיוטה ' + draftId + ': HTTP ' + res.status);
    try { await res.body?.cancel(); } catch { /* לא חשוב */ }
  } catch (e) {
    console.log('[draft-news-article] בדיקה אוטומטית לא הופעלה: ' + String(e));
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// הכנה מראש — רץ ברקע מהתזמון
// ═══════════════════════════════════════════════════════════════════════════════

const PREPARE_PER_RUN = 4;
const PREPARE_MAX_ATTEMPTS = 3;
const PREPARE_RETRY_AFTER_MIN = 30;

async function runPrepare(supabase: any, geminiKey: string): Promise<{ picked: number; ready: number; failed: number }> {
  const sinceIso = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
  const { data: heads, error } = await supabase
    .from('news_headlines')
    .select('id,source_name,source_url,title,importance_score,published_at')
    .eq('status', 'new')
    .is('hidden_reason', null)
    .is('duplicate_of', null)
    .gte('importance_score', 3)
    .gte('fetched_at', sinceIso)
    .order('importance_score', { ascending: false })
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(40);
  if (error) {
    console.error('[draft-news-article] הכנה מראש: קריאת כותרות נכשלה: ' + error.message);
    return { picked: 0, ready: 0, failed: 0 };
  }
  const list: any[] = heads || [];
  if (!list.length) return { picked: 0, ready: 0, failed: 0 };

  const cacheById = new Map<number, any>();
  {
    const { data } = await supabase
      .from('news_source_cache').select('headline_id,source_text,attempts,updated_at').in('headline_id', list.map((h) => h.id));
    for (const row of (data || [])) cacheById.set(row.headline_id, { ...row, hasText: !!row.source_text, source_text: undefined });
  }

  const todo = list.filter((h) => {
    const c = cacheById.get(h.id);
    if (!c) return true;
    if (c.hasText) return false;
    if ((c.attempts || 0) >= PREPARE_MAX_ATTEMPTS) return false;
    return Date.now() - new Date(c.updated_at).getTime() > PREPARE_RETRY_AFTER_MIN * 60 * 1000;
  }).slice(0, PREPARE_PER_RUN);

  let ready = 0, failed = 0;
  let googleBlocked = false;
  for (let i = 0; i < todo.length; i++) {
    const h = todo[i];
    try {
      const loc = await locateSource(supabase, h, geminiKey, { useCache: false, useGemini: false, allowGoogleDecode: !googleBlocked });
      // גוגל חסמה: בשאר הכותרות של הריצה הזו לא מנסים אותה שוב.
      if (loc.googleRateLimited) googleBlocked = true;
      if (loc.sourceText) ready++; else failed++;
    } catch (e) {
      failed++;
      console.error('[draft-news-article] הכנה מראש נכשלה לכותרת ' + h.id + ': ' + String(e));
    }
    if (i < todo.length - 1) await sleep(1200);
  }
  console.log('[draft-news-article] הכנה מראש: ' + todo.length + ' כותרות, ' + ready + ' מוכנות, ' + failed + ' נכשלו' +
    (googleBlocked ? ' (גוגל חסמה בריצה הזו)' : ''));
  return { picked: todo.length, ready, failed };
}

// ═══════════════════════════════════════════════════════════════════════════════
// נקודת הכניסה
// ═══════════════════════════════════════════════════════════════════════════════

// כתיבה שסומנה "נכתבת" לפני יותר מזה נחשבת תקועה, ומותר להתחיל אותה מחדש.
const WRITING_STALE_MS = 3 * 60 * 1000;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const supabase = createClient(supabaseUrl, serviceKey);

    let body: { headline_id?: number; background?: boolean; mode?: string; source_text?: string; source_text_confirmed?: boolean } = {};
    let bodyOk = true;
    try { body = await req.json(); } catch { bodyOk = false; }

    // ─── זיהוי: תזמון (סיסמה פנימית) או מנהל מחובר ───
    const cronHeader = req.headers.get('x-cron-secret') || '';
    let isCron = false;
    if (cronHeader) {
      const { data: cfg } = await supabase.from('news_pipeline_config').select('value').eq('key', 'cron_secret').maybeSingle();
      if (!cfg?.value || cfg.value !== cronHeader) {
        return jsonResponse({ error: 'סיסמת תזמון שגויה' }, 401);
      }
      isCron = true;
    } else {
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: userData, error: userErr } = await supabase.auth.getUser(token);
      if (userErr || !userData?.user || (userData.user.email || '').toLowerCase() !== 'speedometer177@gmail.com') {
        return jsonResponse({ error: 'לא מזוהה כמנהל מחובר' }, 401);
      }
    }
    if (!geminiKey) {
      return jsonResponse({ error: 'חסר מפתח GEMINI_API_KEY' }, 500);
    }
    const canBackground = typeof EdgeRuntime !== 'undefined' && !!EdgeRuntime?.waitUntil;

    // ─── מצב הכנה מראש ───
    if (isCron || body?.mode === 'prepare') {
      if (body?.mode !== 'prepare') {
        return jsonResponse({ error: 'התזמון רשאי להפעיל רק mode=prepare' }, 400);
      }
      const work = runPrepare(supabase, geminiKey)
        .catch((e) => { console.error('[draft-news-article] הכנה מראש נכשלה: ' + String(e)); return { picked: 0, ready: 0, failed: 0 }; });
      if (isCron && canBackground) {
        EdgeRuntime.waitUntil(work);
        return jsonResponse({ started: true, mode: 'prepare' }, 202);
      }
      return jsonResponse({ success: true, mode: 'prepare', ...(await work) });
    }

    if (!bodyOk) {
      return jsonResponse({ error: 'גוף הבקשה חייב להיות JSON עם headline_id' }, 400);
    }
    const headlineId = body?.headline_id;
    if (!headlineId) {
      return jsonResponse({ error: 'חסר headline_id' }, 400);
    }

    const { data: headline, error: hErr } = await supabase
      .from('news_headlines').select('*').eq('id', headlineId).single();
    if (hErr || !headline) {
      return jsonResponse({ error: 'הכותרת לא נמצאה: ' + (hErr?.message || '') }, 404);
    }

    // ─── SECURITY-FIX 2026-12-20: תקרה יומית לכתיבות (הגנה על עלות Gemini) ───
    // שימוש רגיל: עד ~9 ביום. התקרה 40 משאירה מרווח גדול ועוצרת הפעלה חוזרת אוטומטית או טוקן גנוב.
    const DAILY_DRAFT_CAP = 40;
    if (headline.status !== 'drafted') {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count: writes24h } = await supabase.from('news_headlines')
        .select('id', { count: 'exact', head: true }).gt('draft_started_at', since);
      const { count: drafts24h } = await supabase.from('news_drafts')
        .select('id', { count: 'exact', head: true }).gt('created_at', since);
      if (Math.max(writes24h ?? 0, drafts24h ?? 0) >= DAILY_DRAFT_CAP) {
        return jsonResponse({ error: 'הגעת לתקרה היומית של ' + DAILY_DRAFT_CAP + ' כתיבות ב-24 שעות. נסה שוב מחר.' }, 429);
      }
    }

    // ─── טקסט מקור שהמנהל הדביק ───
    if (body.source_text !== undefined && headline.status !== 'drafted') {
      const pasted = cleanPastedText(body.source_text);
      if (pasted.length < PASTE_MIN_CHARS) {
        return jsonResponse({ error: 'הטקסט שהודבק קצר מדי (' + pasted.length + ' תווים, צריך לפחות ' + PASTE_MIN_CHARS + '). העתיקו את הכתבה המלאה.' }, 422);
      }
      if (body.source_text_confirmed !== true && !pastedTextMatches(headline, pasted)) {
        return jsonResponse({ error: 'הטקסט שהודבק לא נראה קשור לכותרת הזו.', pasteMismatch: true }, 422);
      }
      const { data: prev } = await supabase
        .from('news_source_cache').select('resolved_url,attempts').eq('headline_id', headline.id).maybeSingle();
      const { error: pasteErr } = await supabase.from('news_source_cache').upsert({
        headline_id: headline.id,
        resolved_url: prev?.resolved_url ?? (String(headline.source_url || '').includes('news.google.com') ? null : headline.source_url),
        source_text: pasted.slice(0, PASTE_MAX_CHARS),
        via: 'הודבק ידנית',
        attempts: prev?.attempts || 0,
        last_error: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'headline_id' });
      if (pasteErr) return jsonResponse({ error: 'שמירת הטקסט שהודבק נכשלה: ' + pasteErr.message }, 500);
    }

    // ─── כתיבה ברקע ───
    if (body.background === true && canBackground) {
      // כבר נכתבה טיוטה (למשל לחיצה מלשונית ישנה שלא התרעננה) — לא כותבים שוב.
      if (headline.status === 'drafted') {
        return jsonResponse({ success: true, alreadyDrafted: true, headline_id: headlineId });
      }
      const startedMs = headline.draft_started_at ? new Date(headline.draft_started_at).getTime() : 0;
      if (headline.draft_status === 'writing' && Date.now() - startedMs < WRITING_STALE_MS) {
        return jsonResponse({ started: true, alreadyWriting: true, headline_id: headlineId }, 202);
      }
      const { error: markErr } = await supabase.from('news_headlines')
        .update({ draft_status: 'writing', draft_error: null, draft_started_at: new Date().toISOString() })
        .eq('id', headlineId);
      // אם הסימון נכשל (מבנה הנתונים של גרסה 2 חסר) — נופלים לכתיבה רגילה.
      if (!markErr) {
        await setStage(supabase, headlineId, 3, 'מתחיל');
        const work = (async () => {
          let outcome: DraftOutcome;
          try {
            outcome = await produceDraft(supabase, headline, geminiKey);
          } catch (e) {
            console.error('[draft-news-article] כתיבה ברקע — חריגה: ' + String(e));
            outcome = { ok: false, status: 500, payload: { error: 'שגיאה פנימית בכתיבה: ' + String(e).slice(0, 200) } };
          }
          await recordOutcome(supabase, headlineId, outcome);
          if (outcome.ok) await triggerVerify(supabase, outcome.draft.id);
        })();
        EdgeRuntime.waitUntil(work);
        return jsonResponse({ started: true, headline_id: headlineId }, 202);
      }
      console.log('[draft-news-article] סימון "נכתבת" נכשל (' + markErr.message + ') — כתיבה רגילה');
    }

    // ─── כתיבה רגילה (מחכים לתשובה) ───
    const outcome = await produceDraft(supabase, headline, geminiKey);
    await recordOutcome(supabase, headlineId, outcome);
    if (!outcome.ok) return jsonResponse(outcome.payload, outcome.status);
    await triggerVerify(supabase, outcome.draft.id);
    return jsonResponse({ success: true, draft: outcome.draft, debug: outcome.debug });
  } catch (e) {
    return jsonResponse({ error: String(e) }, 500);
  }
});
