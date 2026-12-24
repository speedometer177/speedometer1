// SECURITY-FIX: 2026-12-20-admin (רק המנהל speedometer177@gmail.com, לא כל משתמש מחובר)
// supabase/functions/verify-draft-article/index.ts
// SPEEDOMETER-BUILD: 2026-11-12v
// (חותמת גרסה — משמשת לאימות עם findstr שהודבק הקובץ הנכון ולא גרסה ישנה)
//
// בודקת טיוטת כתבה (news_drafts) לפני פרסום. שלוש שכבות:
//   1. בדיקות קבועות, בלי AI: ניסוחים אסורים, פסקת "אולי לא ידעתם", אורך.
//   2. בדיקת עובדות מול כתבת המקור, דרך Gemini.
//   3. הצעות תיקון לשדות עם בעיה (לא מוחלות אוטומטית — אתה מאשר).
//
// ═══════════════════════════════════════════════════════════════════════════════
// גרסה 2 — 12.11.2026. דורשת את news-v2-3-verify.sql (להריץ לפני הפריסה).
// ═══════════════════════════════════════════════════════════════════════════════
// מה היה שבור: הבדיקה נכשלה שוב ושוב עם "תשובת בדיקת העובדות (דפדוף) לא
// הייתה JSON תקני". שלוש סיבות, כולן תוקנו כבר בעבר ב-draft-news-article
// ולא הועברו לכאן:
//   א. מגבלת פלט של 2,048 טוקנים על מודל שחושב לפני שהוא עונה — החשיבה
//      אכלה את המגבלה והתשובה נקטעה באמצע. עכשיו: thinkingLevel LOW ו-8,192.
//   ב. הקוד לקח את החלק הראשון בתשובה שיש בו טקסט — ולפעמים זה היה חלק
//      ה"מחשבה" של המודל, לא התשובה. עכשיו מדלגים על חלקי מחשבה.
//   ג. JSON.parse ישיר נכשל על סוגר עודף או טקסט נלווה. עכשיו: חילוץ לפי
//      תוכן, בכל מקום בתשובה, וניסיון חוזר אחד לפני שמוותרים.
//
// ומה השתנה בדרך העבודה:
//   • טקסט המקור נלקח קודם מהמטמון (news_source_cache), שם שמרה אותו
//     draft-news-article כשכתבה את הטיוטה. זה בדיוק הטקסט שממנו נכתבה
//     הכתבה, והוא לא תלוי בשום אתר ברגע הבדיקה. אחרת — שליפה מהאתר.
//     רק אם שתיהן נכשלו — Gemini קוראת את הקישור בעצמה (כמו קודם).
//   • התוצאה נשמרת בטיוטה עצמה (verification), כך שהיא לא נעלמת ברענון
//     הדף, ו"טען לעריכה ופרסום" יודע אם הכתבה עברה.
//   • כתיבה ברקע: { draftId, background: true } עונה מיד וממשיכה לבדוק.
//     draft-news-article קוראת לזה אוטומטית אחרי כל טיוטה חדשה (עם סיסמת
//     התזמון הפנימית), כך שכל כתבה נבדקת בלי ללחוץ על כלום.
//   • הצעות התיקון רצות במקביל ולא אחת אחרי השנייה.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';

declare const EdgeRuntime: any;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const GEMINI_FLASH = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=';
const GEMINI_LITE = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=';

const VALID_FIELDS = ['headline', 'subheadline', 'body', 'flash_headline', 'flash_body'];

// ═══ רשימת ניסוחים אסורים — זהה לרשימה שמוגדרת ל-draft-news-article ═══
const BANNED_PHRASES = [
  'עולם הרכב', 'אין ספק ש', 'מהפכני', 'חוד החנית', 'פורץ דרך',
  'משנה משחק', 'טכנולוגיה מתקדמת', 'חוויית נהיגה ייחודית', 'בסופו של דבר',
];

const FIELD_LABELS: Record<string, string> = {
  headline: 'כותרת',
  subheadline: 'כותרת משנה',
  body: 'גוף הכתבה',
  flash_headline: 'כותרת מבזק',
  flash_body: 'גוף מבזק',
};

type Issue = { category: string; field: string | null; text: string };

