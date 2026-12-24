// SECURITY-FIX: 2026-12-20-admin (רק המנהל speedometer177@gmail.com, לא כל משתמש מחובר)
// supabase/functions/fetch-car-news/index.ts
// SPEEDOMETER-BUILD: 2026-12-10h
//
// ─── 10.12.2026 לילה (CARTUBE_1210) — קארטיוב תמיד מוצג ───
//   1. קארטיוב נקרא ישר מעמוד "כל החדשות" שלו (listUrl), לא מפיד. העמוד מציג את
//      20 הכתבות האחרונות, וכל אחת עם שעת פרסום מדויקת (<time datetime>). זה
//      המקור הכי אמין שיש: אותו עמוד שהקוראים של האתר רואים. רק אם העמוד לא נטען
//      או שהמבנה שלו השתנה — נופלים לפידים, לסריקת דף הבית, ואז לחיפוש.
//   2. כותרת של קארטיוב (ALWAYS_VISIBLE) אף פעם לא מוסתרת: לא כ"לא רכב", לא
//      כ"תאונה", ולא כ"כפילות" של ידיעה ממקור אחר. מקורות אחרים כן יכולים
//      להיות כפילות שלה.
//
// ─── 10.12.2026 ערב (QUIET_1210) ───
//   פיד שעונה, אבל אין בו אף כתבה מ-4 הימים האחרונים, כבר לא "נתקע" כתקין:
//   המערכת מנסה את שאר הפידים של אותו אתר ואת סריקת דף הבית, ובוחרת את הדרך
//   שבאמת מביאה כתבות טריות. בלי מנוע חיפוש ובלי לשנות מקור שעובד: אם אף דרך
//   לא מביאה משהו חדש — נשארים עם הפיד הקיים. זה מה שהשאיר את קארטיוב בלי כותרות
//   מ-12.11: הפיד שלו מחזיר כתבות בנות 4-10 ימים, ולכן גם בדיקת "פיד מת" לא תפסה.
//
// ─── 10.12.2026 (FAST_1210) ───
//   1. רענון מהיר: אתרי הרכב הישראליים (Ynet רכב, וואלה, גלובס, מעריב, אוטו, קארטיוב)
//      נבדקים כל 20 דקות במצב "fast", בנוסף לריצה המלאה כל 3 שעות. עד היום כתבה
//      של Ynet חיכתה עד 3 שעות. Gemini מופעל רק כשנכנסה כותרת חדשה.
//   2. פיד "מת": פיד שכל הכתבות בו ישנות מ-STALE_FEED_DAYS נחשב תקלה, ולא הצלחה.
//      מ-12.11 קארטיוב קרא פיד שמחזיר רק עמוד ישן, נרשם "תקין" ולא הביא אף כותרת,
//      כי המערכת אף פעם לא עברה לדרך אחרת. עכשיו הוא עובר לפיד מדור החדשות,
//      לסריקת דף הבית, ורק אחר כך לחיפוש.
//   3. Geektime מוצג במלואו (SHOW_ALL), בלי סינון "לא רכב" — לבקשת העורך.
// REMOVED_1129: הוסרו המקורות 'גיר' ו-'Carzone' — נכשלו בכל ריצה (אין פיד, וגם החיפוש לא מוצא תוצאות).
// (חותמת גרסה — משמשת לאימות עם findstr שהודבק הקובץ הנכון ולא גרסה ישנה)
//
// ─── 29.11.2026 — חיסכון בעלות Gemini (SAVE_1129), בלי לגעת באיכות הניתוח ───
//   1. ריצת רקע כל 3 שעות (07:00-22:00) במקום כל 10 דקות: כל ריצה מרעננת את כל המקורות ומנתחת
//      את כל מה שהצטבר, כדי ששום כותרת לא תיפול בין ריצות. התזמון עצמו מוגדר ב-cron (SQL נפרד).
//   2. רשימת ההשוואה לכפילויות כוללת רק כותרות קיימות שחולקות לפחות מילה אחת עם הכותרות החדשות.
//      הקוד ממילא דוחה הצעת כפילות בלי מילה משותפת (plausibleDuplicate), כך שזה לא משנה שום תוצאה.
//   3. כותרת מאתר חדשות ישראלי כללי בלי שום מילה שקשורה לרכב — מסומנת "לא רכב" בלי לשלוח ל-Gemini.
//
// אוסף כותרות רכב ממקורות ישראליים ועולמיים, מנתח אותן ושומר ב-news_headlines.
//
// ═══════════════════════════════════════════════════════════════════════════════
// גרסה 2 — 10.11.2026. דורשת את news-v2-1-schema.sql (להריץ לפני הפריסה).
// ═══════════════════════════════════════════════════════════════════════════════
// שני מצבי הפעלה:
//   • ידני  — כפתור "רענן" בפאנל (מנהל מחובר). מרענן את כל המקורות, אבל מדלג
//             על מקורות חיפוש שכבר עודכנו ברקע ב-20 הדקות האחרונות.
//   • רקע   — תזמון כל 10 דקות (news-v2-2-cron.sql). בכל ריצה מתרעננים רק
//             המקורות שלא עודכנו הכי הרבה זמן: עד 9 ישירים ועד 5 דרך חיפוש.
//
// ─── 16.11.2026 — שני מנועי חיפוש במקום אחד ───
// הרקע: מ-15.11 בלילה Google News מחזיר HTTP 503 לכל בקשה מהשרת הזה, ו-35
// מקורות (כל אתרי החדשות הכלליים) הפסיקו להביא כותרות. מה שהשתנה:
//   1. כל מקור חיפוש מנסה קודם את Bing News ורק אחריו את Google News. אותה
//      שאילתה בדיוק ("site:האתר רכב"). יתרון נוסף של Bing: הקישור שלו מכיל
//      את כתובת הכתבה האמיתית, ולכן כתיבת הכתבה לא צריכה יותר לפענח קישור
//      מוצפן של גוגל (מה שנכשל ב-10.11).
//   2. מנוע שחוסם אותנו (429/503/403 או אין תשובה, פעמיים באותה ריצה) נכנס
//      להשהיה של שעה ולא מקבל בקשות בכלל. ההשהיה נשמרת בין ריצות
//      (news_pipeline_config, מפתח search_cooldown), כך שלא ממשיכים להפציץ
//      מנוע חסום — מה שרק מאריך את החסימה.
//   3. מעריב עבר לפיד הרכב הישיר של האתר (היה דרך Google News).
//   4. (גרסה feeds, אותו יום) שכבה שלישית בלי מנוע חיפוש בכלל: הפיד הכללי של
//      האתר עצמו, מסונן אצלנו לפי מילות רכב. לרוטר ול-TechTime זו הדרך
//      הראשונה (Bing לא מכסה אותם); לסרוגים, ערוץ 7 ו-Jerusalem Post זה גיבוי
//      כששני מנועי החיפוש נכשלים. מה שעובר את הסינון עדיין נבדק ב-Gemini.
//   5. חדשות 13 וערוץ 14 מחפשים בדומיינים שבהם הכתבות שלהם באמת נמצאות
//      (13tv.co.il, c14.co.il). Autoblog עבר לפיד ישיר שעובד.
//   6. Actualic הוסר: האתר לא עונה בכלל, והמקור לא הביא כותרת מעולם.
//      שורת מצב של מקור שכבר לא ברשימה נמחקת, כדי שלא יוצג "בתקלה" לנצח.
//   7. פיד שמקודד ב-windows-1255 (אתרים ישראליים ותיקים) מפוענח נכון.
// אין שינוי במבנה הנתונים ואין SQL להריץ.
//
// מה היה חדש בגרסה 2 (10.11):
//   1. רק כותרת חדשה עוברת דרך Gemini. כותרת מנותחת פעם אחת בלבד.
//   2. סינון רלוונטיות: Gemini מסמנת אם זו באמת ידיעת רכב. ידיעה שאינה רכב
//      (פיגוע, רכילות, הייטק) נשמרת מוסתרת — לא נמחקת, כדי שלא תנותח שוב.
//   3. איחוד כפילויות: אותה ידיעה מכמה מקורות מקובצת תחת הכותרת הראשונה.
//   4. פידים ישראליים בגילוי עצמי: כשהפיד הישיר של אתר רכב נכשל, הפונקציה
//      מנסה כתובות חלופיות, מחפשת את הפיד בדף הבית, ואז סורקת את דף הבית
//      עצמו. רק אם הכול נכשל — חיפוש. מה שעבד נזכר לריצה הבאה.
//   5. מצב כל מקור נשמר ב-news_source_state (מתי רץ, הצליח או לא, באיזו דרך).
//
// נשמר מהגרסאות הקודמות: זיהוי "נגמר הקרדיט" (402), שער concurrency ל-Gemini,
// בק-אוף על 429, User-Agent של דפדפן, דה-דופליקציה לפני שמירה.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';

declare const EdgeRuntime: any;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_AGE_DAYS = 4;
const ITEMS_PER_SOURCE = 25; // SAVE_1129: ריצה כל 3 שעות — מקור עמוס מפרסם יותר מ-10 ידיעות בין ריצות

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const FEED_ACCEPT = 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.8';
const HTML_ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';

// רענון ידני מדלג על מקור חיפוש שעודכן בהצלחה בדקות האחרונות.
const MANUAL_SKIP_RECENT_GOOGLE_MIN = 20;
// מקור שנפל לחיפוש: בודקים שוב את הפיד הישיר רק פעם בכמה שעות.
const REPROBE_HOURS = 6;
// כמה מקורות בכל ריצת רקע.
// SAVE_1129: ריצת רקע כל 3 שעות מרעננת את כל המקורות (קודם: 9+5 בכל ריצה של 10 דקות).
const CRON_DIRECT_PER_RUN = 999;
const CRON_GOOGLE_PER_RUN = 999;
// תקרה לכל בקשות החיפוש (Bing + Google) בריצת רקע אחת, כולל נפילות לגיבוי.
const CRON_SEARCH_BUDGET = 60;
// רווח מינימלי בין שתי בקשות חיפוש. הן נשלחות אחת-אחת, אף פעם לא בפרץ.
const GOOGLE_SPACING_MS = 700;
// מנוע חיפוש שחסם אותנו: כמה כשלונות בריצה עד שמפסיקים, ולכמה זמן.
const ENGINE_FAILS_TO_PAUSE = 2;
const SEARCH_COOLDOWN_MIN = 60;
// כמה כותרות שעוד לא נותחו מטופלות בריצה אחת.
const BACKLOG_LIMIT_CRON = 300;
const BACKLOG_LIMIT_MANUAL = 120;

const GEMINI_MODEL_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=';
const GEMINI_CONCURRENCY = 4;
const AI_CHUNK_SIZE = 20;
const AI_CHUNK_SIZE_TRANSLATE = 12;

