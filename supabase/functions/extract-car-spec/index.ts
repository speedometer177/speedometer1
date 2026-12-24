// SECURITY-FIX: 2026-12-20-admin (רק המנהל speedometer177@gmail.com, לא כל משתמש מחובר)
// supabase/functions/extract-car-spec/index.ts  —  גרסה 2.2 (07.12.2026): תיקון JSON פגום מ-Gemini + ניסיון חוזר
//
// שלב 1 מתוך 2 בזרימת "הוספת רכב חדש" בפאנל הניהול (טאב "רכבים"): לוקח car_draft עם source_file_url
// (גיליון מפרט רשמי - PDF/תמונה ב-bucket הפרטי car-spec-sheets), Gemini קורא את הקובץ בפועל
// ומחלץ שדות מובנים. אחרי החילוץ הקוד (לא ה-AI) מנקה את הפלט: טיפוסים, טווחים, שדות מוכרים בלבד.
//
// מה חדש בגרסה 2: כל גרסה (trim) היא יחידה מלאה ועצמאית עם כל נתוני המפרט שלה — מנוע (תצורה, נפח,
// הספק ומומנט עם סל"ד), מערכת חשמלית/מייל-היבריד, ביצועים, הינע, מידות ומשקלים, צריכה, זיהום ובטיחות.
// אלה מזינים את עמוד "מפרט טכני מלא" באתר. נשמרים בתוך trims (jsonb) — בלי שינוי סכמה.
//
// מה חדש בגרסה 2.1 (BILLING_402): כש-Gemini מחזיר HTTP 402 ("prepayment credits are depleted") הפונקציה
// כבר לא אומרת "ייתכן שהקובץ פגום" — היא מחזירה 402 עם הודעה שהקרדיט נגמר ואיפה טוענים אותו, בלי ניסיונות חוזרים.
//
// מה חדש בגרסה 2.2 (JSON_REPAIR, 07.12.2026): תקלת 502 "Gemini החזיר תשובה שאינה JSON תקני" (CUPRA Leon, טיוטה 30).
// Gemini כתב בתוך ערכי טקסט קיצורים עבריים עם מירכאות רגילות (כ"ס, סמ"ק, קג"מ) — מה ששובר את ה-JSON.
// (1) הפרומפט מחייב גרשיים עבריים ״ בתוך טקסט; (2) repairJson מתקן מירכאות תועות, ירידות שורה בתוך ערך ופסיקים מיותרים;
// (3) אם עדיין לא תקין — ניסיון חוזר אחד מול Gemini; (4) הלוג מציג את השגיאה המדויקת ואת הטקסט סביב מקום השבירה.
//
// חוק עליון (ללא שינוי): אפס המצאה. שדה שלא מופיע במפורש במסמך = null. אסור לחשב/לסכם בעצמך.
// זו טיוטה בלבד (car_drafts) — שום דבר לא מתפרסם עד שהמנהל מאשר.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const SPEC_BUCKET = 'car-spec-sheets';