type VerifyResult = {
  ok: boolean;
  blockingIssues: Issue[];
  warnings: Issue[];
  fieldSuggestions: Record<string, string>;
  sourceAccessible: boolean;
  sourceVia: string;
  factCheckNote: string;
  checkedAt: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function countWords(text: string): number {
  return (text.match(/\S+/g) || []).length;
}

// \b לא עובד על עברית ב-JS regex, לכן מפרקים לטוקנים ידנית.
function containsStandaloneWord(text: string, word: string): boolean {
  const tokens = text.split(/[\s.,;:!?()"'״׳\-]+/);
  return tokens.includes(word);
}

function checkBannedPhrases(fields: Record<string, string>): { field: string; phrase: string }[] {
  const hits: { field: string; phrase: string }[] = [];
  for (const [field, text] of Object.entries(fields)) {
    if (!text) continue;
    for (const phrase of BANNED_PHRASES) {
      if (text.includes(phrase)) hits.push({ field, phrase });
    }
    if (text.includes('—')) hits.push({ field, phrase: 'מקף ארוך (—)' });
    if (containsStandaloneWord(text, 'מאוד')) hits.push({ field, phrase: 'המילה "מאוד"' });
  }
  return hits;
}

function hostOf(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

function isCreditDepleted(status: number, errBody: string): boolean {
  if (status === 402) return true;
  const b = (errBody || '').toLowerCase();
  return b.includes('prepayment credits') || b.includes('credits are depleted');
}

function extractRetryDelayMs(errBody: string): number | null {
  const m = errBody.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (!m) return null;
  const seconds = Number(m[1]);
  return isNaN(seconds) ? null : seconds * 1000;
}

// ═══════════════════════════════════════════════════════════════════════════════
// שליפת טקסט המקור מהאתר (גיבוי, כשאין במטמון)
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

async function fetchSourceText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      console.log('[verify-draft-article] שליפה מהאתר: HTTP ' + res.status);
      try { await res.body?.cancel(); } catch { /* לא חשוב */ }
      return null;
    }
    const html = (await res.text())
      .slice(0, 1_500_000)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ');
    // גוף הכתבה: תגית <article> הארוכה ביותר. בלעדיה — כל הדף בלי תפריטים.
    let text = '';
    for (const block of (html.match(/<article\b[\s\S]*?<\/article>/gi) || [])) {
      const t = stripTags(block);
      if (t.length > text.length) text = t;
    }
    if (text.length < 600) {
      text = stripTags(html
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<header[\s\S]*?<\/header>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' '));
    }
    return text.length >= 200 ? text.slice(0, 10000) : null;
  } catch (e) {
    console.log('[verify-draft-article] שליפה מהאתר נכשלה: ' + String(e));
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Gemini
// ═══════════════════════════════════════════════════════════════════════════════

type GeminiResult = { text: string | null; urlMeta?: any; groundingMeta?: any; creditDepleted?: boolean; error?: string };

// התשובה הסופית בלבד — מדלגים על חלקי ה"מחשבה" של המודל.
function extractFinalText(data: any): string | null {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const finals = parts.filter((p: any) => typeof p.text === 'string' && !p.thought).map((p: any) => p.text);
  return finals.length ? finals.join('') : null;
}

async function callGeminiRaw(url: string, body: any, label: string): Promise<GeminiResult> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.error('[verify-draft-article] ' + label + ': HTTP ' + res.status + ' — ' + errText.slice(0, 300));
        if (isCreditDepleted(res.status, errText)) return { text: null, creditDepleted: true, error: 'נגמר הקרדיט בחשבון Gemini' };
        if (res.status === 429 && attempt < 3) {
          await sleep(extractRetryDelayMs(errText) ?? 2000 * attempt);
          continue;
        }
        if (res.status >= 500 && attempt < 3) {
          await sleep(1500 * attempt);
          continue;
        }
        return { text: null, error: 'Gemini החזירה HTTP ' + res.status };
      }
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const text = extractFinalText(data);
      if (cand?.finishReason === 'MAX_TOKENS') {
        console.error('[verify-draft-article] ' + label + ': התשובה נקטעה (MAX_TOKENS)');
      }
      return {
        text,
        urlMeta: cand?.urlContextMetadata ?? cand?.url_context_metadata,
        groundingMeta: cand?.groundingMetadata ?? cand?.grounding_metadata,
      };
    } catch (e) {
      console.error('[verify-draft-article] ' + label + ' חריגה: ' + String(e));
      if (attempt < 3) { await sleep(1500 * attempt); continue; }
      return { text: null, error: String(e).slice(0, 160) };
    }
  }
  return { text: null, error: 'Gemini לא הגיבה' };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1].trim() : trimmed;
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
    try { out.push(JSON.parse(text.slice(start, end + 1))); } catch { /* ממשיכים */ }
    i = end + 1;
  }
  return out;
}