function isCreditDepleted(status: number, errBody: string): boolean {
  if (status === 402) return true;
  const b = (errBody || '').toLowerCase();
  return b.includes('prepayment credits') || b.includes('credits are depleted');
}

const GEMINI_CREDIT_MESSAGE =
  'נגמר הקרדיט בחשבון Gemini (שגיאה 402). הכותרות נשלפו ונשמרו בהצלחה, ' +
  'אבל ללא תרגום, ניתוח חשיבות וסינון — אלה דורשים Gemini. ' +
  'זו לא תקלה באתר: פשוט אין יתרה בחשבון החיוב. ' +
  'לטעינה: Google AI Studio → Billing → Buy credits.';

// ═══════════════════════════════════════════════════════════════════════════════
// רשימת המקורות
// ═══════════════════════════════════════════════════════════════════════════════
//   pure        — אתר (או מדור) שכולו רכב. כותרת ממנו לא יכולה להיפסל כ"לא רכב".
//   fallbackUrl — שאילתת חיפוש, משמשת רק אם כל הדרכים הישירות נכשלו.
//   altUrls     — כתובות פיד חלופיות לניסיון.
//   host        — הדומיין, לחיפוש פיד בדף הבית ולסריקת דף הבית.
//   scrape      — מותר לסרוק את דף הבית כשאין פיד בכלל.
//   feedUrl     — הפיד הכללי של אתר חדשות (כל הנושאים). מסונן אצלנו לפי מילות רכב.
//   feedFirst   — לנסות את feedUrl לפני מנועי החיפוש (למקור שהם לא מכסים).
// שאילתת חיפוש נכתבת בפורמט של Google News (gnews); כתובת ה-Bing נגזרת ממנה.
type NewsSource = {
  name: string;
  url: string;
  region: 'il' | 'world';
  pure?: boolean;
  fallbackUrl?: string;
  altUrls?: string[];
  host?: string;
  scrape?: boolean;
  feedUrl?: string;
  feedFirst?: boolean;
  // CARTUBE_1210: עמוד רשימת כתבות בתבנית הבלוג של Joomla — נקרא ישירות, לפני כל פיד.
  listUrl?: string;
};

function gnews(query: string, lang: 'he' | 'en'): string {
  return 'https://news.google.com/rss/search?q=' + query +
    (lang === 'he' ? '&hl=iw&gl=IL&ceid=IL:iw' : '&hl=en&gl=US&ceid=US:en');
}
const RECHEV = '+%D7%A8%D7%9B%D7%91'; // "+רכב"

// CARTUBE_1210: מקורות שהכותרות שלהם תמיד מוצגות — בלי הסתרה ובלי איחוד לתוך מקור אחר.
const ALWAYS_VISIBLE = new Set(['קארטיוב']);

// FAST_1210: המקורות שנבדקים בריצה המהירה (כל 20 דקות).
const FAST_SOURCES = new Set(['Ynet רכב', 'וואלה רכב', 'גלובס רכב', 'מעריב', 'אוטו', 'קארטיוב']);
// FAST_1210: פיד שהכתבה החדשה ביותר בו ישנה מזה — נחשב תקלה.
const STALE_FEED_DAYS = 10;