// ═══ סכמה וניקוי — זהה ב-verify-car-spec ═══
// ═══ סכמת המפרט המלא — מקור אמת יחיד לחילוץ, לבדיקה ולניקוי (גרסה 2, 30.10.2026) ═══
// כל גרסה (trim) היא יחידה עצמאית ומלאה: מכילה את כל הערכים שלה, גם אם הם זהים לגרסאות אחרות.
// t = 'int' | 'num' | 'str' | 'list'. min/max = טווח הגיוני (ערך מחוצה לו → אזהרה בבדיקה, לא מחיקה).
// מומנט (05.11.2026): כל שדות המומנט נשמרים בקג״מ — מוסכמת האתר והמפרטים בישראל. המפתחות *_nm נשארו בשמם
// לתאימות לאחור, אבל הערך בהם בקג״מ. גרסה שנשמרה כך מסומנת tu:'kgm'.
const TRIM_KEYS: Record<string, { t: string; min?: number; max?: number; he: string }> = {
  name: { t: 'str', he: 'שם הגרסה' },
  model_code: { t: 'str', he: 'קוד דגם' },
  price: { t: 'int', min: 20000, max: 5000000, he: 'מחיר' },
  powertrain: { t: 'str', he: 'סוג הנעה (מנוע)' },
  engine: { t: 'str', he: 'תיאור מנוע' },
  engine_layout: { t: 'str', he: 'תצורה / מס׳ בוכנות' },
  displacement_cc: { t: 'int', min: 600, max: 8500, he: 'נפח מנוע (סמ״ק)' },
  horsepower: { t: 'int', min: 40, max: 2000, he: 'הספק מנוע בעירה / הספק (כ״ס)' },
  hp_rpm: { t: 'str', he: 'סל״ד הספק מרבי' },
  torque: { t: 'num', min: 5, max: 260, he: 'מומנט (קג״מ)' },
  torque_rpm: { t: 'str', he: 'סל״ד מומנט מרבי' },
  electric_hp: { t: 'int', min: 5, max: 2000, he: 'הספק מנוע חשמלי (כ״ס)' },
  electric_nm: { t: 'num', min: 1, max: 260, he: 'מומנט מנוע חשמלי (קג״מ)' },
  system_hp: { t: 'int', min: 40, max: 2500, he: 'הספק משולב (כ״ס)' },
  system_nm: { t: 'num', min: 5, max: 310, he: 'מומנט משולב (קג״מ)' },
  boost_hp: { t: 'int', min: 1, max: 100, he: 'תוספת הספק מייל-היבריד (כ״ס)' },
  boost_nm: { t: 'num', min: 0.1, max: 41, he: 'תוספת מומנט מייל-היבריד (קג״מ)' },
  acceleration_0_100: { t: 'num', min: 1.5, max: 30, he: 'תאוצה 0-100 (שנ׳)' },
  top_speed: { t: 'int', min: 80, max: 450, he: 'מהירות מרבית (קמ״ש)' },
  battery_capacity_kwh: { t: 'num', min: 0.5, max: 250, he: 'קיבולת סוללה (קוט״ש)' },
  range_ev: { t: 'int', min: 5, max: 1200, he: 'טווח חשמלי (ק״מ)' },
  range_total: { t: 'int', min: 200, max: 2500, he: 'טווח כולל חשמל + דלק (ק״מ)' },
  battery_chemistry: { t: 'str', he: 'סוג תאי הסוללה' },
  charge_ac_kw: { t: 'num', min: 1, max: 44, he: 'הספק טעינה AC (קו״ט)' },
  charge_ac_time: { t: 'str', he: 'זמן טעינה AC' },
  charge_dc_kw: { t: 'num', min: 10, max: 1000, he: 'הספק טעינה DC (קו״ט)' },
  charge_dc_time: { t: 'str', he: 'זמן טעינה DC' },
  drive_type: { t: 'str', he: 'הנעה' },
  transmission: { t: 'str', he: 'תיבת הילוכים' },
  length: { t: 'int', min: 2400, max: 6500, he: 'אורך (מ״מ)' },
  width: { t: 'int', min: 1400, max: 2600, he: 'רוחב (מ״מ)' },
  width_mirrors: { t: 'int', min: 1500, max: 2800, he: 'רוחב כולל מראות (מ״מ)' },
  height: { t: 'int', min: 1000, max: 2500, he: 'גובה (מ״מ)' },
  wheelbase: { t: 'int', min: 1700, max: 4200, he: 'מרחק סרנים (מ״מ)' },
  ground_clearance: { t: 'int', min: 80, max: 400, he: 'מרווח גחון (מ״מ)' },
  weight: { t: 'int', min: 500, max: 4500, he: 'משקל עצמי (ק״ג)' },
  gross_weight: { t: 'int', min: 700, max: 5500, he: 'משקל כולל מורשה (ק״ג)' },
  trunk_volume: { t: 'int', min: 20, max: 3000, he: 'תא מטען (ליטר)' },
  trunk_volume_max: { t: 'int', min: 100, max: 5000, he: 'תא מטען מרבי, מושבים מקופלים (ליטר)' },
  frunk_volume: { t: 'int', min: 5, max: 300, he: 'תא מטען קדמי (ליטר)' },
  drag_coefficient: { t: 'num', min: 0.15, max: 0.6, he: 'מקדם גרר (Cd)' },
  turning_circle: { t: 'num', min: 7, max: 16, he: 'קוטר סיבוב (מטר)' },
  turning_radius: { t: 'num', min: 3, max: 8.5, he: 'רדיוס סיבוב (מטר)' },
  fuel_tank: { t: 'int', min: 10, max: 150, he: 'מיכל דלק (ליטר)' },
  towing_unbraked: { t: 'int', min: 100, max: 2000, he: 'גרירה ללא בלמים (ק״ג)' },
  towing_braked: { t: 'int', min: 200, max: 4500, he: 'גרירה עם בלמים (ק״ג)' },
  seats: { t: 'int', min: 1, max: 9, he: 'מושבים' },
  tires: { t: 'str', he: 'צמיגים' },
  fuel_consumption: { t: 'str', he: 'צריכת דלק (ל׳/100 ק״מ)' },
  electric_consumption: { t: 'num', min: 50, max: 400, he: 'צריכת חשמל (וואט־שעה/ק״מ)' },
  pollution_index: { t: 'int', min: 1, max: 15, he: 'דרגת זיהום (1-15)' },
  safety_level: { t: 'int', min: 0, max: 8, he: 'רמת אבזור בטיחותי (0-8)' },
  airbags: { t: 'int', min: 0, max: 20, he: 'כריות אוויר' },
  safety_rating: { t: 'str', he: 'דירוג בטיחות (טקסט)' },
  notable_features: { t: 'list', he: 'אבזור ייחודי לגרסה' },
};
// שדות ברמת הרכב שמוצגים כעמודות בטבלה (cars). ערכם = ערך הגרסה הבסיסית (הראשונה במסמך).
const CAR_NUM_KEYS: Record<string, string> = {
  year: 'int', price: 'int', price_top: 'int', horsepower: 'int', torque: 'num', acceleration_0_100: 'num', top_speed: 'int',
  range_ev: 'int', battery_capacity_kwh: 'num', trunk_volume: 'int', weight: 'int', length: 'int', width: 'int', height: 'int',
  pollution_index: 'int', seats: 'int', wheelbase: 'int', ground_clearance: 'int', towing_capacity: 'int', charge_ac_kw: 'num', charge_dc_kw: 'num',
};
// ערכים שמועתקים מהגרסה הבסיסית לרמת הרכב אם החילוץ השאיר אותם ריקים ברמת הרכב (אותו נתון מהמסמך — לא המצאה)
const BASE_COPY = ['engine', 'horsepower', 'torque', 'acceleration_0_100', 'top_speed', 'range_ev', 'battery_capacity_kwh', 'fuel_consumption',
  'transmission', 'drive_type', 'trunk_volume', 'weight', 'length', 'width', 'height', 'tires', 'pollution_index', 'seats', 'wheelbase',
  'ground_clearance', 'charge_ac_kw', 'charge_dc_kw', 'charge_dc_time', 'powertrain', 'price'];
const POWERTRAINS = ['petrol', 'diesel', 'mhev', 'hev', 'phev', 'erev', 'ev'];