// מחלץ את רשימת הטענות מכל צורה סבירה של תשובה. null = לא נמצאה תשובה תקינה.
function extractClaims(raw: string | null): any[] | null {
  if (!raw) return null;
  const text = stripJsonFences(raw);
  const pick = (v: any): any[] | null => {
    if (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.unsupported_claims)) return v.unsupported_claims;
    if (Array.isArray(v) && v.every((x) => x && typeof x === 'object' && 'claim' in x)) return v;
    return null;
  };
  try {
    const found = pick(JSON.parse(text));
    if (found) return found;
  } catch { /* ממשיכים לחילוץ העמיד */ }
  for (const obj of balancedObjects(text)) {
    const found = pick(obj);
    if (found) return found;
  }
  return null;
}

function buildFactCheckPrompt(sourceSection: string, fields: Record<string, string>): string {
  return (
    'אתה עורך עובדתי (fact-checker) קפדן של אתר חדשות רכב. המשימה שלך: לאתר כל פרט עובדתי קונקרטי בטיוטה ' +
    '(מספרים — כוח סוסים, מומנט, קיבולת סוללה, טווח נסיעה, זמן תאוצה, מידות, מחיר; תאריכים; שמות אנשים או ' +
    'ציטוטים; שמות יבואן/יצרן/חברה/מותג; דירוגי בטיחות; שמות דגמים מתחרים) שאינו נתמך בבירור במקור — כלומר נראה מומצא, ' +
    'מוערך, או מבוסס על ידע כללי ולא על המקור הספציפי הזה.\n\n' +
    'חריג חשוב: אם בגוף הטיוטה יש פסקה מודגשת שמתחילה ב-"אולי לא ידעתם" — זו פסקת טריוויה מותרת שמכילה עובדה ' +
    'כללית ידועה שלא חייבת להופיע במקור. אל תדווח על טענות שמופיעות רק בתוך הפסקה הזו.\n\n' +
    'אל תדווח על ניסוח, סגנון או סדר — רק על עובדות שאינן במקור. עובדה שמופיעה במקור במילים אחרות היא נתמכת.\n\n' +
    'החזר JSON תקני בלבד, במבנה {"unsupported_claims":[{"claim":"הטענה המדויקת כפי שמופיעה בטיוטה",' +
    '"field":"headline|subheadline|body|flash_headline|flash_body","reason":"למה היא נראית לא נתמכת"}]}. ' +
    'אם לא נמצא כלום — מערך ריק. בלי טקסט נוסף מסביב.\n\n' +
    sourceSection + '\n\n' +
    '=== הטיוטה ===\n' +
    'כותרת: ' + fields.headline + '\n' +
    'כותרת משנה: ' + fields.subheadline + '\n' +
    'גוף: ' + fields.body + '\n' +
    'מבזק: ' + fields.flash_headline + ' | ' + fields.flash_body
  );
}

// בדיקת עובדות מול טקסט מקור שכבר בידינו. ניסיון חוזר אחד אם התשובה לא נקראה.
async function factCheckWithText(sourceText: string, fields: Record<string, string>, geminiKey: string): Promise<{ claims: any[] | null; creditDepleted?: boolean; error?: string }> {
  const prompt = buildFactCheckPrompt('=== טקסט המקור ===\n' + sourceText, fields);
  let lastError: string | undefined;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await callGeminiRaw(GEMINI_FLASH + geminiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json', maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: 'LOW' } },
    }, 'בדיקת עובדות (טקסט)');
    if (r.creditDepleted) return { claims: null, creditDepleted: true, error: r.error };
    const claims = extractClaims(r.text);
    if (claims) return { claims };
    lastError = r.error || 'התשובה לא נקראה';
    console.error('[verify-draft-article] בדיקת עובדות (טקסט): תשובה לא תקינה, ניסיון ' + attempt + '. התחלה: ' + (r.text || '').slice(0, 200));
  }
  return { claims: null, error: lastError };
}