const SOURCES: NewsSource[] = [
  // ─── עולמי — RSS ישיר, אתרי רכב טהורים ───
  { name: 'Motor1', url: 'https://www.motor1.com/rss/news/all/', region: 'world', pure: true },
  { name: 'Car and Driver', url: 'https://www.caranddriver.com/rss/all.xml/', region: 'world', pure: true },
  { name: 'Electrek', url: 'https://electrek.co/feed/', region: 'world', pure: true },
  { name: 'InsideEVs', url: 'https://insideevs.com/rss/articles/all/', region: 'world', pure: true },
  { name: 'Autocar', url: 'https://www.autocar.co.uk/rss', region: 'world', pure: true },
  { name: 'CarScoops', url: 'https://www.carscoops.com/feed/', region: 'world', pure: true },
  { name: 'TopSpeed', url: 'https://www.topspeed.com/feed/', region: 'world', pure: true },
  { name: 'Road & Track', url: 'https://www.roadandtrack.com/rss/all.xml/', region: 'world', pure: true, fallbackUrl: gnews('site:roadandtrack.com', 'en') },
  { name: 'Autoweek', url: 'https://www.autoweek.com/rss/all.xml/', region: 'world', pure: true, fallbackUrl: gnews('site:autoweek.com', 'en') },
  { name: 'CarBuzz', url: 'https://www.carbuzz.com/feed/', region: 'world', pure: true, fallbackUrl: gnews('site:carbuzz.com', 'en') },
  { name: 'Electrive', url: 'https://www.electrive.com/feed/', region: 'world', pure: true, fallbackUrl: gnews('site:electrive.com', 'en') },
  // 16.11.2026: הכתובת הישנה (rss.xml) מחזירה 403; זו כתובת הפיד שעובדת. הישנה נשארת כחלופה.
  { name: 'Autoblog', url: 'https://www.autoblog.com/.rss/feed/3d70fbb5-ef5e-44f3-a547-e60939496e82.xml', region: 'world', pure: true,
    altUrls: ['https://www.autoblog.com/rss.xml'], fallbackUrl: gnews('site:autoblog.com', 'en') },
  { name: 'Jalopnik', url: 'https://www.jalopnik.com/feed/', region: 'world', pure: true, fallbackUrl: gnews('site:jalopnik.com', 'en') },
  { name: 'The Drive', url: 'https://www.thedrive.com/feed', region: 'world', pure: true, fallbackUrl: gnews('site:thedrive.com', 'en') },
  { name: 'MotorTrend', url: 'https://www.motortrend.com/feed/', region: 'world', pure: true, fallbackUrl: gnews('site:motortrend.com', 'en') },
  { name: 'TopGear', url: 'https://www.topgear.com/feeds/all', region: 'world', pure: true, fallbackUrl: gnews('site:topgear.com', 'en') },
  { name: 'Green Car Reports', url: 'https://www.greencarreports.com/rss/news', region: 'world', pure: true, fallbackUrl: gnews('site:greencarreports.com', 'en') },
  { name: 'Motor Authority', url: 'https://www.motorauthority.com/rss/news', region: 'world', pure: true, fallbackUrl: gnews('site:motorauthority.com', 'en') },
  { name: 'Automotive News', url: 'https://www.autonews.com/rss', region: 'world', pure: true, fallbackUrl: gnews('site:autonews.com', 'en') },
  { name: 'Auto Express', url: 'https://www.autoexpress.co.uk/feed/all', region: 'world', pure: true, fallbackUrl: gnews('site:autoexpress.co.uk', 'en') },

  // ─── ישראלי — פידים ישירים ───
  { name: 'וואלה רכב', url: 'https://rss.walla.co.il/feed/4700', region: 'il', pure: true },
  // הפיד של Ynet רכב מגיש בפועל את הכתבות של iCar (אותה מערכת, הקישורים הם
  // icar.co.il). לכן אין יותר מקור iCar נפרד דרך חיפוש — הוא הביא את
  // אותן כתבות בדיוק פעם שנייה. החיפוש נשאר כגיבוי למקרה שהפיד ייפול.
  { name: 'Ynet רכב', url: 'http://www.ynet.co.il/Integration/StoryRss550.xml', region: 'il', pure: true, fallbackUrl: gnews('site:icar.co.il', 'he') },
  { name: 'גלובס רכב', url: 'https://en.globes.co.il/webservice/rss/rssfeeder.asmx/FeederNode?iID=3220', region: 'il' },
  // 16.11.2026: מדור הרכב של מעריב מפרסם פיד משלו — ישיר, בלי מנוע חיפוש.
  { name: 'מעריב', url: 'https://www.maariv.co.il/Rss/RssFeedsRechev', region: 'il', pure: true, fallbackUrl: gnews('site:maariv.co.il' + RECHEV, 'he') },

  // ─── אתרי רכב ישראליים טהורים — גילוי עצמי, חיפוש רק כמוצא אחרון ───
  { name: 'אוטו', url: 'https://www.auto.co.il/feed/', region: 'il', pure: true, host: 'auto.co.il', scrape: true,
    altUrls: ['https://www.auto.co.il/rss/', 'https://www.auto.co.il/rss.xml'], fallbackUrl: gnews('site:auto.co.il', 'he') },
  { name: 'קארטיוב', url: 'https://www.cartube.co.il/feed/', region: 'il', pure: true, host: 'cartube.co.il', scrape: true,
    listUrl: 'https://www.cartube.co.il/%D7%9B%D7%9C-%D7%94%D7%97%D7%93%D7%A9%D7%95%D7%AA',
    // FAST_1210: האתר בנוי על Joomla. פיד דף הבית מחזיר רק עמוד ישן; פיד מדור החדשות הוא הנכון.
    altUrls: ['https://www.cartube.co.il/%D7%9B%D7%9C-%D7%94%D7%97%D7%93%D7%A9%D7%95%D7%AA?format=feed&type=rss',
      'https://www.cartube.co.il/%D7%97%D7%93%D7%A9%D7%95%D7%AA-%D7%A8%D7%9B%D7%91?format=feed&type=rss',
      'https://www.cartube.co.il/rss/', 'https://www.cartube.co.il/rss.xml', 'https://www.cartube.co.il/?feed=rss2'], fallbackUrl: gnews('site:cartube.co.il', 'he') },

  // ─── אתרי חדשות כלליים — חיפוש עם סינון "רכב" ───
  // כאן החיפוש נשאר בכוונה: שאילתת "site:X רכב" היא הדרך היחידה לקבל רק
  // את ידיעות הרכב של אתר כללי. מה שבכל זאת אינו רכב מסונן אחר כך ב-Gemini.
  { name: 'כלכליסט רכב', url: gnews('site:calcalist.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'ביזפורטל רכב', url: gnews('site:bizportal.co.il' + RECHEV, 'he'), region: 'il' },
  // הכתבות של N12 יושבות בדומיין mako.co.il — שם שני מנועי החיפוש מוצאים אותן.
  { name: 'N12', url: gnews('site:mako.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'חדשות 13', url: gnews('site:13tv.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'i24NEWS', url: gnews('site:i24news.tv' + RECHEV, 'he'), region: 'il' },
  { name: 'הארץ', url: gnews('site:haaretz.co.il' + RECHEV, 'he'), region: 'il' },
  // תוקן: השאילתה של ערוץ 14 הייתה בלי "רכב" והביאה את כל החדשות של האתר.
  { name: 'ערוץ 14', url: gnews('site:c14.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'כאן חדשות', url: gnews('site:kan.org.il' + RECHEV, 'he'), region: 'il' },
  { name: 'TheMarker', url: gnews('site:themarker.com' + RECHEV, 'he'), region: 'il' },
  { name: 'ספורט 5', url: gnews('site:sport5.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'ONE', url: gnews('site:one.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'בחדרי חרדים', url: gnews('site:bhol.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'כיכר השבת', url: gnews('site:kikar.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'כיפה', url: gnews('site:kipa.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'סרוגים', url: gnews('site:srugim.co.il' + RECHEV, 'he'), region: 'il', feedUrl: 'https://www.srugim.co.il/feed' },
  { name: 'ערוץ 7', url: gnews('site:inn.co.il' + RECHEV, 'he'), region: 'il', feedUrl: 'https://www.inn.co.il/Rss.aspx' },
  { name: 'Jerusalem Post', url: gnews('site:jpost.com+car', 'en'), region: 'il', feedUrl: 'https://www.jpost.com/rss/rssfeedsfrontpage.aspx' },
  { name: 'Times of Israel', url: gnews('site:timesofisrael.com+car', 'en'), region: 'il' },
  { name: 'Geektime', url: gnews('site:geektime.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'Ice', url: gnews('site:ice.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'TechTime', url: gnews('site:techtime.co.il' + RECHEV, 'he'), region: 'il', feedUrl: 'https://techtime.co.il/feed/', feedFirst: true },
  { name: 'רוטר', url: gnews('site:rotter.net' + RECHEV, 'he'), region: 'il', feedUrl: 'https://rotter.net/rss/rotternews.xml', feedFirst: true },
  { name: 'ישראל היום', url: gnews('site:israelhayom.co.il' + RECHEV, 'he'), region: 'il' },
  { name: 'משרד התחבורה (Google News)', url: gnews('%D7%9E%D7%A9%D7%A8%D7%93+%D7%94%D7%AA%D7%97%D7%91%D7%95%D7%A8%D7%94' + RECHEV, 'he'), region: 'il' },
];

const PURE_SOURCES = new Set(SOURCES.filter((s) => s.pure).map((s) => s.name));
// FAST_1210: מקורות שמוצגים במלואם, בלי סינון "לא רכב": אתרי הרכב, ו-Geektime לבקשת העורך.
const SHOW_ALL = new Set([...PURE_SOURCES, 'Geektime']);

// SAVE_1129: מילים שמעידות שידיעה מאתר חדשות כללי עשויה להיות על רכב. אין אף אחת מהן בכותרת ובתקציר
// → "לא רכב" בלי Gemini. נבדק מול 13 ימים של נתונים אמיתיים (14-27.11): נתפסו 793 מתוך 1,184 ידיעות
// שה-AI סימן "לא רכב", והרשימה הורחבה כך שידיעות רכב אמיתיות שהיו נופלות (מטרו, מוניות, אינוויז ועוד) עוברות.
// חל רק על מקורות ישראליים שאינם אתרי רכב טהורים. במקרה של ספק — הכותרת עוברת ל-Gemini כרגיל.
const CAR_HINT_HE = /רכב|מכונית|מכוניות|נהג|נהיג|כביש|תחבור|דלק|תדלוק|בנזין|סולר|טעינ|חשמל|היבריד|יבוא|ליסינג|אופנוע|משאית|אוטובוס|רכבת|מטרו|תנועה|רישיון|רישוי|טסט|ריקול|מנוע|צמיג|חני|נת"צ|מהירות|קורקינט|אופני|רוכב|רכיבה|תאונ|רמזור|מחלף|נתיב|נסיע|פקק|צפיר|מצבר|סוללה|סוללות|ביטוח|מכס|קנס|אגד|אוטו|טסלה|ביוואיד|טויוטה|יונדאי|קיה|מאזדה|ניסאן|סקודה|פולקסווגן|מרצדס|אאודי|פיג'ו|סיטרואן|רנו|שברולט|פורד|ג'יפ|סובארו|מיצובישי|סוזוקי|צ'רי|ג'ילי|לקסוס|וולוו|פורשה|פרארי|למבורגיני|מאסק|אינוויז|מובילאיי|גט|וייז|מונית|מוניות|אוטונומ|דגם|תחנ|לובינסקי|כלמוביל|קרסו|צ'מפיון|יוניון|אלבר|טלקאר|קולמוביל|קופל|גילאון|סמלת/;
const CAR_HINT_EN = /\b(ev|evs|car|cars|auto|autos|tesla|byd|bmw|mg|uber|waze|gett|vehicle|vehicles|motor|motors|suv|traffic|drive|driver|drivers|road|roads|catl|battery|mobileye|musk|metro)\b/i;
function looksCarRelated(text: string): boolean {
  return CAR_HINT_HE.test(text) || CAR_HINT_EN.test(text);
}

function isGoogleUrl(u: string): boolean {
  return u.includes('news.google.com');
}

// ═══ מנועי חיפוש (16.11.2026) ═══
type Engine = 'bing' | 'google';
const ENGINE_LABEL: Record<Engine, string> = { bing: 'Bing', google: 'Google' };

function isSearchVia(via: string | null | undefined): boolean {
  return via === 'google' || via === 'bing';
}

// גוזר כתובת Bing News מאותה שאילתה של כתובת Google News. ממוין לפי תאריך.
function bingFromGoogle(googleUrl: string): string | null {
  try {
    const u = new URL(googleUrl);
    const q = u.searchParams.get('q');
    if (!q) return null;
    const hebrew = (u.searchParams.get('hl') || '').startsWith('iw');
    return 'https://www.bing.com/news/search?q=' + encodeURIComponent(q) + '&format=rss&mkt=' + (hebrew ? 'he-IL' : 'en-US') +
      '&qft=' + encodeURIComponent('sortbydate="1"');
  } catch {
    return null;
  }
}

// הדומיין שבשאילתת "site:X", אם יש. משמש לוודא שתוצאת Bing באמת מהאתר.
function siteOfQuery(searchUrl: string): string {
  try {
    const q = new URL(searchUrl).searchParams.get('q') || '';
    return (q.match(/site:([a-z0-9.-]+)/i)?.[1] || '').toLowerCase();
  } catch {
    return '';
  }
}

// קישור של Bing News הוא הפניה שמכילה את כתובת הכתבה האמיתית בפרמטר url.
// מחזיר את הכתובת האמיתית; מחרוזת ריקה אם זו הפניה של Bing שלא ניתן לפענח.
function unwrapBingLink(link: string): string {
  if (!/^https?:\/\/(www\.)?bing\.com\/news\/apiclick/i.test(link)) return link;
  try {
    const real = new URL(link).searchParams.get('url');
    if (real && /^https?:\/\//i.test(real)) return real;
  } catch { /* נופלים למחרוזת ריקה */ }
  return '';
}

// ═══ סינון מקומי לפיד כללי (16.11.2026) ═══
// רשימה רחבה בכוונה: עדיף שתעבור ידיעה שאינה רכב (Gemini תסנן אותה אחר כך)
// מאשר שתיפול ידיעת רכב. \b לא עובד על עברית, ולכן העברית נבדקת כתת-מחרוזת.
const CAR_WORDS_HE = ['רכב', 'מכונית', 'מכוניות', 'נהג', 'נהיגה', 'כביש', 'תחבורה', 'דלק', 'בנזין', 'סולר', 'טעינה', 'יבואן', 'רישוי', 'רישיון נהיגה',
  'אופנוע', 'משאית', 'אוטובוס', 'חניה', 'חנייה', 'פקק', 'טסלה', 'טויוטה', 'יונדאי', 'קיה ', 'מרצדס', 'סקודה', 'מאזדה', 'ב.מ.וו', 'ריקול', 'מוסך', 'צמיג'];
const CAR_WORDS_EN = /\b(cars?|vehicles?|automotive|automakers?|carmakers?|EVs?|electric vehicle|tesla|toyota|hyundai|byd|drivers?|driving|highway|traffic|fuel|gasoline|truck|motorcycle|recall)\b/i;
function looksLikeCarNews(text: string): boolean {
  const t = text || '';
  for (const w of CAR_WORDS_HE) if (t.includes(w)) return true;
  return CAR_WORDS_EN.test(t);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function hostOf(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

// ═══════════════════════════════════════════════════════════════════════════════
// פענוח RSS / Atom
// ═══════════════════════════════════════════════════════════════════════════════

function stripCdataAndTags(s: string): string {
  return s
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#0?8217;/g, '’')
    .replace(/&#0?8216;/g, '‘')
    .replace(/&#0?8220;/g, '“')
    .replace(/&#0?8221;/g, '”')
    .replace(/&#0?8211;/g, '–')
    .replace(/&#0?8212;/g, '—')
    .replace(/&#0?8230;/g, '…')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? stripCdataAndTags(m[1]) : '';
}

function parsePublishedDate(block: string): string | null {
  const raw = extractTag(block, 'pubDate') || extractTag(block, 'published') || extractTag(block, 'updated') || extractTag(block, 'dc:date');
  if (!raw) return null;
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

type FeedItem = {
  title: string;
  link: string;
  snippet: string;
  source_name: string;
  region: 'il' | 'world';
  published_at: string | null;
  hidden_reason?: string | null;
};

// תומך גם ב-RSS (<item>) וגם ב-Atom (<entry>).
function parseRSS(xml: string, sourceName: string, region: 'il' | 'world', maxItems = ITEMS_PER_SOURCE): FeedItem[] {
  const items: FeedItem[] = [];
  const itemRegex = /<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = itemRegex.exec(xml)) !== null && items.length < maxItems) {
    const block = m[2];
    const title = extractTag(block, 'title');
    let link = extractTag(block, 'link');
    if (!link) {
      const hrefMatch = block.match(/<link[^>]*href=["']([^"']+)["']/i);
      if (hrefMatch) link = hrefMatch[1].replace(/&amp;/g, '&');
    }
    // Bing News: מחלצים את כתובת הכתבה האמיתית מתוך קישור ההפניה.
    if (link) link = unwrapBingLink(link);
    const desc = extractTag(block, 'description') || extractTag(block, 'summary');
    if (title && link && /^https?:\/\//i.test(link)) {
      items.push({
        title, link, snippet: desc.slice(0, 300), source_name: sourceName, region,
        published_at: parsePublishedDate(block),
      });
    }
  }
  return items;
}

function isFreshEnough(publishedAt: string | null): boolean {
  if (!publishedAt) return true;
  const ageMs = Date.now() - new Date(publishedAt).getTime();
  return ageMs <= MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

// ═══════════════════════════════════════════════════════════════════════════════
// שליפה
// ═══════════════════════════════════════════════════════════════════════════════

type HttpText = { ok: true; text: string; finalUrl: string } | { ok: false; status: number; error: string };

async function httpGetText(url: string, accept: string, timeoutMs = 9000): Promise<HttpText> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': accept,
        'Accept-Language': 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      try { await res.body?.cancel(); } catch { /* לא חשוב */ }
      return { ok: false, status: res.status, error: 'HTTP ' + res.status };
    }
    // אתרים ישראליים ותיקים מגישים windows-1255; בלי פענוח נכון העברית הופכת לג'יבריש.
    const bytes = new Uint8Array(await res.arrayBuffer());
    let charset = ((res.headers?.get('content-type') || '').match(/charset=["']?([\w-]+)/i)?.[1] || '').toLowerCase();
    if (!charset) {
      let head = '';
      for (let i = 0; i < Math.min(bytes.length, 400); i++) head += String.fromCharCode(bytes[i]);
      charset = (head.match(/encoding=["']([\w-]+)["']/i)?.[1] || head.match(/charset=["']?([\w-]+)/i)?.[1] || '').toLowerCase();
    }
    let decoded: string;
    try { decoded = new TextDecoder(charset && charset !== 'utf8' ? charset : 'utf-8').decode(bytes); }
    catch { decoded = new TextDecoder('utf-8').decode(bytes); }
    const text = decoded.slice(0, 1_200_000);
    return { ok: true, text, finalUrl: res.url || url };
  } catch (e) {
    return { ok: false, status: 0, error: String(e).slice(0, 120) };
  }
}

type FeedTry = { ok: true; items: FeedItem[] } | { ok: false; status: number; error: string };

// פיד שמחזיר אפס פריטים נחשב כישלון בכוונה: כתובת RSS שגויה מחזירה לרוב דף
// HTML עם HTTP 200, ובלי הבדיקה הזו המקור ייראה "תקין" ויחזיר אפס כותרות.
async function tryFeed(url: string, src: NewsSource): Promise<FeedTry> {
  const r = await httpGetText(url, FEED_ACCEPT);
  if (!r.ok) return { ok: false, status: r.status, error: r.error };
  const items = parseRSS(r.text, src.name, src.region);
  if (!items.length) return { ok: false, status: 200, error: 'הפיד לא החזיר פריטים' };
  // FAST_1210: פיד שכל הכתבות בו ישנות הוא פיד מת (או פיד של עמוד אחר), לא "אין חדשות היום".
  const dated = items.filter((it) => it.published_at).map((it) => new Date(it.published_at as string).getTime());
  if (dated.length === items.length && Math.max(...dated) < Date.now() - STALE_FEED_DAYS * 24 * 3600 * 1000) {
    return { ok: false, status: 200, error: 'הפיד מחזיר רק כתבות ישנות' };
  }
  return { ok: true, items };
}

// פיד כללי של אתר חדשות, מסונן לפי מילות רכב. פיד תקין בלי אף ידיעת רכב
// הוא הצלחה עם אפס פריטים (אין היום חדשות רכב באתר), לא כישלון.
async function tryKeywordFeed(url: string, src: NewsSource): Promise<FeedTry> {
  const r = await httpGetText(url, FEED_ACCEPT);
  if (!r.ok) return { ok: false, status: r.status, error: r.error };
  const all = parseRSS(r.text, src.name, src.region, 80);
  if (!all.length) return { ok: false, status: 200, error: 'הפיד לא החזיר פריטים' };
  const cars = all.filter((it) => looksLikeCarNews(it.title + ' ' + it.snippet)).slice(0, ITEMS_PER_SOURCE);
  return { ok: true, items: cars };
}

// מחפש בדף הבית את ההכרזה התקנית על פיד:
// <link rel="alternate" type="application/rss+xml" href="...">
function discoverFeedLinks(html: string, baseUrl: string): string[] {
  const out: string[] = [];
  const re = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = re.exec(html)) !== null && guard++ < 400) {
    const tag = m[0];
    if (!/type\s*=\s*["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
    const href = tag.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    if (/comments/i.test(href)) continue; // פיד תגובות, לא כתבות
    try { out.push(new URL(href.replace(/&amp;/g, '&'), baseUrl).toString()); } catch { /* מדלגים */ }
  }
  return Array.from(new Set(out)).slice(0, 3);
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;|&apos;/gi, "'")
    .replace(/&#0?8211;|&ndash;/g, '–')
    .replace(/&#0?8217;/g, '’')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function textOf(html: string): string {
  return decodeBasicEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// CARTUBE_1210: קורא עמוד רשימת כתבות בתבנית הבלוג של Joomla 4 (כמו "כל החדשות"
// של קארטיוב). כל כתבה היא בלוק itemprop="blogPost" עם <h2><a>, תגית <time datetime>
// מדויקת, ופסקת תקציר. מדלג על "המגזין" (תוכן שיווקי בתשלום).
function parseJoomlaBlog(html: string, src: { name: string; region: 'il' | 'world' }, baseUrl: string, maxItems = ITEMS_PER_SOURCE): FeedItem[] {
  const items: FeedItem[] = [];
  const seen = new Set<string>();
  const blocks = html.split(/itemprop=["']blogPost["']/i).slice(1);
  for (const block of blocks) {
    if (items.length >= maxItems) break;
    const h2 = block.match(/<h2[^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!h2) continue;
    let link: string;
    try { link = new URL(decodeBasicEntities(h2[1]), baseUrl).toString(); } catch { continue; }
    if (seen.has(link)) continue;
    seen.add(link);
    let path = '';
    try { path = decodeURIComponent(new URL(link).pathname); } catch { path = link; }
    if (path.startsWith('/המגזין')) continue;
    const title = textOf(h2[2]);
    if (title.length < 8) continue;
    let publishedAt: string | null = null;
    const dt = block.match(/<time[^>]*datetime=["']([^"']+)["']/i)?.[1];
    if (dt) {
      const d = new Date(dt);
      if (!isNaN(d.getTime())) publishedAt = d.toISOString();
    }
    const afterInfo = block.split(/<\/dl>/i)[1] || '';
    const snippet = textOf(afterInfo.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '').slice(0, 300);
    items.push({ title, link, snippet, source_name: src.name, region: src.region, published_at: publishedAt });
  }
  return items;
}

// סריקת דף הבית: קישורים פנימיים שהטקסט שלהם נראה כמו כותרת של כתבה.
// זו רק רשימת מועמדים — כל מועמד נבדק אחר כך מול הדף שלו (ראו scrapeSource).
function listingCandidates(html: string, baseUrl: string, host: string): { url: string; title: string }[] {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  const seen = new Set<string>();
  const out: { url: string; title: string }[] = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = re.exec(cleaned)) !== null && guard++ < 5000 && out.length < 14) {
    const href = m[1].match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) continue;
    const title = textOf(m[2]);
    if (title.length < 22 || title.length > 180) continue;
    if (title.split(' ').filter(Boolean).length < 4) continue;
    let abs: URL;
    try { abs = new URL(decodeBasicEntities(href), baseUrl); } catch { continue; }
    const h = abs.hostname.replace(/^www\./, '').toLowerCase();
    if (h !== host && !h.endsWith('.' + host)) continue;
    const path = abs.pathname;
    // דף כתבה: נתיב עמוק, או שמכיל מספר, או slug ארוך. דף קטגוריה קצר — לא.
    const segments = path.split('/').filter(Boolean);
    const looksLikeArticle = segments.length >= 2 || /\d{3,}/.test(path) || path.length >= 28;
    if (!looksLikeArticle) continue;
    if (/\/(tag|tags|category|categories|author|page|search)\//i.test(path)) continue;
    abs.hash = '';
    const url = abs.toString();
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, title });
  }
  return out;
}

function metaContent(html: string, key: string): string {
  const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const a = html.match(new RegExp('<meta[^>]+(?:property|name)\\s*=\\s*["\']' + esc + '["\'][^>]*content\\s*=\\s*["\']([^"\']*)["\']', 'i'));
  if (a) return decodeBasicEntities(a[1]).trim();
  const b = html.match(new RegExp('<meta[^>]+content\\s*=\\s*["\']([^"\']*)["\'][^>]*(?:property|name)\\s*=\\s*["\']' + esc + '["\']', 'i'));
  return b ? decodeBasicEntities(b[1]).trim() : '';
}

// מחלץ מדף כתבה את תאריך הפרסום והתקציר. דף בלי תאריך ובלי og:type=article
// אינו כתבה (דף קטגוריה, מבצע, עמוד סטטי).
function articleMeta(html: string): { isArticle: boolean; publishedAt: string | null; description: string } {
  const head = html.slice(0, 400_000);
  const rawDate =
    metaContent(head, 'article:published_time') ||
    head.match(/"datePublished"\s*:\s*"([^"]+)"/i)?.[1] ||
    head.match(/<time[^>]+datetime\s*=\s*["']([^"']+)["']/i)?.[1] || '';
  let publishedAt: string | null = null;
  if (rawDate) {
    const d = new Date(rawDate);
    if (!isNaN(d.getTime())) publishedAt = d.toISOString();
  }
  const ogType = metaContent(head, 'og:type').toLowerCase();
  const description = metaContent(head, 'og:description') || metaContent(head, 'description');
  return { isArticle: !!publishedAt || ogType === 'article', publishedAt, description };
}

// ═══════════════════════════════════════════════════════════════════════════════
// התאמת כותרות (לאיחוד כפילויות)
// ═══════════════════════════════════════════════════════════════════════════════

// Google News מוסיפה " - שם האתר" בסוף כל כותרת.
function cleanTitle(title: string): string {
  const t = (title || '').trim();
  const idx = t.lastIndexOf(' - ');
  if (idx > 12) return t.slice(0, idx).trim();
  return t;
}

const STOPWORDS = new Set([
  'של', 'על', 'עם', 'את', 'זה', 'זו', 'גם', 'לא', 'כל', 'או', 'אל', 'מה', 'כך', 'אך', 'כי', 'אם', 'עד', 'הוא', 'היא', 'הם', 'יש', 'אין', 'בין', 'רק', 'עוד', 'כבר', 'אחרי', 'לפני',
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'and', 'is', 'are', 'at', 'by', 'with', 'from', 'its', 'it', 'as', 'be', 'this', 'that',
]);

function titleTokens(title: string): Set<string> {
  const toks = cleanTitle(title)
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  return new Set(toks);
}

function sharedCount(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return n;
}

// התאמה מילולית חזקה: רוב המילים של הכותרת הקצרה מופיעות בארוכה.
function lexicalDuplicate(a: Set<string>, b: Set<string>): boolean {
  const shared = sharedCount(a, b);
  if (shared < 3) return false;
  const minLen = Math.min(a.size, b.size);
  const maxLen = Math.max(a.size, b.size);
  return shared / minLen >= 0.75 && shared / maxLen >= 0.5;
}

// בדיקת שפיות להצעת כפילות של Gemini: שתי הכותרות חייבות לחלוק משהו ממשי.
// מונע מצב שבו המודל מאחד שתי ידיעות שונות לגמרי.
function plausibleDuplicate(a: Set<string>, b: Set<string>): boolean {
  let shared = 0;
  let anchor = false;
  for (const t of a) {
    if (!b.has(t)) continue;
    shared++;
    if (/\d/.test(t) || /^[a-z]{2,}$/.test(t)) anchor = true; // מספר או שם לועזי (דגם/מותג)
  }
  return shared >= 2 || (shared >= 1 && anchor);
}

// ═══════════════════════════════════════════════════════════════════════════════
// כלים כלליים
// ═══════════════════════════════════════════════════════════════════════════════

async function mapWithConcurrency<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>): Promise<void> {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}

function extractRetryDelayMs(errBody: string): number | null {
  const m = errBody.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (!m) return null;
  const seconds = Number(m[1]);
  return isNaN(seconds) ? null : seconds * 1000;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// הצינור המלא
// ═══════════════════════════════════════════════════════════════════════════════

type SourceState = {
  source_name: string;
  last_run_at: string | null;
  last_ok_at: string | null;
  consecutive_failures: number | null;
  via: string | null;
  working_url: string | null;
  next_probe_at: string | null;
};

type SourceOutcome = {
  ok: boolean;
  deferred?: boolean;
  items: FeedItem[];
  via: string | null;
  workingUrl: string | null;
  error?: string;
  nextProbeAt?: string | null;
};

type SourceResult = { source: string; ok: boolean; count: number; error?: string; via?: string };

type PipelineOptions = { mode: 'manual' | 'cron' | 'fast'; region: 'il' | 'world' | null };

type SearchTry = FeedTry & { deferred?: boolean; engine?: Engine };

async function runPipeline(supabase: any, geminiKey: string | undefined, opts: PipelineOptions) {
  const startedAt = Date.now();
  const results: SourceResult[] = [];
  const saveErrors: string[] = [];

  // ─── מצב המקורות ───
  const stateByName = new Map<string, SourceState>();
  {
    const { data, error } = await supabase.from('news_source_state').select('*');
    if (error) console.error('[fetch-car-news] קריאת news_source_state נכשלה: ' + error.message);
    for (const row of (data || [])) stateByName.set(row.source_name, row);
  }

  // ─── מצב מנועי החיפוש: מי בהשהיה אחרי חסימה ───
  const cooldown: Record<string, string> = {};
  let cooldownChanged = false;
  {
    const { data, error } = await supabase.from('news_pipeline_config').select('value').eq('key', 'search_cooldown').maybeSingle();
    if (error) console.error('[fetch-car-news] קריאת השהיית מנועי החיפוש נכשלה: ' + error.message);
    try { Object.assign(cooldown, JSON.parse(data?.value || '{}')); } catch { /* ערך לא תקין — מתעלמים */ }
  }
  const engineDown: Record<Engine, boolean> = { bing: false, google: false };
  const engineFails: Record<Engine, number> = { bing: 0, google: 0 };
  for (const e of ['bing', 'google'] as Engine[]) {
    if (cooldown[e] && new Date(cooldown[e]).getTime() > Date.now()) engineDown[e] = true;
  }

  function usesGoogleNow(src: NewsSource): boolean {
    if (isGoogleUrl(src.url)) return true;
    const st = stateByName.get(src.name);
    return !!st && isSearchVia(st.via) && !!st.next_probe_at && new Date(st.next_probe_at).getTime() > Date.now();
  }

  // ─── בחירת המקורות לריצה הזו ───
  const pool = opts.region ? SOURCES.filter((s) => s.region === opts.region) : SOURCES;
  let toRun: NewsSource[];
  let skippedRecent = 0;

  if (opts.mode === 'fast') {
    // FAST_1210: ריצה מהירה — רק אתרי הרכב הישראליים.
    toRun = pool.filter((s) => FAST_SOURCES.has(s.name));
  } else if (opts.mode === 'cron') {
    // המקור שלא רץ הכי הרבה זמן קודם. אתר רכב טהור מקבל עדיפות של 25 דקות
    // על פני אתר חדשות כללי, כי משם מגיעות רוב הידיעות שבאמת נכתבות.
    const staleness = (s: NewsSource) => {
      const st = stateByName.get(s.name);
      const last = st?.last_run_at ? new Date(st.last_run_at).getTime() : 0;
      return last + (s.pure ? 0 : 25 * 60 * 1000);
    };
    const sorted = pool.slice().sort((a, b) => staleness(a) - staleness(b));
    const direct = sorted.filter((s) => !usesGoogleNow(s)).slice(0, CRON_DIRECT_PER_RUN);
    const google = sorted.filter((s) => usesGoogleNow(s)).slice(0, CRON_GOOGLE_PER_RUN);
    toRun = [...direct, ...google];
  } else {
    toRun = pool.filter((s) => {
      if (!usesGoogleNow(s)) return true;
      const st = stateByName.get(s.name);
      const lastOk = st?.last_ok_at ? new Date(st.last_ok_at).getTime() : 0;
      if (Date.now() - lastOk < MANUAL_SKIP_RECENT_GOOGLE_MIN * 60 * 1000) { skippedRecent++; return false; }
      return true;
    });
  }

  // ─── שער החיפוש ───
  // כל בקשה למנוע חיפוש עוברת כאן: אחת-אחת עם רווח קבוע, ובריצת רקע גם עם
  // תקרה כוללת. קודם Bing News, ואם נכשל — Google News. מנוע שחוסם אותנו
  // פעמיים באותה ריצה יוצא להשהיה ולא מקבל עוד בקשות.
  let searchChain: Promise<void> = Promise.resolve();
  let searchRequests = 0;
  async function trySearch(googleUrl: string, src: NewsSource): Promise<SearchTry> {
    const attempts: { engine: Engine; url: string }[] = [];
    const bingUrl = bingFromGoogle(googleUrl);
    if (bingUrl) attempts.push({ engine: 'bing', url: bingUrl });
    attempts.push({ engine: 'google', url: googleUrl });
    const site = siteOfQuery(googleUrl);
    const errors: string[] = [];

    for (const a of attempts) {
      const label = ENGINE_LABEL[a.engine];
      if (engineDown[a.engine]) { errors.push(label + ': בהשהיה אחרי חסימה'); continue; }
      if (opts.mode !== 'manual' && searchRequests >= CRON_SEARCH_BUDGET) {
        // התקרה נגמרה לפני שניסינו משהו: נדחה. אחרי ניסיון שנכשל: נרשם ככישלון.
        if (!errors.length) return { ok: false, status: 0, error: 'נדחה לריצה הבאה', deferred: true };
        break;
      }
      searchRequests++;
      const slot = searchChain.then(() => sleep(GOOGLE_SPACING_MS));
      searchChain = slot;
      await slot;
      if (engineDown[a.engine]) { errors.push(label + ': בהשהיה אחרי חסימה'); continue; } // נחסם בזמן ההמתנה בתור

      let r: FeedTry = await tryFeed(a.url, src);
      // Bing: רק תוצאות שבאמת מהאתר שבשאילתה.
      if (r.ok && a.engine === 'bing' && site) {
        const own = r.items.filter((it) => { const h = hostOf(it.link); return h === site || h.endsWith('.' + site); });
        r = own.length ? { ok: true, items: own } : { ok: false, status: 200, error: 'אין תוצאות מהאתר' };
      }
      if (r.ok) {
        engineFails[a.engine] = 0;
        return { ok: true, items: r.items, engine: a.engine };
      }
      errors.push(label + ': ' + r.error);
      // חסימה = 429/503/403, או שהמנוע לא ענה בכלל. "אין תוצאות" אינו חסימה.
      const blocked = r.status === 429 || r.status === 503 || r.status === 403 || r.status === 0;
      if (blocked && ++engineFails[a.engine] >= ENGINE_FAILS_TO_PAUSE) {
        engineDown[a.engine] = true;
        cooldown[a.engine] = new Date(Date.now() + SEARCH_COOLDOWN_MIN * 60 * 1000).toISOString();
        cooldownChanged = true;
        console.error('[fetch-car-news] ' + label + ' News חוסם אותנו (' + r.error + ') — השהיה של ' + SEARCH_COOLDOWN_MIN + ' דקות');
      }
    }
    return { ok: false, status: 0, error: errors.join(' | ') || 'נכשל' };
  }

  // ─── סריקת דף הבית של אתר בלי פיד ───
  async function scrapeSource(src: NewsSource, homeHtml: string, homeUrl: string): Promise<FeedTry> {
    const candidates = listingCandidates(homeHtml, homeUrl, src.host!);
    if (candidates.length < 3) return { ok: false, status: 200, error: 'סריקת דף הבית לא מצאה כתבות' };

    // אילו מהן כבר שמורות? רק חדשות נשלפות — דף כתבה אחד לכל כותרת חדשה.
    const known = new Set<string>();
    for (const group of chunk(candidates.map((c) => c.url), 12)) {
      const { data } = await supabase.from('news_headlines').select('source_url').in('source_url', group);
      for (const row of (data || [])) known.add(row.source_url);
    }
    const fresh = candidates.filter((c) => !known.has(c.url)).slice(0, 4);
    const items: FeedItem[] = [];
    for (const c of fresh) {
      const page = await httpGetText(c.url, HTML_ACCEPT, 8000);
      if (!page.ok) continue;
      const meta = articleMeta(page.text);
      if (!meta.isArticle) {
        // נשמר מוסתר, כדי שלא נשלוף את אותו דף שוב בכל ריצה.
        items.push({ title: c.title, link: c.url, snippet: '', source_name: src.name, region: src.region, published_at: null, hidden_reason: 'not_article' });
        continue;
      }
      const publishedAt = meta.publishedAt || new Date().toISOString();
      if (!isFreshEnough(publishedAt)) {
        items.push({ title: c.title, link: c.url, snippet: '', source_name: src.name, region: src.region, published_at: publishedAt, hidden_reason: 'not_article' });
        continue;
      }
      items.push({ title: c.title, link: c.url, snippet: meta.description.slice(0, 300), source_name: src.name, region: src.region, published_at: publishedAt });
    }
    return { ok: true, items };
  }

  // ─── שליפת מקור אחד, בכל הדרכים לפי הסדר ───
  async function fetchSource(src: NewsSource): Promise<SourceOutcome> {
    const st = stateByName.get(src.name);
    const errors: string[] = [];
    const fail = (label: string, r: { error: string }) => errors.push(label + ': ' + r.error);
    // QUIET_1210: פיד שעונה אבל בלי אף כתבה טרייה. נשמר כברירת מחדל, ובינתיים
    // מנסים את שאר הדרכים לאותו אתר.
    let quiet: SourceOutcome | null = null;
    const hasFresh = (items: FeedItem[]) => items.some((it) => !it.hidden_reason && isFreshEnough(it.published_at));
    const keepQuiet = (items: FeedItem[], via: string, url: string) => {
      if (!quiet) quiet = { ok: true, items, via, workingUrl: url };
    };

    if (isGoogleUrl(src.url)) {
      // מקור שמנועי החיפוש לא מכסים: קודם הפיד של האתר עצמו.
      let feedError = '';
      if (src.feedUrl && src.feedFirst) {
        const f = await tryKeywordFeed(src.feedUrl, src);
        if (f.ok) return { ok: true, items: f.items, via: 'feed', workingUrl: src.feedUrl };
        feedError = 'פיד האתר: ' + f.error;
      }
      const r = await trySearch(src.url, src);
      if (r.ok) return { ok: true, items: r.items, via: r.engine || 'google', workingUrl: src.url };
      if (r.deferred) return { ok: false, deferred: true, items: [], via: null, workingUrl: null, error: r.error };
      // שני מנועי החיפוש נכשלו: הפיד של האתר עצמו כגיבוי.
      if (src.feedUrl && !src.feedFirst) {
        const f = await tryKeywordFeed(src.feedUrl, src);
        if (f.ok) return { ok: true, items: f.items, via: 'feed', workingUrl: src.feedUrl };
        feedError = 'פיד האתר: ' + f.error;
      }
      return { ok: false, items: [], via: null, workingUrl: null, error: (feedError ? feedError + ' | ' : '') + r.error };
    }

    // CARTUBE_1210: עמוד רשימת הכתבות של האתר — הדרך הראשונה והעיקרית.
    if (src.listUrl) {
      const page = await httpGetText(src.listUrl, HTML_ACCEPT, 12000);
      if (page.ok) {
        const items = parseJoomlaBlog(page.text, src, page.finalUrl);
        if (items.length) return { ok: true, items, via: 'list', workingUrl: src.listUrl };
        fail('עמוד החדשות', { error: 'לא נמצאו כתבות בעמוד (ייתכן שהמבנה השתנה)' });
      } else {
        fail('עמוד החדשות', page);
      }
      console.error('[fetch-car-news] ' + src.name + ': עמוד החדשות לא נקרא (' + errors.join(' | ') + ') — עובר לדרכי הגיבוי');
    }

    // 1. מה שעבד בפעם הקודמת.
    if (st?.working_url && st.via && st.via !== 'list' && !isSearchVia(st.via)) {
      let r: FeedTry;
      if (st.via === 'scrape' && src.host) {
        const home = await httpGetText(st.working_url, HTML_ACCEPT);
        r = home.ok ? await scrapeSource(src, home.text, home.finalUrl) : { ok: false, status: home.status, error: home.error };
      } else {
        r = await tryFeed(st.working_url, src);
      }
      if (r.ok && (st.via === 'scrape' || hasFresh(r.items))) return { ok: true, items: r.items, via: st.via, workingUrl: st.working_url };
      if (r.ok) {
        keepQuiet(r.items, st.via, st.working_url);
        console.log('[fetch-car-news] ' + src.name + ': הפיד הקבוע עונה בלי כתבות טריות — בודק דרכים אחרות לאותו אתר');
      } else {
        fail('קודם', r);
      }
    }

    // 2. חיפוש מחדש של דרך ישירה — אלא אם המקור "יושב" על מנוע חיפוש ועוד לא
    //    הגיע הזמן לבדוק שוב.
    const parkedOnGoogle = isSearchVia(st?.via) && !!st?.next_probe_at && new Date(st.next_probe_at).getTime() > Date.now();
    let probed = false;
    if (!parkedOnGoogle) {
      probed = true;
      let blocked = false;
      if (src.url !== st?.working_url) {
        const r = await tryFeed(src.url, src);
        if (r.ok && hasFresh(r.items)) return { ok: true, items: r.items, via: 'direct', workingUrl: src.url };
        if (r.ok) keepQuiet(r.items, 'direct', src.url);
        else fail('ישיר', r);
        // 403/429 = האתר חוסם אותנו. אין טעם לנסות עוד כתובות באותו אתר.
        blocked = !r.ok && (r.status === 401 || r.status === 403 || r.status === 429);
      }
      if (!blocked) {
        for (const alt of (src.altUrls || [])) {
          if (alt === st?.working_url) continue;
          const r = await tryFeed(alt, src);
          if (r.ok && hasFresh(r.items)) return { ok: true, items: r.items, via: 'alt', workingUrl: alt };
          if (r.ok) keepQuiet(r.items, 'alt', alt);
        }
        if (src.host) {
          const home = await httpGetText('https://www.' + src.host + '/', HTML_ACCEPT);
          if (home.ok) {
            for (const feedUrl of discoverFeedLinks(home.text, home.finalUrl)) {
              if (feedUrl === st?.working_url) continue;
              const r = await tryFeed(feedUrl, src);
              if (r.ok && hasFresh(r.items)) return { ok: true, items: r.items, via: 'discovered', workingUrl: feedUrl };
              if (r.ok) keepQuiet(r.items, 'discovered', feedUrl);
            }
            if (src.scrape) {
              const r = await scrapeSource(src, home.text, home.finalUrl);
              // הסריקה מצאה כתבות חדשות — עוברים אליה. לא מצאה, ויש פיד שעונה — נשארים עם הפיד.
              if (r.ok && (hasFresh(r.items) || !quiet)) {
                if (quiet) console.log('[fetch-car-news] ' + src.name + ': עובר לסריקת דף הבית — שם יש כתבות טריות');
                return { ok: true, items: r.items, via: 'scrape', workingUrl: home.finalUrl };
              }
              if (!r.ok) fail('סריקה', r);
            }
          } else {
            fail('דף הבית', home);
          }
        }
      }
    }

    // QUIET_1210: יש פיד שעונה — לא עוברים למנוע חיפוש רק כי אין היום כתבות חדשות.
    if (quiet) return quiet;

    // 3. מוצא אחרון: מנוע חיפוש.
    if (src.fallbackUrl) {
      const r = await trySearch(src.fallbackUrl, src);
      if (!r.ok && r.deferred) return { ok: false, deferred: true, items: [], via: null, workingUrl: null, error: r.error };
      const nextProbeAt = probed
        ? new Date(Date.now() + REPROBE_HOURS * 3600 * 1000).toISOString()
        : (st?.next_probe_at ?? null);
      if (r.ok) {
        if (probed) console.log('[fetch-car-news] ' + src.name + ': אין דרך ישירה (' + errors.join(' | ') + ') — ' + ENGINE_LABEL[r.engine || 'google'] + ' News');
        return { ok: true, items: r.items, via: r.engine || 'google', workingUrl: null, nextProbeAt };
      }
      fail('גיבוי', r);
      return { ok: false, items: [], via: 'google', workingUrl: null, error: errors.join(' | '), nextProbeAt };
    }
    return { ok: false, items: [], via: null, workingUrl: null, error: errors.join(' | ') || 'נכשל' };
  }

  // ─── הרצת המקורות בקבוצות מבוקרות ───
  const collected: FeedItem[] = [];
  const stateUpdates: any[] = [];

  async function runOne(src: NewsSource) {
    const outcome = await fetchSource(src);
    // נדחה בגלל תקרת החיפוש: לא נרשם כריצה, ולכן המקור יהיה ראשון בתור בפעם הבאה.
    if (outcome.deferred) return;
    const nowIso = new Date().toISOString();
    const prev = stateByName.get(src.name);
    // פריט מוסתר (דף שאינו כתבה) נשמר תמיד, גם אם ישן — כדי שלא יישלף שוב.
    const freshItems = outcome.items.filter((it) => !!it.hidden_reason || isFreshEnough(it.published_at));
    collected.push(...freshItems);
    const visibleCount = freshItems.filter((it) => !it.hidden_reason).length;
    results.push({
      source: src.name + (outcome.ok && isSearchVia(outcome.via) && !isGoogleUrl(src.url) ? ' ⟵ גיבוי' : ''),
      ok: outcome.ok, count: visibleCount, error: outcome.ok ? undefined : outcome.error, via: outcome.via || undefined,
    });
    stateUpdates.push({
      source_name: src.name,
      region: src.region,
      last_run_at: nowIso,
      last_ok_at: outcome.ok ? nowIso : (prev?.last_ok_at ?? null),
      last_count: visibleCount,
      last_error: outcome.ok ? null : (outcome.error || 'נכשל').slice(0, 300),
      consecutive_failures: outcome.ok ? 0 : (prev?.consecutive_failures || 0) + 1,
      via: outcome.via ?? prev?.via ?? null,
      working_url: outcome.ok ? outcome.workingUrl : (prev?.working_url ?? null),
      next_probe_at: outcome.nextProbeAt !== undefined ? outcome.nextProbeAt : (prev?.next_probe_at ?? null),
    });
  }

  const directSources = toRun.filter((s) => !usesGoogleNow(s));
  const googleSources = toRun.filter((s) => usesGoogleNow(s));

  async function runBatches(list: NewsSource[], size: number, delayMs: number) {
    for (let i = 0; i < list.length; i += size) {
      await Promise.all(list.slice(i, i + size).map(runOne));
      if (i + size < list.length) await sleep(delayMs);
    }
  }
  // ישירים: 6 יחד. חיפוש: הבקשות עצמן מרווחות בשער (trySearch).
  await Promise.all([runBatches(directSources, 6, 300), runBatches(googleSources, 2, 200)]);

  if (stateUpdates.length) {
    const { error } = await supabase.from('news_source_state').upsert(stateUpdates, { onConflict: 'source_name' });
    if (error) console.error('[fetch-car-news] שמירת מצב המקורות נכשלה: ' + error.message);
  }

  // מקור שהוסר מהרשימה: מוחקים את שורת המצב שלו, אחרת יוצג "בתקלה" לנצח.
  {
    const known = new Set(SOURCES.map((s) => s.name));
    const orphans = Array.from(stateByName.keys()).filter((n) => !known.has(n));
    if (orphans.length && orphans.length <= 5) {
      const { error } = await supabase.from('news_source_state').delete().in('source_name', orphans);
      if (error) console.error('[fetch-car-news] ניקוי מקורות שהוסרו נכשל: ' + error.message);
      else console.log('[fetch-car-news] נוקו מקורות שהוסרו מהרשימה: ' + orphans.join(', '));
    }
  }

  // שמירת השהיית מנועי החיפוש לריצות הבאות.
  if (cooldownChanged) {
    const { error } = await supabase.from('news_pipeline_config')
      .upsert({ key: 'search_cooldown', value: JSON.stringify(cooldown) }, { onConflict: 'key' });
    if (error) console.error('[fetch-car-news] שמירת השהיית מנועי החיפוש נכשלה: ' + error.message);
  }

  // ─── שמירת כותרות חדשות בלבד ───
  // ON CONFLICT DO NOTHING: כותרת שכבר שמורה לא נגעת בכלל — לא נדרסת ולא
  // מנותחת שוב. רק השורות החדשות חוזרות מהשמירה.
  const byLink = new Map<string, FeedItem>();
  for (const item of collected) if (!byLink.has(item.link)) byLink.set(item.link, item);
  const unique = Array.from(byLink.values());
  let totalNew = 0;
  for (const group of chunk(unique, 100)) {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('news_headlines')
      .upsert(
        group.map((item) => ({
          source_name: item.source_name,
          source_url: item.link,
          title: item.title,
          snippet: item.snippet,
          region: item.region,
          published_at: item.published_at,
          hidden_reason: item.hidden_reason ?? null,
          // דף שאינו כתבה לא צריך ניתוח — מסומן כבדוק מיד.
          ai_checked_at: item.hidden_reason ? nowIso : null,
        })),
        { onConflict: 'source_url', ignoreDuplicates: true },
      )
      .select('id');
    if (error) {
      console.error('[fetch-car-news] שמירת כותרות חדשות נכשלה: ' + error.message);
      saveErrors.push(error.message);
    } else {
      totalNew += (data || []).length;
    }
  }

  // ═══ ניתוח: כל כותרת שעוד לא נותחה (חדשה, או שהניתוח שלה נכשל בעבר) ═══
  const sinceIso = new Date(Date.now() - MAX_AGE_DAYS * 24 * 3600 * 1000).toISOString();
  const backlogLimit = opts.mode !== 'manual' ? BACKLOG_LIMIT_CRON : BACKLOG_LIMIT_MANUAL;
  let backlog: any[] = [];
  {
    const { data, error } = await supabase
      .from('news_headlines')
      .select('id,source_name,source_url,title,snippet,region,published_at')
      .is('ai_checked_at', null)
      .gte('fetched_at', sinceIso)
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(backlogLimit);
    if (error) {
      console.error('[fetch-car-news] קריאת כותרות לניתוח נכשלה: ' + error.message);
      saveErrors.push(error.message);
    } else {
      backlog = data || [];
    }
  }

  let creditDepleted = false;
  let analyzed = 0, hiddenNotCar = 0, hiddenAccident = 0, duplicatesMerged = 0, prefilteredCount = 0;

  async function callGemini(prompt: string, temperature: number): Promise<string | null> {
    if (creditDepleted) {
      const skipErr: any = new Error('נגמר הקרדיט — הקריאה בוטלה לפני יציאה לרשת');
      skipErr.status = 402;
      skipErr.creditDepleted = true;
      throw skipErr;
    }
    const res = await fetch(GEMINI_MODEL_URL + geminiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature, responseMimeType: 'application/json', maxOutputTokens: 8192 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error('[fetch-car-news] callGemini נכשל: HTTP ' + res.status + ' — ' + errText.slice(0, 400));
      const err: any = new Error('HTTP ' + res.status);
      err.status = res.status;
      err.body = errText;
      if (isCreditDepleted(res.status, errText)) {
        creditDepleted = true;
        err.creditDepleted = true;
        console.error('[fetch-car-news] נגמר הקרדיט ב-Gemini — מבטלים את שאר קריאות ה-AI בריצה הזו');
      }
      throw err;
    }
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  }

  async function runWithRetry(label: string, fn: () => Promise<boolean>): Promise<void> {
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (creditDepleted) return;
      try {
        if (await fn()) return;
      } catch (e: any) {
        if (e?.creditDepleted || e?.status === 402) return;
        const isRateLimit = e?.status === 429;
        console.error(`${label} — ניסיון ${attempt} נכשל${isRateLimit ? ' (429)' : ''}: ` + (e?.message || e));
        if (attempt < 3) {
          const suggested = isRateLimit ? extractRetryDelayMs(e?.body || '') : null;
          await sleep(suggested ?? (isRateLimit ? 3000 * attempt : 400 * attempt));
        }
        continue;
      }
      if (attempt < 3) await sleep(400 * attempt);
    }
    console.error(`${label} — נכשל בכל הניסיונות. הכותרות יישארו לא מנותחות וינותחו בריצה הבאה.`);
  }

  if (backlog.length && geminiKey) {
    // ─── 1. תרגום: כותרות עולמיות שעדיין באנגלית ───
    const toTranslate = backlog.filter((r) => r.region === 'world' && !/[\u05D0-\u05EA]/.test(r.title || ''));
    const translated = new Set<number>();
    const translateTasks = chunk(toTranslate, AI_CHUNK_SIZE_TRANSLATE).map((group) => () =>
      runWithRetry('תרגום קבוצת כותרות עולמיות', async () => {
        const prompt =
          'תרגם לעברית עיתונאית טבעית (לא תרגום מילולי נוקשה) את הכותרות והתקצירים הבאים, כל אחד בנפרד. ' +
          'זה חייב לכלול ממש את כל ' + group.length + ' הפריטים ברשימה, בלי לדלג על אף אחד. ' +
          'החזר JSON תקני בלבד — מערך באותו סדר ובאותו אורך בדיוק (' + group.length + ' איברים), ' +
          'במבנה [{"title":"...","snippet":"..."}]. בלי שום טקסט נוסף מסביב ובלי Markdown fences.\n\n' +
          JSON.stringify(group.map((r) => ({ title: r.title, snippet: r.snippet || '' })));
        const text = await callGemini(prompt, 0.3);
        if (!text) return false;
        let out: any;
        try { out = JSON.parse(stripJsonFences(text)); } catch { return false; }
        if (!Array.isArray(out) || out.length !== group.length) return false;
        group.forEach((r, i) => {
          if (out[i]?.title) { r.title = String(out[i].title); translated.add(r.id); }
          if (out[i]?.snippet) r.snippet = String(out[i].snippet).slice(0, 400);
        });
        return true;
      }));
    await mapWithConcurrency(translateTasks, GEMINI_CONCURRENCY, (task) => task());

    // כותרת עולמית שהתרגום שלה נכשל לא מנותחת עכשיו — תטופל בריצה הבאה,
    // כדי שלא תישמר לצמיתות באנגלית.
    const ready = backlog.filter((r) => !(r.region === 'world' && !/[\u05D0-\u05EA]/.test(r.title || '')));

    // ─── 2. כותרות קיימות להשוואה (איחוד כפילויות) ───
    const dupSince = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const existingByRegion: Record<string, { id: number; title: string; tokens: Set<string>; published_at: string | null }[]> = { il: [], world: [] };
    {
      const { data, error } = await supabase
        .from('news_headlines')
        .select('id,title,region,published_at')
        .gte('fetched_at', dupSince)
        .not('ai_checked_at', 'is', null)
        .is('hidden_reason', null)
        .is('duplicate_of', null)
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(400);
      if (error) console.error('[fetch-car-news] קריאת כותרות להשוואה נכשלה: ' + error.message);
      for (const row of (data || [])) {
        (existingByRegion[row.region] ||= []).push({ id: row.id, title: row.title, tokens: titleTokens(row.title), published_at: row.published_at });
      }
    }

    // ─── 3. ניתוח: חשיבות, רלוונטיות, תאונה סתמית, כפילות ───
    type Verdict = { score: number | null; reason: string | null; accident: boolean; isCar: boolean; dupRef: string | null };
    const verdicts = new Map<number, Verdict>();
    const refToId = new Map<string, number>(); // "E12" / "N7@chunk" → מזהה כותרת

    // SAVE_1129: סינון מוקדם בלי AI — ידיעה ממקור ישראלי כללי בלי שום מילת רכב.
    for (const r of ready) {
      if (r.region !== 'il' || SHOW_ALL.has(r.source_name)) continue;
      if (looksCarRelated((r.title || '') + ' ' + (r.snippet || ''))) continue;
      verdicts.set(r.id, { score: 1, reason: 'סינון מוקדם (בלי AI): אין בכותרת ובתקציר מילה שקשורה לרכב', accident: false, isCar: false, dupRef: null });
      prefilteredCount++;
    }

    const groups: any[][] = [];
    for (const region of ['il', 'world']) {
      for (const g of chunk(ready.filter((r) => r.region === region && !verdicts.has(r.id)), AI_CHUNK_SIZE)) groups.push(g);
    }

    const analyzeTasks = groups.map((group, gi) => () =>
      runWithRetry('ניתוח קבוצת כותרות', async () => {
        const region = group[0].region;
        // SAVE_1129: רק כותרות קיימות שחולקות לפחות מילה אחת עם הכותרות החדשות בקבוצה. הצעת כפילות בלי
        // מילה משותפת נדחית ממילא ב-plausibleDuplicate, כך שהשאר רק עלו כסף ולא שינו שום תוצאה.
        const groupTokens = new Set<string>();
        for (const r of group) for (const t of titleTokens(r.title)) groupTokens.add(t);
        const existing = (existingByRegion[region] || []).filter((e) => sharedCount(e.tokens, groupTokens) >= 1).slice(0, 70);
        const existingList = existing.map((e, i) => ({ k: 'E' + (i + 1), t: e.title }));
        const itemList = group.map((r, i) => ({ k: 'N' + (i + 1), title: r.title, snippet: (r.snippet || '').slice(0, 220), source: r.source_name }));
        const prompt =
          'אתה עורך חדשות רכב ותיק באתר חדשות רכב ישראלי. עבור כל פריט ברשימה "items" קבע חמישה דברים:\n\n' +
          '1. is_car — האם זו ידיעה שמתאימה לאתר חדשות רכב. true: דגמים, יצרנים, יבואנים, מחירי רכב, מיסוי רכב, ' +
          'דלק וטעינה, רכב חשמלי, רישוי, חוקי תנועה ואכיפה, בטיחות בדרכים, כבישים ותשתיות תחבורה, תחבורה ציבורית, ' +
          'אופנועים, משאיות, ספורט מוטורי, טכנולוגיית רכב. false: כל ידיעה שבה רכב רק מוזכר אגב או לא מוזכר בכלל ' +
          '(פיגוע, פלילים, פוליטיקה, ביטחון, רכילות וסלבס, כלכלה כללית, הייטק שאינו רכב, ספורט שאינו מוטורי, דת, בריאות).\n' +
          '2. score — חשיבות עיתונאית 1 עד 5: 5 = ריקול/בטיחות/אירוע דחוף, 4 = השקת דגם חדש לגמרי או בלעדיות משמעותית, ' +
          '3 = חדשות משמעותיות אך לא דחופות (עדכון דגם, שינוי תקינה, מחירים), 2 = עדכון שולי, 1 = תוכן שיווקי/כללי. ' +
          'לפריט ש-is_car=false תן 1.\n' +
          '3. reason — נימוק קצר בעברית, עד 15 מילים.\n' +
          '4. is_plain_accident — true רק לידיעה על תאונת דרכים רגילה, בלי קשר לפגם ברכב או ליצרן ובלי חריגות מיוחדת. ' +
          'תאונה חריגה, או תאונה שקשורה לפגם/ריקול/מערכת נהיגה אוטונומית = false. כל ידיעה שאינה תאונה = false.\n' +
          '5. dup_of — אם הפריט מדווח על אותו אירוע חדשותי ספציפי בדיוק כמו כותרת אחרת (אותה השקה, אותה הודעה, אותו ' +
          'אירוע — לא רק אותו נושא כללי או אותו יצרן), החזר את המפתח שלה: מפתח מרשימת "existing" (למשל "E4") או מפתח ' +
          'של פריט מוקדם יותר ב-"items" (למשל "N2"). אחרת null. במקרה של ספק — null.\n\n' +
          'החזר JSON תקני בלבד: מערך באותו סדר ובאותו אורך בדיוק כמו "items" (' + group.length + ' איברים), במבנה ' +
          '[{"is_car":true,"score":3,"reason":"...","is_plain_accident":false,"dup_of":null}]. בלי טקסט נוסף.\n\n' +
          JSON.stringify({ existing: existingList, items: itemList });
        const text = await callGemini(prompt, 0.2);
        if (!text) return false;
        let out: any;
        try { out = JSON.parse(stripJsonFences(text)); } catch { return false; }
        if (!Array.isArray(out) || out.length !== group.length) return false;
        existing.forEach((e, i) => refToId.set(gi + ':E' + (i + 1), e.id));
        group.forEach((r, i) => refToId.set(gi + ':N' + (i + 1), r.id));
        group.forEach((r, i) => {
          const o = out[i] || {};
          const s = Number(o.score);
          const dup = typeof o.dup_of === 'string' && /^[EN]\d+$/.test(o.dup_of.trim()) ? gi + ':' + o.dup_of.trim() : null;
          verdicts.set(r.id, {
            score: s >= 1 && s <= 5 ? Math.round(s) : null,
            reason: o.reason ? String(o.reason).slice(0, 200) : null,
            accident: o.is_plain_accident === true,
            // אתר רכב טהור: הכותרת תמיד רלוונטית, גם אם המודל טעה.
            isCar: SHOW_ALL.has(r.source_name) ? true : o.is_car !== false,
            ...(ALWAYS_VISIBLE.has(r.source_name) ? { accident: false } : {}),
            dupRef: dup,
          });
        });
        return true;
      }));
    await mapWithConcurrency(analyzeTasks, GEMINI_CONCURRENCY, (task) => task());

    // ─── 4. קיבוץ כפילויות ───
    // עוברים מהישנה לחדשה, כך שהכותרת הראשונה שפורסמה היא תמיד הראשית.
    const done = ready.filter((r) => verdicts.has(r.id));
    const time = (r: any) => (r.published_at ? new Date(r.published_at).getTime() : Date.now());
    const ordered = done.slice().sort((a, b) => time(a) - time(b));
    const tokensById = new Map<number, Set<string>>();
    for (const region of ['il', 'world']) for (const e of (existingByRegion[region] || [])) tokensById.set(e.id, e.tokens);
    for (const r of done) tokensById.set(r.id, titleTokens(r.title));

    const duplicateOf = new Map<number, number>();
    const primaries: Record<string, number[]> = {
      il: (existingByRegion.il || []).map((e) => e.id),
      world: (existingByRegion.world || []).map((e) => e.id),
    };
    const primarySet = new Set<number>([...primaries.il, ...primaries.world]);
    const reverseHints = new Map<number, number>(); // מזהה מאוחר → מזהה מוקדם שהצביע עליו
    const rootOf = (id: number): number => {
      let cur = id, hops = 0;
      while (duplicateOf.has(cur) && hops++ < 10) cur = duplicateOf.get(cur)!;
      return cur;
    };

    for (const r of ordered) {
      const v = verdicts.get(r.id)!;
      if (!v.isCar || v.accident) continue; // מוסתרת ממילא
      const myTokens = tokensById.get(r.id)!;
      let target: number | null = null;

      // א. הצעה של Gemini — רק אם עוברת בדיקת שפיות.
      if (v.dupRef) {
        const proposed = refToId.get(v.dupRef);
        if (proposed && proposed !== r.id) {
          const theirs = tokensById.get(proposed);
          if (theirs && plausibleDuplicate(myTokens, theirs)) {
            if (primarySet.has(rootOf(proposed))) target = rootOf(proposed);
            else reverseHints.set(proposed, r.id); // הכותרת השנייה עוד לא עובדה
          }
        }
      }
      // ב. כותרת מאוחרת יותר שהצביעה עלינו.
      if (target === null && reverseHints.has(r.id)) {
        const earlier = rootOf(reverseHints.get(r.id)!);
        if (earlier !== r.id && primarySet.has(earlier)) target = earlier;
      }
      // ג. התאמה מילולית חזקה.
      if (target === null) {
        for (const pid of primaries[r.region] || []) {
          if (pid === r.id) continue;
          const theirs = tokensById.get(pid);
          if (theirs && lexicalDuplicate(myTokens, theirs)) { target = pid; break; }
        }
      }

      // CARTUBE_1210: מקור "תמיד מוצג" לא הופך לכפילות של מקור אחר.
      if (target !== null && target !== r.id && !ALWAYS_VISIBLE.has(r.source_name)) {
        duplicateOf.set(r.id, target);
      } else {
        (primaries[r.region] ||= []).push(r.id);
        primarySet.add(r.id);
      }
    }

    // ─── 5. שמירת התוצאות ───
    const nowIso = new Date().toISOString();
    const updates = done.map((r) => {
      const v = verdicts.get(r.id)!;
      const hidden = v.accident ? 'accident' : (!v.isCar ? 'not_car' : null);
      if (hidden === 'accident') hiddenAccident++;
      if (hidden === 'not_car') hiddenNotCar++;
      const dup = hidden ? null : (duplicateOf.get(r.id) ?? null);
      if (dup) duplicatesMerged++;
      return {
        source_url: r.source_url,
        source_name: r.source_name,
        region: r.region,
        title: r.title,
        snippet: r.snippet,
        importance_score: v.score,
        importance_reason: v.reason,
        hidden_reason: hidden,
        duplicate_of: dup,
        ai_checked_at: nowIso,
      };
    });
    for (const group of chunk(updates, 50)) {
      const { error } = await supabase.from('news_headlines').upsert(group, { onConflict: 'source_url' });
      if (error) {
        console.error('[fetch-car-news] שמירת תוצאות הניתוח נכשלה: ' + error.message);
        saveErrors.push(error.message);
      } else {
        analyzed += group.length;
      }
    }

    // כותרת עולמית שתורגמה אבל הניתוח שלה נכשל: שומרים לפחות את התרגום.
    const translatedOnly = backlog.filter((r) => translated.has(r.id) && !verdicts.has(r.id));
    for (const group of chunk(translatedOnly, 50)) {
      const { error } = await supabase.from('news_headlines').upsert(
        group.map((r) => ({ source_url: r.source_url, source_name: r.source_name, region: r.region, title: r.title, snippet: r.snippet })),
        { onConflict: 'source_url' },
      );
      if (error) console.error('[fetch-car-news] שמירת תרגום נכשלה: ' + error.message);
    }
  }

  if (creditDepleted) {
    results.unshift({ source: '⚠️ Gemini — נגמר הקרדיט', ok: false, count: 0, error: GEMINI_CREDIT_MESSAGE });
  }

  const report = {
    success: true,
    mode: opts.mode,
    creditDepleted,
    error: creditDepleted ? GEMINI_CREDIT_MESSAGE : undefined,
    results,
    sourcesRun: toRun.length,
    skippedRecent,
    totalFetched: collected.length,
    totalNew,
    totalProcessed: totalNew, // תאימות לפאנל הישן
    analyzed,
    pendingAnalysis: Math.max(0, backlog.length - analyzed),
    hiddenNotCar,
    prefiltered: prefilteredCount,
    hiddenAccident,
    duplicatesMerged,
    searchRequests,
    searchEngines: { bing: engineDown.bing ? 'paused' : 'ok', google: engineDown.google ? 'paused' : 'ok' },
    saveErrors: saveErrors.length ? saveErrors : undefined,
    tookMs: Date.now() - startedAt,
  };
  console.log('[fetch-car-news] ' + opts.mode + ': ' + toRun.length + ' מקורות, ' + totalNew + ' חדשות, ' +
    analyzed + ' נותחו, ' + hiddenNotCar + ' לא-רכב (' + prefilteredCount + ' בסינון מוקדם בלי AI), ' + hiddenAccident + ' תאונות, ' +
    duplicatesMerged + ' כפילויות, ' + searchRequests + ' בקשות חיפוש' +
    (engineDown.bing ? ', Bing בהשהיה' : '') + (engineDown.google ? ', Google בהשהיה' : '') + ', ' + report.tookMs + 'ms');
  return report;
}

// ═══════════════════════════════════════════════════════════════════════════════
// נקודת הכניסה
// ═══════════════════════════════════════════════════════════════════════════════

if (typeof Deno !== 'undefined' && Deno.serve) Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const supabase = createClient(supabaseUrl, serviceKey);

    let body: any = {};
    try { body = await req.json(); } catch { /* אין body — מרעננים הכול */ }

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

    // ─── בדיקה מוקדמת: האם מבנה הנתונים של גרסה 2 קיים ───
    {
      const { error } = await supabase.from('news_headlines').select('id,ai_checked_at,hidden_reason,duplicate_of').limit(1);
      if (error) {
        return jsonResponse({
          error: 'מבנה הנתונים של גרסה 2 חסר. יש להריץ קודם את הקובץ news-v2-1-schema.sql ב-SQL Editor. (' + error.message + ')',
        }, 500);
      }
    }

    const region: 'il' | 'world' | null = body && (body.region === 'il' || body.region === 'world') ? body.region : null;

    if (isCron) {
      // ריצת רקע: עונים מיד וממשיכים לעבוד, כדי שהתזמון לא יחכה על חיבור פתוח.
      const bgMode: 'cron' | 'fast' = body?.mode === 'fast' ? 'fast' : 'cron';
      const work = runPipeline(supabase, geminiKey, { mode: bgMode, region })
        .catch((e) => console.error('[fetch-car-news] ריצת רקע נכשלה: ' + String(e)));
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
        EdgeRuntime.waitUntil(work);
        return jsonResponse({ started: true, mode: bgMode }, 202);
      }
      await work;
      return jsonResponse({ started: true, mode: bgMode, waited: true });
    }

    const report = await runPipeline(supabase, geminiKey, { mode: 'manual', region });
    return jsonResponse(report);
  } catch (e) {
    return jsonResponse({ error: String(e) }, 500);
  }
});

// לבדיקות מקומיות בלבד (לא משפיע על הריצה ב-Supabase)
(globalThis as any).__fetchCarNewsTest = { runPipeline, parseRSS, bingFromGoogle, unwrapBingLink, siteOfQuery, looksLikeCarNews, SOURCES };