// "1,999" → 1999 · "19.53" → 19.53 · "204 כ״ס" → 204 · "abc" → null.  אין עיגול מעבר לשלם עבור שדה שלם.
function toNum(v: unknown, kind: string): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? (kind === 'int' ? Math.round(v) : v) : null;
  const s = String(v).replace(/[,\s]/g, '').match(/^-?\d+(\.\d+)?/);
  if (!s) return null;
  const n = Number(s[0]);
  return isFinite(n) ? (kind === 'int' ? Math.round(n) : n) : null;
}
// מומנט → קג״מ. ערך שכתוב בקג״מ נשמר כמו שהוא; ערך בנ״מ מומר ומעוגל לספרה אחת. היחידה נלקחת ממה שכתוב במסמך (torque_unit שה-AI מדווח), לא מניחוש.
// רק אם היחידה לא דווחה: ערך של 100 ומעלה הוא בוודאות נ״מ (אין רכב סדרתי עם 100 קג״מ בתוך מנוע בעירה בודד בטווח הזה).
const NM_PER_KGM = 9.80665;
const TORQUE_KEYS = ['torque', 'electric_nm', 'system_nm', 'boost_nm'];
function unitOf(u: unknown): 'kgm' | 'nm' | null {
  const s = String(u ?? '').toLowerCase().replace(/[\s.·\-״"׳']/g, '');
  if (!s) return null;
  if (/^(kgm|kgfm|קגמ|kg)$/.test(s) || s.includes('kg') || s.includes('קג')) return 'kgm';
  if (/^(nm|נמ|newton)/.test(s) || s === 'n' ) return 'nm';
  return null;
}
function toKgm(v: unknown, unit: unknown): number | null {
  const n = toNum(v, 'num');
  if (n === null) return null;
  const u = unitOf(unit) ?? (n >= 100 ? 'nm' : 'kgm');
  return u === 'nm' ? Math.round(n / NM_PER_KGM * 10) / 10 : n; // קג״מ נשמר בדיוק כפי שכתוב (למשל 28.55)
}
function toStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s && !/^(null|n\/a|none|-|—)$/i.test(s) ? s : null;
}
function toList(v: unknown): string[] {
  return Array.isArray(v) ? v.map(toStr).filter((x): x is string => !!x) : [];
}

// ניקוי דטרמיניסטי של פלט ה-AI: טיפוסים נכונים, אין מפתחות זרים, כל גרסה מסומנת v:2
// סוג הנעה (09.11.2026): מנרמלים לערך אחיד, ואם השדה ריק — מחפשים אותו בטקסט שכבר חולץ מהמסמך עצמו
// (מנוע, אבזור, הערות). זה לא ניחוש: רק ביטוי מפורש כמו "הנעה קדמית", AWD, Dual Motor, xDrive.
function normDrive(v: unknown): string | null {
  const s = toStr(v); if (!s) return null;
  if (/כפול|4\s*[x×]\s*4|AWD|4WD|לכל הגלגלים|Dual[\s-]?Motor|4MOTION|xDrive|quattro|e-?4ORCE|ALL4|Symmetrical/i.test(s)) return 'כפולה';
  if (/קדמ|קידמ|FWD/i.test(s)) return 'קדמית';
  if (/אחור|RWD/i.test(s)) return 'אחורית';
  return s;
}
function inferDrive(text: string): string | null {
  const t = String(text || '');
  if (/הנעה\s*(?:כפולה|4\s*[x×]\s*4|לכל הגלגלים)|\bAWD\b|\b4WD\b|\b4x4\b|Dual[\s-]?Motor|4MOTION|xDrive|quattro|e-?4ORCE|ALL4|שני מנועים חשמליים|מנוע חשמלי (?:קדמי ואחורי|בכל סרן)/i.test(t)) return 'כפולה';
  if (/הנעה\s*קדמית|\bFWD\b|מנוע (?:חשמלי )?(?:קדמי|על הסרן הקדמי)/i.test(t)) return 'קדמית';
  if (/הנעה\s*אחורית|\bRWD\b|מנוע (?:חשמלי )?(?:אחורי|על הסרן האחורי)/i.test(t)) return 'אחורית';
  return null;
}
function sanitizeExtraction(raw: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = Object.assign({}, raw);
  for (const [k, kind] of Object.entries(CAR_NUM_KEYS)) if (k in out && k !== 'torque') out[k] = toNum(out[k], kind);
  const firstTrimUnit = Array.isArray(raw.trims) && raw.trims[0] ? raw.trims[0].torque_unit : null;
  if ('torque' in out) out.torque = toKgm(out.torque, raw.torque_unit ?? firstTrimUnit);
  delete out.torque_unit;
  for (const k of ['colors', 'features', 'safety_features']) out[k] = toList(out[k]);
  if (out.powertrain != null) { const p = String(out.powertrain).trim().toLowerCase(); out.powertrain = POWERTRAINS.includes(p) ? p : null; }
  if (out.fuel_consumption != null) out.fuel_consumption = toStr(out.fuel_consumption);
  const trims = (Array.isArray(raw.trims) ? raw.trims : []).map((t: any) => {
    if (!t || typeof t !== 'object') return null;
    const o: Record<string, any> = { v: 2, tu: 'kgm' };
    for (const [k, d] of Object.entries(TRIM_KEYS)) {
      const val = t[k];
      if (TORQUE_KEYS.includes(k)) o[k] = toKgm(val, t.torque_unit ?? raw.torque_unit);
      else if (d.t === 'int' || d.t === 'num') o[k] = toNum(val, d.t);
      else if (d.t === 'list') o[k] = toList(val);
      else o[k] = toStr(val);
    }
    if (o.powertrain) { const p = String(o.powertrain).toLowerCase(); o.powertrain = POWERTRAINS.includes(p) ? p : null; }
    o.drive_type = normDrive(o.drive_type) ?? inferDrive([o.engine, o.engine_layout, o.transmission, t.drive_note].concat(o.notable_features || []).join(' | '));
    // קוטר סיבוב של פחות מ-7 מטר לא קיים ברכב נוסעים — זה רדיוס שסווג לשדה הלא נכון
    if (o.turning_circle != null && o.turning_circle < 7 && o.turning_radius == null) { o.turning_radius = o.turning_circle; o.turning_circle = null; }
    return o.name ? o : null;
  }).filter(Boolean);
  out.trims = trims;
  // סוג הנעה ברמת הרכב: מהשדה, מהגרסה הבסיסית, או מכל הטקסט במסמך (אבזור, תיאור). אם אף גרסה לא קיבלה ערך משלה —
  // הערך שנמצא חל על כולן (מסמך שכותב "הנעה קדמית" פעם אחת לכל הדגם).
  const eqText = ((raw.equipment && raw.equipment.groups) || []).concat((raw.equipment && raw.equipment.packages) || [])
    .reduce((a: string[], g: any) => a.concat(Array.isArray(g?.items) ? g.items : []), []);
  const docDrive = normDrive(out.drive_type) ?? (trims[0] && trims[0].drive_type) ?? inferDrive([out.engine, out.transmission, out.description].concat(out.features || [], out.safety_features || [], eqText).join(' | '));
  out.drive_type = docDrive;
  if (docDrive && trims.length && trims.every((t: any) => t.drive_type == null)) trims.forEach((t: any) => { t.drive_type = docDrive; });
  // רמת הרכב = הגרסה הבסיסית. משלימים רק שדה שהחילוץ השאיר ריק, מאותו ערך שכבר חולץ מהמסמך.
  const base = trims[0];
  if (base) for (const k of BASE_COPY) if ((out[k] === null || out[k] === undefined || out[k] === '') && base[k] != null) out[k] = base[k];
  // מחיר עליון = המחיר הגבוה מבין הגרסאות, רק אם כל המחירים חולצו מהמסמך
  const prices = trims.map((t: any) => t.price).filter((p: any) => p != null);
  if (out.price_top == null && prices.length > 1) out.price_top = Math.max(...prices);
  if (prices.length && out.price != null && prices.length === trims.length) out.price = Math.min(...prices);
  if (base && base.towing_braked != null && out.towing_capacity == null) out.towing_capacity = base.towing_braked;
  // הספק הרכב (כרטיסים, השוואה, סינון) = הספק מרבי של הגרסה הבסיסית: משולב אם כתוב; ברכב חשמלי/מאריך טווח —
  // המנוע החשמלי שמניע את הגלגלים (לא מחולל הבנזין); אחרת החזק מבין מנוע הבעירה והחשמלי
  if (base) {
    const pt = base.powertrain || out.powertrain;
    const mp = base.system_hp ?? ((pt === 'ev' || pt === 'erev') ? (base.electric_hp ?? base.horsepower)
      : (base.horsepower != null && base.electric_hp != null ? Math.max(base.horsepower, base.electric_hp) : (base.horsepower ?? base.electric_hp)));
    if (mp != null && (out.horsepower == null || mp > out.horsepower)) out.horsepower = mp;
  }
  return out;
}

// טווחים הגיוניים — מחזיר רשימת אזהרות (לא משנה ערכים)
function rangeIssues(d: Record<string, any>): { field: string; text: string }[] {
  const out: { field: string; text: string }[] = [];
  (Array.isArray(d.trims) ? d.trims : []).forEach((t: any) => {
    for (const [k, def] of Object.entries(TRIM_KEYS)) {
      const v = t?.[k];
      if (typeof v === 'number' && def.min != null && (v < def.min || v > (def.max ?? Infinity))) out.push({ field: `trims[${t.name}].${k}`, text: `${def.he}: ${v} — מחוץ לטווח הסביר (${def.min}-${def.max})` });
    }
    if (t?.system_hp != null && t?.horsepower != null && t.system_hp < t.horsepower) out.push({ field: `trims[${t.name}].system_hp`, text: 'הספק משולב קטן מהספק המנוע — כנראה הוחלפו שדות' });
    if (t?.torque != null && t?.horsepower != null && t.torque > t.horsepower * 0.5) out.push({ field: `trims[${t.name}].torque`, text: `מומנט ${t.torque} קג״מ גבוה מאוד ביחס ל-${t.horsepower} כ״ס — ייתכן שהערך בנ״מ ולא בקג״מ` });
    if (t?.gross_weight != null && t?.weight != null && t.gross_weight <= t.weight) out.push({ field: `trims[${t.name}].gross_weight`, text: 'משקל כולל קטן ממשקל עצמי — כנראה הוחלפו שדות' });
    if (t?.width_mirrors != null && t?.width != null && t.width_mirrors <= t.width) out.push({ field: `trims[${t.name}].width_mirrors`, text: 'רוחב עם מראות קטן מהרוחב — כנראה הוחלפו שדות' });
    if (t?.towing_unbraked != null && t?.towing_braked != null && t.towing_unbraked > t.towing_braked) out.push({ field: `trims[${t.name}].towing_braked`, text: 'גרירה ללא בלמים גדולה מגרירה עם בלמים — כנראה הוחלפו שדות' });
  });
  return out;
}

// תיאור הסכמה ל-AI (נבנה מ-TRIM_KEYS כדי שלא תהיה סטייה בין הקוד לפרומפט)
const TRIM_SCHEMA_TEXT = `{
    "name": "string — שם הגרסה בדיוק כפי שמופיע בכותרת העמודה (למשל 'E 200', 'E 300 e', 'LUXURY')",
    "model_code": "string|null",
    "price": "number|null — מחיר הגרסה בש״ח אם מופיע במסמך, אחרת null",
    "powertrain": "petrol|diesel|mhev|hev|phev|erev|ev|null — mhev = מייל-היבריד/EQ Boost/48V; phev = פלאג-אין/נטען; hev = היברידי מלא לא נטען; erev = חשמלי עם מאריך טווח",
    "engine": "string|null — תיאור קצר בעברית של המנוע (נפח בליטרים, טורבו, דלק, ומערכת חשמלית אם יש)",
    "engine_layout": "string|null — תצורה/מס׳ בוכנות כפי שכתוב (למשל 'L4', 'V6')",
    "displacement_cc": "number|null — נפח מנוע בסמ״ק",
    "horsepower": "number|null — הספק מרבי של מנוע הבעירה בכ״ס. ברכב חשמלי בלבד — הספק המנוע החשמלי. ברכב מאריך טווח (EREV) — הספק מנוע הבנזין (המחולל), והמנוע החשמלי שמניע את הגלגלים הולך ל-electric_hp",
    "hp_rpm": "string|null — הסל״ד של ההספק המרבי כפי שכתוב (למשל '5,800-6,100')",
    "torque": "number|null — מומנט מרבי של מנוע הבעירה — המספר בדיוק כפי שכתוב במסמך, בלי להמיר יחידות",
    "torque_unit": "kgm|nm|null — היחידה שבה המסמך כותב את המומנט בגרסה הזו: kgm = קג״מ / kg-m / kgf·m; nm = נ״מ / Nm",
    "torque_rpm": "string|null — הסל״ד של המומנט המרבי",
    "electric_hp": "number|null — הספק המנוע החשמלי בכ״ס",
    "electric_nm": "number|null — מומנט המנוע החשמלי, כפי שכתוב (באותה יחידה כמו torque_unit)",
    "system_hp": "number|null — הספק משולב (בעירה + חשמל) רק אם כתוב במפורש כערך משולב",
    "system_nm": "number|null — מומנט משולב רק אם כתוב במפורש (באותה יחידה כמו torque_unit)",
    "boost_hp": "number|null — תוספת הספק של מערכת מייל-היבריד (EQ Boost / 48V)",
    "boost_nm": "number|null — תוספת מומנט של מערכת מייל-היבריד (באותה יחידה כמו torque_unit)",
    "acceleration_0_100": "number|null — שניות",
    "top_speed": "number|null — קמ״ש",
    "battery_capacity_kwh": "number|null — קוט״ש (kWh)",
    "range_ev": "number|null — טווח נסיעה חשמלית בלבד בק״מ",
    "range_total": "number|null — טווח נסיעה כולל/משולב (חשמל + דלק) בק״מ, רק אם כתוב במפורש",
    "battery_chemistry": "string|null — סוג תאי הסוללה כפי שכתוב (למשל 'LFP', 'NMC', 'ליתיום-יון')",
    "charge_ac_kw": "number|null", "charge_ac_time": "string|null — זמן טעינה ביתית עם יחידה וטווח אחוזים אם כתוב (למשל '6.8 שעות (0%-100%)'). אם במסמך מופיע מספר בלי יחידה בשורת זמן טעינה AC — אלו שעות",
    "charge_dc_kw": "number|null", "charge_dc_time": "string|null — זמן טעינה מהירה עם יחידה וטווח האחוזים (למשל '20 דק׳ (10%-80%)'). אם בלי יחידה — אלו דקות",
    "drive_type": "string|null — קדמית / אחורית / כפולה. חפש בכל המסמך: 'הנעה', 'הינע', 'סוג הנעה', 'מערכת הנעה', FWD/RWD/AWD/4WD/4x4, Dual Motor, xDrive, 4MOTION. ברכב חשמלי: אם כתוב מיקום המנוע (מנוע קדמי / אחורי / מנוע בכל סרן) — זו ההנעה",
    "drive_note": "string|null — אם יש במסמך משפט שמתאר את ההנעה או את מיקום המנועים — העתק אותו כפי שהוא (עוזר לזהות את סוג ההנעה)",
    "transmission": "string|null — כפי שכתוב (למשל '9G-TRONIC')",
    "length": "number|null — מ״מ", "width": "number|null — מ״מ ללא מראות", "width_mirrors": "number|null — מ״מ כולל מראות",
    "height": "number|null — מ״מ", "wheelbase": "number|null — מרחק סרנים במ״מ", "ground_clearance": "number|null — מ״מ",
    "weight": "number|null — משקל עצמי בק״ג", "gross_weight": "number|null — משקל כולל מורשה בק״ג",
    "trunk_volume": "number|null — ליטר (הנפח הבסיסי, לא עם מושבים מקופלים)",
    "trunk_volume_max": "number|null — נפח תא המטען עם מושבים מקופלים (ליטר)",
    "frunk_volume": "number|null — תא מטען קדמי (ליטר), אם יש",
    "drag_coefficient": "number|null — מקדם גרר Cd, אם כתוב",
    "turning_circle": "number|null — קוטר סיבוב במטרים, רק אם המסמך כותב 'קוטר סיבוב'", "turning_radius": "number|null — רדיוס סיבוב במטרים, רק אם המסמך כותב 'רדיוס סיבוב'. לא להמיר בין רדיוס לקוטר", "fuel_tank": "number|null — ליטר",
    "towing_unbraked": "number|null — ק״ג", "towing_braked": "number|null — ק״ג",
    "seats": "number|null", "tires": "string|null — מידת צמיגים כפי שכתוב",
    "fuel_consumption": "string|null — צריכת דלק משולבת בליטר ל-100 ק״מ, מספר בלבד כפי שכתוב (למשל '6.7')",
    "electric_consumption": "number|null — צריכת חשמל בוואט־שעה לק״מ",
    "pollution_index": "number|null — דרגת זיהום אוויר (1-15) של הגרסה הזו",
    "safety_level": "number|null — רמת אבזור בטיחותי (0-8)", "airbags": "number|null — מספר כריות אוויר",
    "safety_rating": "string|null — דירוג בטיחות בטקסט כפי שכתוב, אם יש",
    "notable_features": ["string — אבזור שקיים רק בגרסה הזו לפי המסמך"]
  }`;

// ═══ אבזור (01.11.2026) — קבוצות וחבילות כפי שבמסמך, ופריטים בולטים שנבחרים מתוכן בלבד ═══
const normItem = (s: string) => s.replace(/\s+/g, ' ').trim();
function sanitizeEquipment(out: Record<string, any>): void {
  const eq = out.equipment && typeof out.equipment === 'object' ? out.equipment : {};
  const groups = (Array.isArray(eq.groups) ? eq.groups : []).map((g: any) => ({ title: toStr(g?.title), items: toList(g?.items).map(normItem) }))
    .filter((g: any) => g.title && g.items.length);
  const packages = (Array.isArray(eq.packages) ? eq.packages : []).map((p: any) => ({ name: toStr(p?.name), items: toList(p?.items).map(normItem) }))
    .filter((p: any) => p.name && p.items.length);
  out.equipment = { base_name: toStr(eq.base_name), groups, packages };
  // פריט בולט חייב להיות מילה במילה פריט מהרשימה — אחרת נמחק (אין המצאה)
  const all = new Set<string>();
  groups.forEach((g: any) => g.items.forEach((i: string) => all.add(i)));
  packages.forEach((p: any) => p.items.forEach((i: string) => all.add(i)));
  const seen = new Set<string>();
  out.highlights = toList(out.highlights).map(normItem).filter((t) => all.has(t) && !seen.has(t) && (seen.add(t), true)).slice(0, 6).map((t) => ({ title: t, image: null }));
  // תאימות לאחור: אם החילוץ לא מילא features/safety_features — נגזרים מהקבוצות (אותם פריטים בדיוק)
  if (!out.features?.length && groups.length) out.features = groups.filter((g: any) => !/בטיחות|safety/i.test(g.title)).flatMap((g: any) => g.items);
  if (!out.safety_features?.length && groups.length) out.safety_features = groups.filter((g: any) => /בטיחות|safety/i.test(g.title)).flatMap((g: any) => g.items);
}

const FIELD_SPEC = `
{
  "brand": "string - שם היצרן באנגלית (למשל Mercedes-Benz, Toyota)",
  "model": "string - שם הדגם (למשל E-Class)",
  "year": "number|null - שנת הדגם (Model Year / 'דגם 2026' / 'שנת דגם') רק כפי שכתובה במסמך במפורש כשנת דגם. לא שנת הדפסה, לא תאריך עדכון המחירון, לא שנת זכויות יוצרים ולא שנת השקה עולמית. אם אין שנת דגם מפורשת — null (המנהל ימלא)",
  "category": "string - סגמנט בעברית בקצרה (למשל 'סדאן מנהלים', 'קרוסאובר קומפקטי')",
  "slug": "string|null - אנגלית קטנה ומקפים: brand-model-year (למשל 'mercedes-benz-e-class-2026'). אם year ריק — null",
  "price": "number|null - מחיר מחירון בסיס בש״ח (הגרסה הזולה) רק אם מופיע במסמך",
  "price_top": "number|null - מחיר הגרסה היקרה רק אם מופיע במסמך",
  "powertrain": "petrol|diesel|mhev|hev|phev|erev|ev|null - של הגרסה הבסיסית",
  "engine": "string|null - תיאור מנוע הגרסה הבסיסית",
  "horsepower": "number|null - הספק הגרסה הבסיסית (ראה כלל אי-חישוב)",
  "torque": "number|null - מומנט הגרסה הבסיסית, המספר כפי שכתוב במסמך",
  "torque_unit": "kgm|nm|null - היחידה שבה המסמך כותב את המומנט (קג״מ = kgm, נ״מ/Nm = nm)",
  "acceleration_0_100": "number|null", "top_speed": "number|null", "range_ev": "number|null", "battery_capacity_kwh": "number|null",
  "fuel_consumption": "string|null", "transmission": "string|null", "drive_type": "string|null",
  "trunk_volume": "number|null", "weight": "number|null", "length": "number|null", "width": "number|null", "height": "number|null",
  "wheelbase": "number|null", "ground_clearance": "number|null", "seats": "number|null", "tires": "string|null",
  "charge_ac_kw": "number|null", "charge_dc_kw": "number|null", "charge_dc_time": "string|null",
  "warranty": "string|null - אחריות לרכב כפי שכתוב", "battery_warranty": "string|null - אחריות לסוללה כפי שכתוב",
  "colors": ["string"],
  "features": ["string - אבזור נוחות וטכנולוגיה שמופיע במפורש (של הגרסה העשירה ביותר)"],
  "safety_features": ["string - מערכות בטיחות שמופיעות במפורש (כולל מספר כריות אוויר)"],
  "safety_rating": "string|null - למשל 'רמת בטיחות 7 מתוך 8'",
  "pollution_index": "number|null - דרגת זיהום של הגרסה הבסיסית (1-15)",
  "importer": "string|null", "country_of_origin": "string|null",
  "description": "string - 2-3 משפטים עובדתיים מתוך המסמך בלבד",
  "meta_title": "string - 'יצרן דגם שנה | מחיר, מפרט, ביקורת | ספידומטר'",
  "meta_description": "string - עד 155 תווים",
  "equipment": {
    "base_name": "string|null - שם רמת האבזור הבסיסית אם מצוין (למשל 'Elite')",
    "groups": [{ "title": "string - כותרת הקבוצה בדיוק כפי שבמסמך (למשל 'עיצוב חיצוני', 'מערכות בטיחות ועזר לנהג')", "items": ["string - פריט אבזור, מילה במילה מהמסמך"] }],
    "packages": [{ "name": "string - שם החבילה/רמת האבזור/התוספת כפי שבמסמך (למשל 'Signature', 'AMG Line', 'מנוע 450')", "items": ["string - תוספת או שינוי, מילה במילה"] }]
  },
  "highlights": ["string - עד 4 פריטי אבזור בולטים ומרשימים במיוחד, מועתקים מילה במילה מתוך equipment (בלי לשנות אף מילה)"],
  "trims": [${TRIM_SCHEMA_TEXT}]
}`.trim();

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1].trim() : trimmed;
}