// בדיקת עובדות כשאין טקסט ביד: Gemini קוראת את הקישור בעצמה.
async function factCheckWithBrowsing(url: string, fields: Record<string, string>, geminiKey: string): Promise<{ claims: any[] | null; grounded: boolean; creditDepleted?: boolean; error?: string }> {
  const prompt = buildFactCheckPrompt(
    'יש לך גישה לכלי דפדוף — גש בפועל לקישור המקור הבא וקרא את הכתבה המלאה שם. ' +
    'אם לא הצלחת לקרוא את הכתבה עצמה, החזר {"unsupported_claims":[],"source_unreadable":true}:\n' + url,
    fields,
  );
  const host = hostOf(url);
  let lastError: string | undefined;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await callGeminiRaw(GEMINI_FLASH + geminiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      tools: [{ url_context: {} }, { google_search: {} }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json', maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: 'LOW' } },
    }, 'בדיקת עובדות (דפדוף)');
    if (r.creditDepleted) return { claims: null, grounded: false, creditDepleted: true, error: r.error };
    const meta = JSON.stringify(r.urlMeta || '') + JSON.stringify(r.groundingMeta || '');
    const grounded = meta.includes('SUCCESS') || (!!host && meta.toLowerCase().includes(host));
    const unreadable = !!r.text && /"source_unreadable"\s*:\s*true/.test(r.text);
    const claims = extractClaims(r.text);
    if (claims && grounded && !unreadable) return { claims, grounded: true };
    if (claims && (!grounded || unreadable)) return { claims: null, grounded: false, error: 'Gemini לא הצליחה לקרוא את כתבת המקור' };
    lastError = r.error || 'התשובה לא נקראה';
    console.error('[verify-draft-article] בדיקת עובדות (דפדוף): תשובה לא תקינה, ניסיון ' + attempt + '. התחלה: ' + (r.text || '').slice(0, 200));
  }
  return { claims: null, grounded: false, error: lastError };
}

// הצעת תיקון לשדה בודד. לא מוחלת אוטומטית — רק מוצעת.
async function suggestFieldFix(
  field: string, originalText: string, issuesForField: Issue[], sourceText: string | null, geminiKey: string,
): Promise<string | null> {
  const issuesList = issuesForField.map((i) => '- ' + i.text).join('\n');
  const prompt =
    'אתה עורך של אתר חדשות רכב בעברית, מתקן טיוטת כתבה כדי שתעמוד בדרישות האתר. ' +
    'קיבלת את הטקסט הנוכחי של השדה "' + (FIELD_LABELS[field] || field) + '", ורשימת בעיות קונקרטיות שנמצאו בו בלבד.\n\n' +
    'כתוב מחדש רק את השדה הזה כך שכל הבעיות ברשימה ייפתרו, תוך שינוי מינימלי בשאר הטקסט. כללים מחייבים:\n' +
    '- אם הבעיה היא ניסוח אסור (כמו "מהפכני", מקף ארוך —, המילה "מאוד" וכו\') — נסח מחדש בלעדיו.\n' +
    '- אם הבעיה היא טענה עובדתית לא נתמכת במקור — הסר את הפרט הספציפי הזה (המספר/התאריך/השם) או נסח כללית בלעדיו. ' +
    'אסור בהחלט להמציא פרט חלופי (מספר/תאריך/שם) במקומו.\n' +
    '- אם הבעיה היא חוסר בפסקת "אולי לא ידעתם?" — הוסף בסוף הטקסט פסקה כזו, מודגשת (עטופה ב-**...**), כ-50 מילה, ' +
    'המבוססת על עובדת רקע כללית ומבוססת היטב (לא מהמצאה, לא ניחוש) הקשורה לנושא הכתבה.\n' +
    '- שמור על אורך דומה לטקסט המקורי, טון עיתונאי טבעי בעברית, בלי לחזור על שגיאות שלא ברשימה.\n' +
    '- החזר אך ורק את הטקסט המתוקן של השדה עצמו — בלי כותרות, בלי markdown fences, בלי הסברים נלווים.\n\n' +
    (sourceText ? '=== טקסט המקור (לוודא שלא מתווספת עובדה לא נתמכת) ===\n' + sourceText.slice(0, 5000) + '\n\n' : '') +
    '=== הטקסט הנוכחי של השדה ===\n' + originalText + '\n\n' +
    '=== הבעיות שיש לתקן ===\n' + issuesList;

  const r = await callGeminiRaw(GEMINI_LITE + geminiKey, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 6000 },
  }, 'הצעת תיקון ל-' + field);
  if (!r.text) return null;
  let cleaned = stripJsonFences(r.text).trim();
  if (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length > 1) cleaned = cleaned.slice(1, -1);
  return cleaned || null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// הבדיקה המלאה
