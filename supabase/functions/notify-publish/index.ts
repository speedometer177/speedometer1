// SECURITY-FIX: 2026-12-20-admin (רק המנהל speedometer177@gmail.com, לא כל משתמש מחובר)
// supabase/functions/notify-publish/index.ts
//
// נקראת מיד אחרי שכתבה מתפרסמת (מ-app.js, publishArticle). התפקיד המקורי
// היה להפעיל repository_dispatch ל-GitHub כדי לזרז את בניית הדף הסטטי
// במקום לחכות לריצה המתוזמנת.
//
// עדכון 30.8.2026: התגלה שקיים כבר trigger בפוסטגרס
// (trigger_notify_github_build, על AFTER INSERT/UPDATE בטבלת articles)
// שמפעיל בדיוק את אותו repository_dispatch (event_type: 'article-changed')
// באופן אוטומטי, מיידי, ובלתי תלוי בקוד הלקוח — הוא רץ ברמת בסיס הנתונים
// ולכן מכסה כל דרך שבה כתבה נוצרת או מתעדכנת, גם נתיבים עתידיים שלא
// עוברים דרך הכפתור הזה. שני המנגנונים היו יורים build כפול על כל פרסום,
// מה שבזבז ריצות GitHub Actions מיותרות.
//
// ההחלטה: משאירים את ה-trigger בפוסטגרס כמקור האמת היחיד (כי הוא המקיף
// והאמין מבין השניים), והפונקציה הזו הפכה ל-no-op לגבי ה-dispatch עצמו —
// היא עדיין עונה בהצלחה ללקוח (כדי לא לשבור את app.js), אבל לא שולחת שום
// קריאה כפולה ל-GitHub. אם בעתיד ה-trigger בפוסטגרס יוסר, אפשר להחזיר את
// הקריאה בקובץ הזה (הגרסה הקודמת שמורה למטה כהערה).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // אימות: רק מנהל מחובר (עם JWT תקף) יכול לקרוא לפונקציה הזו
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user || (userData.user.email || '').toLowerCase() !== 'speedometer177@gmail.com') {
      return new Response(JSON.stringify({ error: 'לא מזוהה כמנהל מחובר' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    let body: { articleId?: number | string };
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: 'גוף הבקשה חייב להיות JSON עם articleId' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    if (!body?.articleId) {
      return new Response(JSON.stringify({ error: 'חסר articleId בגוף הבקשה' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // בכוונה לא שולחים כאן repository_dispatch — ה-trigger בפוסטגרס
    // (trigger_notify_github_build) כבר עשה את זה אוטומטית ברגע ששורת
    // הכתבה נכתבה/עודכנה בטבלת articles, לפני שהקריאה הזו בכלל הגיעה.
    return new Response(JSON.stringify({
      success: true,
      message: 'הבנייה כבר הופעלה אוטומטית על ידי ה-trigger בבסיס הנתונים',
    }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});

/* גרסה קודמת (עד 30.8.2026) — שלחה repository_dispatch כפול, שמור לעיון בלבד:

const GITHUB_REPO = 'speedometer177/speedometer1';
...
const ghRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/dispatches`, {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ' + githubToken,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    event_type: 'article-changed',
    client_payload: { articleId: String(articleId) },
  }),
});
*/