// ═══ JSON_REPAIR (07.12.2026) ═══
// Gemini כותב לפעמים בתוך ערך טקסט קיצור עברי עם מירכאות רגילות (150 כ"ס, 1,498 סמ"ק, 25.5 קג"מ) — זה סוגר את
// המחרוזת באמצע ושובר את כל ה-JSON. התיקון עובר תו-תו: מירכאה בתוך מחרוזת סוגרת אותה רק אם אחריה (אחרי רווחים)
// בא , } ] : או סוף הטקסט. אחרת היא חלק מהטקסט: בין שתי אותיות עבריות → גרשיים עבריים ״ (כמו בכל האתר), אחרת \".
// בנוסף: ירידת שורה/טאב בתוך ערך → \n/\t, ופסיק מיותר לפני } או ] נמחק. ערכים לא משתנים — רק הכתיב של ה-JSON.
const HEB = /[א-ת]/;
function repairJson(src: string): string {
  let out = '';
  let inStr = false, esc = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (!inStr) {
      if (ch === '"') { inStr = true; out += ch; continue; }
      if (ch === ',') {
        let j = i + 1;
        while (j < src.length && /\s/.test(src[j])) j++;
        if (src[j] === '}' || src[j] === ']') continue; // פסיק מיותר
      }
      out += ch;
      continue;
    }
    if (esc) { esc = false; out += ch; continue; }
    if (ch === '\\') { esc = true; out += ch; continue; }
    if (ch === '\n') { out += '\\n'; continue; }
    if (ch === '\r') continue;
    if (ch === '\t') { out += '\\t'; continue; }
    if (ch === '"') {
      let j = i + 1;
      while (j < src.length && /[ \t\r\n]/.test(src[j])) j++;
      const next = src[j];
      if (next === undefined || next === ',' || next === '}' || next === ']' || next === ':') { inStr = false; out += ch; continue; }
      out += (HEB.test(src[i - 1] || '') && HEB.test(src[i + 1] || '')) ? '״' : '\\"';
      continue;
    }
    out += ch;
  }
  return out;
}
// הודעת שגיאת הפענוח המדויקת + הטקסט סביב מקום השבירה — כדי שבלוג יהיה ברור מה שבר את ה-JSON
function jsonErrorContext(text: string): string {
  try { JSON.parse(text); return 'תקין'; } catch (e) {
    const msg = String((e as Error)?.message || e);
    const m = msg.match(/position (\d+)/);
    const pos = m ? Number(m[1]) : -1;
    return msg + (pos >= 0 ? ' | סביב מקום השבירה: ' + JSON.stringify(text.slice(Math.max(0, pos - 100), pos + 100)) : '') + ' | אורך: ' + text.length;
  }
}
function scanObject(text: string): any | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; } } }
  }
  return null;
}
function extractJsonObject(raw: string): any | null {
  const text = stripJsonFences(raw);
  try { return JSON.parse(text); } catch { /* ממשיכים */ }
  const repaired = repairJson(text);
  try { return JSON.parse(repaired); } catch { /* ממשיכים */ }
  return scanObject(repaired) ?? scanObject(text);
}
function extToMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}
function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
function extractRetryDelayMs(errBody: string): number | null {
  const m = errBody.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (!m) return null;
  const seconds = Number(m[1]);
  return isNaN(seconds) ? null : seconds * 1000;
}