// ═══════════════════════════════════════════════════════════════════════════════

async function runVerification(supabase: any, draft: any, geminiKey: string | undefined): Promise<VerifyResult> {
  const blockingIssues: Issue[] = [];
  const warnings: Issue[] = [];

  // ═══ 1. בדיקות קבועות ═══
  const fields: Record<string, string> = {
    headline: draft.headline || '',
    subheadline: draft.subheadline || '',
    body: draft.body || '',
    flash_headline: draft.flash_headline || '',
    flash_body: draft.flash_body || '',
  };

  for (const hit of checkBannedPhrases(fields)) {
    blockingIssues.push({ category: 'ניסוח אסור', field: hit.field, text: `נמצא ניסוח "${hit.phrase}" בשדה ${FIELD_LABELS[hit.field] || hit.field}` });
  }
  if (!fields.body.includes('אולי לא ידעתם')) {
    blockingIssues.push({ category: 'מבנה חסר', field: 'body', text: 'לא נמצאה פסקת "אולי לא ידעתם?" בסוף הכתבה' });
  }
  const bodyWords = countWords(fields.body);
  if (bodyWords < 220 || bodyWords > 480) {
    warnings.push({ category: 'אורך', field: 'body', text: `גוף הכתבה כולל ${bodyWords} מילים (יעד: כ-270-350 + כ-50 לטריוויה)` });
  }
  const headlineWords = countWords(fields.headline);
  if (headlineWords > 12) {
    warnings.push({ category: 'אורך', field: 'headline', text: `הכותרת כוללת ${headlineWords} מילים (יעד: עד 10)` });
  }
  const flashBodyWords = countWords(fields.flash_body);
  if (flashBodyWords < 50 || flashBodyWords > 110) {
    warnings.push({ category: 'אורך', field: 'flash_body', text: `"חדשות בקצרה" כוללת ${flashBodyWords} מילים (יעד: 65-85)` });
  }
  if ((draft.meta_description || '').length > 170) {
    warnings.push({ category: 'אורך', field: null, text: `meta_description ארוך מ-155 תווים (${(draft.meta_description || '').length})` });
  }

  // ═══ 2. בדיקת עובדות מול המקור ═══
  let sourceAccessible = false;
  let sourceText: string | null = null;
  let sourceVia = '';
  let factCheckNote = '';
  const sourceUrl: string = draft.source_url || '';
  const isGoogleNews = sourceUrl.includes('news.google.com');

  if (!sourceUrl && !draft.headline_id) {
    blockingIssues.push({ category: 'אין מקור', field: null, text: 'לטיוטה הזו אין קישור למקור, ולכן אי אפשר לאמת אותה מולו. בדוק ידנית.' });
  } else if (!geminiKey) {
    blockingIssues.push({ category: 'בדיקה לא זמינה', field: null, text: 'מפתח Gemini לא מוגדר, ולכן לא בוצעה בדיקת עובדות. בדוק ידנית.' });
  } else {
    // א. המטמון: הטקסט שממנו נכתבה הכתבה.
    if (draft.headline_id) {
      const { data: cached, error } = await supabase
        .from('news_source_cache').select('source_text').eq('headline_id', draft.headline_id).maybeSingle();
      if (error) console.log('[verify-draft-article] קריאת המטמון נכשלה: ' + error.message);
      if (cached?.source_text && cached.source_text.length >= 200) {
        sourceText = cached.source_text;
        sourceVia = 'הטקסט שממנו נכתבה הכתבה';
      }
    }
    // ב. שליפה מהאתר.
    if (!sourceText && sourceUrl && !isGoogleNews) {
      sourceText = await fetchSourceText(sourceUrl);
      if (sourceText) sourceVia = 'שליפה מאתר המקור';
    }

    let claims: any[] | null = null;
    let creditDepleted = false;
    let failReason = '';

    if (sourceText) {
      console.log('[verify-draft-article] טיוטה ' + draft.id + ': בודק מול ' + sourceVia + ' (' + sourceText.length + ' תווים)');
      const r = await factCheckWithText(sourceText, fields, geminiKey);
      claims = r.claims;
      creditDepleted = !!r.creditDepleted;
      if (claims) sourceAccessible = true;
      else failReason = r.error || '';
    }
    // ג. Gemini קוראת את הקישור בעצמה — רק אם אין טקסט, או שהבדיקה מולו נכשלה.
    if (!claims && !creditDepleted && sourceUrl) {
      console.log('[verify-draft-article] טיוטה ' + draft.id + ': בודק דרך דפדוף של Gemini');
      const r = await factCheckWithBrowsing(sourceUrl, fields, geminiKey);
      creditDepleted = !!r.creditDepleted;
      if (r.claims) {
        claims = r.claims;
        sourceAccessible = true;
        sourceVia = 'קריאת הקישור על ידי Gemini';
      } else {
        failReason = r.error || failReason;
      }
    }

    if (creditDepleted) {
      blockingIssues.push({ category: 'בדיקה לא זמינה', field: null, text: 'נגמר הקרדיט בחשבון Gemini, ולכן בדיקת העובדות לא בוצעה. אחרי טעינת קרדיט לחץ שוב "בדוק תקינות".' });
    } else if (!claims) {
      blockingIssues.push({
        category: 'בדיקת עובדות לא הושלמה',
        field: null,
        text: (sourceText || sourceAccessible
          ? 'Gemini לא החזירה תשובה שאפשר לקרוא'
          : 'לא הצלחנו לקרוא את כתבת המקור') +
          (failReason ? ' (' + failReason + ')' : '') + '. לחץ שוב "בדוק תקינות", או בדוק ידנית מול ' + (sourceUrl || 'המקור') + '.',
      });
    } else if (claims.length === 0) {
      factCheckNote = 'לא נמצאו טענות עובדתיות שאינן נתמכות במקור.';
    } else {
      for (const c of claims) {
        const field = VALID_FIELDS.includes(c?.field) ? c.field : 'body';
        blockingIssues.push({
          category: 'טענה לא מאומתת',
          field,
          text: `[${FIELD_LABELS[field]}] "${String(c?.claim || '').slice(0, 300)}" — ${String(c?.reason || 'לא נתמך במקור').slice(0, 300)}`,
        });
      }
    }
  }

  // ═══ 3. הצעות תיקון, במקביל ═══
  const fieldSuggestions: Record<string, string> = {};
  if (geminiKey) {
    const fieldsNeedingFix = Array.from(new Set(blockingIssues.filter((i) => i.field).map((i) => i.field as string)));
    await Promise.all(fieldsNeedingFix.map(async (field) => {
      try {
        const s = await suggestFieldFix(field, fields[field] || '', blockingIssues.filter((i) => i.field === field), sourceText, geminiKey);
        if (s) fieldSuggestions[field] = s;
      } catch { /* הצעת תיקון היא נוחות בלבד */ }
    }));
  }

  const result: VerifyResult = {
    ok: blockingIssues.length === 0,
    blockingIssues,
    warnings,
    fieldSuggestions,
    sourceAccessible,
    sourceVia,
    factCheckNote,
    checkedAt: new Date().toISOString(),
  };
  console.log('[verify-draft-article] טיוטה ' + draft.id + ': ' + (result.ok ? 'עברה' : blockingIssues.length + ' בעיות') +
    (sourceVia ? ' (' + sourceVia + ')' : ''));
  return result;
}