// BILLING_402: קרדיט שנגמר (prepay) — לא תקלה זמנית, אין טעם לנסות שוב. מזהים לפי הסטטוס או לפי נוסח השגיאה של Google.
function isBillingError(status: number, body: string): boolean {
  return status === 402 || /prepayment credits are depleted|billing account|billing is not enabled/i.test(body);
}

type GeminiResult = { text: string | null; rateLimited: boolean; truncated: boolean; billing: boolean };

async function callGeminiWithFile(base64Data: string, mimeType: string, prompt: string, geminiKey: string): Promise<GeminiResult> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=' + geminiKey,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: base64Data } }, { text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              maxOutputTokens: 32000,
              temperature: 0.1,
              thinkingConfig: { thinkingLevel: 'LOW' },
            },
          }),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        console.error('[extract-car-spec] Gemini נכשל: HTTP ' + res.status + ' — ' + errText.slice(0, 400));
        if (isBillingError(res.status, errText)) return { text: null, rateLimited: false, truncated: false, billing: true };
        if ((res.status === 429 || res.status >= 500) && attempt < 3) {
          const delay = extractRetryDelayMs(errText) ?? 2000 * attempt;
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        return { text: null, rateLimited: res.status === 429, truncated: false, billing: false };
      }
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const parts = cand?.content?.parts;
      const finalPart = Array.isArray(parts) ? parts.find((p: any) => p.text && !p.thought) : null;
      return { text: finalPart?.text ?? null, rateLimited: false, truncated: cand?.finishReason === 'MAX_TOKENS', billing: false };
    } catch (e) {
      console.error('[extract-car-spec] חריגה בקריאת Gemini: ' + String(e));
      if (attempt < 3) { await new Promise((r) => setTimeout(r, 1500 * attempt)); continue; }
      return { text: null, rateLimited: false, truncated: false, billing: false };
    }
  }
  return { text: null, rateLimited: true, truncated: false, billing: false };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });

// תשובת Gemini שלא הצליחה (אין טקסט / נקטעה) → תגובת שגיאה מדויקת. null = יש טקסט שלם להמשך.
function geminiFailure(result: GeminiResult): Response | null {
  if (!result.text) {
    // BILLING_402: הקובץ תקין — נגמר הקרדיט בחשבון Gemini. מחזירים 402 והודעה מדויקת, לא "קובץ פגום".
    if (result.billing) {
      return json({
        error: 'נגמר הקרדיט בחשבון Gemini (Google AI Studio) — הקובץ עצמו תקין. טען קרדיט ב-ai.studio/projects ← Billing, ואז לחץ שוב "חלץ נתונים מהמפרט".',
        billing: true,
      }, 402);
    }
    return json({
      error: result.rateLimited ? 'המכסה של Gemini נגמרה כרגע (Rate Limit) — נסו שוב בעוד דקה.' : 'Gemini לא הצליח לקרוא את קובץ המפרט (ייתכן שהקובץ פגום או בפורמט לא נתמך)',
      rateLimited: result.rateLimited,
    }, 502);
  }
  if (result.truncated) return json({ error: 'תשובת Gemini נקטעה (מסמך ארוך במיוחד) — נסו שוב, ואם זה חוזר פצלו את קובץ המפרט' }, 502);
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const supabase = createClient(supabaseUrl, serviceKey);

    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user || (userData.user.email || '').toLowerCase() !== 'speedometer177@gmail.com') return json({ error: 'לא מזוהה כמנהל מחובר' }, 401);
    if (!geminiKey) return json({ error: 'חסר מפתח GEMINI_API_KEY' }, 500);

    let body: { draftId?: number };
    try { body = await req.json(); } catch { return json({ error: 'גוף הבקשה חייב להיות JSON עם draftId' }, 400); }
    const draftId = body?.draftId;
    if (!draftId) return json({ error: 'חסר draftId' }, 400);

    const { data: draft, error: draftErr } = await supabase.from('car_drafts').select('*').eq('id', draftId).single();
    if (draftErr || !draft) return json({ error: 'הטיוטה לא נמצאה' }, 404);
    if (!draft.source_file_url) return json({ error: 'לטיוטה הזו אין קובץ מפרט מועלה (source_file_url ריק)' }, 400);

    const { data: fileBlob, error: dlErr } = await supabase.storage.from(SPEC_BUCKET).download(draft.source_file_url);
    if (dlErr || !fileBlob) return json({ error: 'הורדת קובץ המפרט מהאחסון נכשלה: ' + (dlErr?.message || '') }, 500);
    const base64Data = arrayBufferToBase64(await fileBlob.arrayBuffer());
    const mimeType = extToMime(draft.source_file_url);

    const prompt =
      'אתה עורך טכני קפדן באתר רכב ישראלי. קיבלת גיליון מפרט טכני רשמי (PDF או תמונה) של רכב חדש. ' +
      'קרא את כל עמודי המסמך בפועל — כולל טבלאות, הערות שוליים, טבלת צריכת הדלק/זיהום ועמוד מערכות הבטיחות — וחלץ כל נתון שמופיע בו במפורש.\n\n' +
      '### חוק עליון — אפס המצאה\n' +
      'אסור למלא שדה על סמך ידע כללי, הערכה או ניחוש. ערך שלא מופיע במפורש במסמך = null (או [] לרשימה). עדיף שדה ריק על שדה שגוי. ' +
      'אסור לחשב: אם מופיעים כמה ערכים נפרדים (למשל הספק מנוע בעירה והספק מנוע חשמלי) ואין ערך משולב מפורש — אל תסכם; system_hp נשאר null. ' +
      'אם המסמך כן נותן ערך "משולב" מפורש — שים אותו ב-system_hp/system_nm והשאר ב-horsepower/torque את ערך מנוע הבעירה.\n\n' +
      '### גרסאות / רמות גימור\n' +
      '1. מערך trims חייב להכיל פריט לכל עמודה/גרסה בטבלת המפרט (למשל E 200, E 300 e, E 450), לפי סדר הופעתן מימין לשמאל במסמך עברי — הגרסה הבסיסית/הזולה ראשונה. גם רכב עם גרסה אחת מקבל פריט אחד.\n' +
      '2. כל פריט הוא יחידה מלאה: מלא בו את כל הערכים של אותה גרסה, כולל ערכים זהים לגרסאות אחרות (למשל אורך שזהה בכולן — חזור עליו בכל גרסה). ' +
      'שורה בטבלה שיש בה ערך רק בחלק מהעמודות — הערך שייך רק לעמודות שבהן הוא מופיע; בעמודה הריקה השדה null.\n' +
      '3. טבלאות נפרדות לפי דגם (למשל צריכת דלק ודרגת זיהום לכל דגם, רמת בטיחות) — שייך כל ערך לגרסה הנכונה לפי השם.\n' +
      '4. ערך כמו "381/5,800-6,100" (הספק/סל״ד) מתפצל: horsepower=381, hp_rpm="5,800-6,100". "750/2,100" בכושר גרירה (ללא בלמים / עם בלמים) מתפצל ל-towing_unbraked=750, towing_braked=2100.\n' +
      '5. מספרים — מספרים בלבד, בלי פסיקים, בלי יחידות (1999 ולא "1,999 סמ״ק"). מומנט — העתק את המספר כפי שהוא במסמך (לא להמיר!) ודווח ב-torque_unit באיזו יחידה הוא כתוב: קג״מ/kg-m = "kgm", נ״מ/Nm = "nm". ההמרה לקג״מ נעשית אוטומטית אחרי החילוץ.\n' +
      '6. השדות ברמת הרכב (horsepower, weight וכו׳) = ערכי הגרסה הבסיסית.\n' +
      '7. חלץ את המקסימום: עבור על כל שורה בכל טבלה ובכל עמוד. כל נתון שיש לו שדה — מלא אותו בכל גרסה שהוא חל עליה. ' +
      'נתון טכני ייחודי שאין לו שדה (למשל מערכת מיוחדת, נפח ארגז נוסף, טעינה דו-כיוונית V2L) — ל-notable_features של הגרסה. לא להשמיט ולא לסכם.\n' +
      '8. סוג הנעה לכל גרסה בנפרד: באותו דגם יכולות להיות גרסאות חשמליות (ev) לצד גרסת מאריך טווח (erev) או פלאג-אין — powertrain של כל גרסה לפי הגרסה עצמה.\n' +
      '9. סבב שני — לפני שאתה מחזיר: עבור על כל שדה שנשאר null וחפש אותו שוב בכל המסמך, גם בניסוח אחר, באנגלית, בהערות שוליים ובטבלאות קטנות. מילים נרדפות נפוצות:\n' +
      '   drive_type ← הנעה / הינע / סוג הנעה / מערכת הנעה / FWD / RWD / AWD / 4WD / 4x4 / Dual Motor / מנוע חשמלי קדמי או אחורי;\n' +
      '   transmission ← תיבת הילוכים / גיר / הילוך יחיד / אוטומטית / DCT / CVT;  top_speed ← מהירות מרבית / מהירות מקסימלית;  acceleration_0_100 ← תאוצה / 0-100;\n' +
      '   range_ev ← טווח / טווח נסיעה / WLTP;  battery_capacity_kwh ← קיבולת סוללה / סוללה (נטו עדיף על ברוטו);  charge_ac_time/charge_dc_time ← זמן טעינה / עמדה ביתית / טעינה מהירה / AC / DC;\n' +
      '   electric_consumption ← צריכת אנרגיה / צריכת חשמל (אם כתוב בקוט״ש ל-100 ק״מ — הכפל ב-10 לוואט־שעה לק״מ: זו המרת יחידות, לא חישוב);\n' +
      '   ground_clearance ← מרווח גחון / מרווח מהקרקע;  trunk_volume ← תא מטען / נפח מטען / VDA;  seats ← מושבים / מקומות ישיבה;  warranty ← אחריות;\n' +
      '   turning_circle/turning_radius ← קוטר/רדיוס סיבוב;  fuel_tank ← מיכל דלק;  gross_weight ← משקל כולל / משקל מורשה;  tires ← צמיגים / מידת צמיגים / חישוקים.\n' +
      '   נתון שמופיע פעם אחת לכל הדגם (למשל "הנעה קדמית" בכותרת או בהערה) — חל על כל הגרסאות.\n\n' +
      '### אבזור\n' +
      'העתק את כל רשימת האבזור מהמסמך אל equipment: כל קבוצה עם הכותרת שלה, וכל פריט מילה במילה (אפשר להשמיט רק סימני הערות שוליים כמו ¹ ²). ' +
      'רשימות של "תוספות/שינויים ברמת X" נכנסות ל-packages עם השם X. אל תסכם, אל תקצר ואל תוסיף פריטים. ' +
      'highlights: בחר עד 4 פריטים מרשימה זו שהכי מעניינים לקונה (טכנולוגיה, נוחות, מערכות מיוחדות) — העתק אותם בדיוק כפי שהם ברשימה.\n\n' +
      '### כתיבת ה-JSON — חובה\n' +
      'בתוך ערכי טקסט אסור להשתמש במירכאות כפולות רגילות ("), גם אם כך כתוב במסמך. בקיצורים עבריים כתוב גרשיים עבריים ״ ' +
      '(כ״ס, סמ״ק, קג״מ, קמ״ש, ק״ג, מ״מ, סל״ד), ובשם או ציטוט — מירכאות בודדות (\'). אסור ירידת שורה בתוך ערך טקסט.\n\n' +
      'החזר אך ורק JSON תקני יחיד במבנה הבא (בלי טקסט נוסף, בלי Markdown):\n' + FIELD_SPEC;

    let result = await callGeminiWithFile(base64Data, mimeType, prompt, geminiKey);
    let fail = geminiFailure(result);
    if (fail) return fail;

    let raw = extractJsonObject(result.text!);
    if (!raw) {
      // JSON_REPAIR: גם אחרי התיקון לא תקין — רושמים בלוג בדיוק מה נשבר ומנסים פעם אחת נוספת מול Gemini
      console.error('[extract-car-spec] JSON לא תקין (ניסיון 1, טיוטה ' + draftId + '): ' + jsonErrorContext(repairJson(stripJsonFences(result.text!))));
      result = await callGeminiWithFile(base64Data, mimeType,
        prompt + '\n\nחשוב: התשובה הקודמת שלך לא הייתה JSON תקני. החזר JSON תקני בלבד — בלי מירכאות כפולות רגילות בתוך ערכי טקסט (רק ״ או \') ובלי ירידות שורה בתוך ערכים.',
        geminiKey);
      fail = geminiFailure(result);
      if (fail) return fail;
      raw = extractJsonObject(result.text!);
      if (!raw) {
        console.error('[extract-car-spec] JSON לא תקין (ניסיון 2, טיוטה ' + draftId + '): ' + jsonErrorContext(repairJson(stripJsonFences(result.text!))));
        return json({ error: 'Gemini החזיר פעמיים תשובה שאינה JSON תקני — נסו שוב "חלץ נתונים מהמפרט". אם זה חוזר, הפירוט המדויק נמצא בלוג של extract-car-spec.', raw: result.text!.slice(0, 400) }, 502);
      }
      console.log('[extract-car-spec] ניסיון 2 הצליח (טיוטה ' + draftId + ')');
    }
    if (!raw.brand || !raw.model) return json({ error: 'לא הצלחנו לזהות יצרן/דגם במסמך — ודא שזהו אכן גיליון מפרט רכב ונסה שוב', raw }, 502);

    const extracted = sanitizeExtraction(raw);
    sanitizeEquipment(extracted);
    extracted._schema = 2;

    const { data: updated, error: updateErr } = await supabase
      .from('car_drafts')
      .update({ extracted_data: extracted, verification_report: [] })
      .eq('id', draftId).select().single();
    if (updateErr) return json({ error: 'שמירת הנתונים שחולצו נכשלה: ' + updateErr.message }, 500);

    console.log('[extract-car-spec] ✓ טיוטה ' + draftId + ' (' + extracted.brand + ' ' + extracted.model + ') — ' + extracted.trims.length + ' גרסאות');
    return json({ success: true, draft: updated });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