// שומר את התוצאה בטיוטה. אם עמודות גרסה 2 חסרות — נכשל בשקט (התוצאה
// עדיין חוזרת לפאנל בתשובה הרגילה).
async function saveResult(supabase: any, draftId: number, status: 'done' | 'failed', result: VerifyResult | null) {
  const { error } = await supabase.from('news_drafts').update({
    verify_status: status,
    verification: result,
    verified_at: new Date().toISOString(),
  }).eq('id', draftId);
  if (error) console.log('[verify-draft-article] שמירת התוצאה נכשלה: ' + error.message);
}

function failedResult(message: string): VerifyResult {
  return {
    ok: false,
    blockingIssues: [{ category: 'שגיאה בבדיקה', field: null, text: message }],
    warnings: [], fieldSuggestions: {}, sourceAccessible: false, sourceVia: '', factCheckNote: '',
    checkedAt: new Date().toISOString(),
  };
}

async function verifyAndSave(supabase: any, draft: any, geminiKey: string | undefined): Promise<VerifyResult> {
  try {
    const result = await runVerification(supabase, draft, geminiKey);
    await saveResult(supabase, draft.id, 'done', result);
    return result;
  } catch (e) {
    console.error('[verify-draft-article] חריגה בבדיקת טיוטה ' + draft.id + ': ' + String(e));
    const result = failedResult('הבדיקה נכשלה בגלל שגיאה פנימית: ' + String(e).slice(0, 200) + '. לחץ שוב "בדוק תקינות".');
    await saveResult(supabase, draft.id, 'failed', result);
    return result;
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// בדיקה שסומנה "נבדקת" לפני יותר מזה נחשבת תקועה, ומותר להתחיל אותה מחדש.
const CHECKING_STALE_MS = 3 * 60 * 1000;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const supabase = createClient(supabaseUrl, serviceKey);

    // ─── זיהוי: קריאה פנימית מ-draft-news-article (סיסמת התזמון) או מנהל מחובר ───
    const cronHeader = req.headers.get('x-cron-secret') || '';
    if (cronHeader) {
      const { data: cfg } = await supabase.from('news_pipeline_config').select('value').eq('key', 'cron_secret').maybeSingle();
      if (!cfg?.value || cfg.value !== cronHeader) return jsonResponse({ error: 'סיסמה פנימית שגויה' }, 401);
    } else {
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: userData, error: userErr } = await supabase.auth.getUser(token);
      if (userErr || !userData?.user || (userData.user.email || '').toLowerCase() !== 'speedometer177@gmail.com') return jsonResponse({ error: 'לא מזוהה כמנהל מחובר' }, 401);
    }

    let body: any = {};
    try { body = await req.json(); } catch { /* נטפל למטה */ }
    const draftId = body?.draftId;
    if (!draftId) return jsonResponse({ error: 'חסר draftId' }, 400);

    const { data: draft, error: draftErr } = await supabase.from('news_drafts').select('*').eq('id', draftId).single();
    if (draftErr || !draft) return jsonResponse({ error: 'הטיוטה לא נמצאה' }, 404);

    // ─── בדיקה ברקע ───
    const canBackground = typeof EdgeRuntime !== 'undefined' && !!EdgeRuntime?.waitUntil;
    if (body.background === true && canBackground) {
      const startedMs = draft.verify_started_at ? new Date(draft.verify_started_at).getTime() : 0;
      if (draft.verify_status === 'checking' && Date.now() - startedMs < CHECKING_STALE_MS) {
        return jsonResponse({ started: true, alreadyChecking: true, draftId }, 202);
      }
      const { error: markErr } = await supabase.from('news_drafts')
        .update({ verify_status: 'checking', verify_started_at: new Date().toISOString() })
        .eq('id', draftId);
      // אם הסימון נכשל (מבנה הנתונים חסר) — נופלים לבדיקה רגילה.
      if (!markErr) {
        EdgeRuntime.waitUntil(verifyAndSave(supabase, draft, geminiKey));
        return jsonResponse({ started: true, draftId }, 202);
      }
      console.log('[verify-draft-article] סימון "נבדקת" נכשל (' + markErr.message + ') — בדיקה רגילה');
    }

    // ─── בדיקה רגילה (מחכים לתשובה) ───
    const result = await verifyAndSave(supabase, draft, geminiKey);
    return jsonResponse(result);
  } catch (e) {
    return jsonResponse({ error: String(e) }, 500);
  }
});
