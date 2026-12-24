// SECURITY-FIX: 2026-12-20-admin (רק המנהל speedometer177@gmail.com, לא כל משתמש מחובר)
// supabase/functions/verify-car-spec/index.ts  —  גרסה 2 (30.10.2026): בדיקת המפרט המלא לכל גרסה
//
// שלב 2 מתוך 2: רץ אחרי extract-car-spec על אותה טיוטה.
// 1. בדיקות דטרמיניסטיות (בלי AI): שדות חובה, טווחים הגיוניים לכל שדה בכל גרסה, היגיון בין שדות
//    (משקל כולל > משקל עצמי, הספק משולב ≥ הספק מנוע...), גרסאות כפולות/חסרות שם.
// 2. Gemini קורא שוב את קובץ המקור ומשווה כל שדה בכל גרסה: ערך שגוי, ערך שלא במסמך (חשד להמצאה), נתון שנשכח.
// 3. הצעות תיקון לכל שדה — לא מוחלות אוטומטית; המנהל מאשר בטופס.
// שינוי מגרסה 1: מחיר חסר כבר לא חוסם (הרבה מפרטים בלי מחיר) — אזהרה בלבד.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const SPEC_BUCKET = 'car-spec-sheets';

// ═══ סכמה וניקוי — זהה ב-extract-car-spec ═══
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

type Issue = { category: string; field: string | null; text: string };

const FIELD_LABELS: Record<string, string> = {
  brand: 'יצרן', model: 'דגם', year: 'שנה', category: 'קטגוריה', slug: 'כתובת (slug)',
  price: 'מחיר בסיס', price_top: 'מחיר רמה עליונה', engine: 'מנוע', horsepower: 'הספק',
  torque: 'מומנט (קג״מ)', acceleration_0_100: 'תאוצה 0-100', top_speed: 'מהירות מקסימלית',
  range_ev: 'טווח חשמלי', battery_capacity_kwh: 'קיבולת סוללה', fuel_consumption: 'צריכת דלק',
  transmission: 'תיבת הילוכים', drive_type: 'סוג הנעה', trunk_volume: 'תא מטען', weight: 'משקל',
  length: 'אורך', width: 'רוחב', height: 'גובה', tires: 'צמיגים', colors: 'צבעים',
  features: 'תכונות', safety_features: 'מערכות בטיחות', safety_rating: 'דירוג בטיחות',
  pollution_index: 'מדד זיהום אוויר', importer: 'יבואן', country_of_origin: 'ארץ ייצור',
  description: 'תיאור', meta_title: 'כותרת SEO', meta_description: 'תיאור SEO', trims: 'גרסאות',
  powertrain: 'סוג הנעה (מנוע)', wheelbase: 'מרחק סרנים', ground_clearance: 'מרווח גחון', seats: 'מושבים',
  equipment: 'רשימת האבזור', highlights: 'אבזור בולט',
  warranty: 'אחריות', battery_warranty: 'אחריות לסוללה', charge_ac_kw: 'טעינת AC', charge_dc_kw: 'טעינת DC', charge_dc_time: 'זמן טעינה מהירה',
};
function labelOf(field: string | null): string {
  if (!field) return '';
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  const m = field.match(/^trims\[(.+?)\]\.(\w+)$/);
  if (m) return 'גרסה ' + m[1] + ' · ' + (TRIM_KEYS[m[2]]?.he || m[2]);
  return field;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1].trim() : trimmed;
}
function extractJsonObject(raw: string): any | null {
  const text = stripJsonFences(raw);
  try { return JSON.parse(text); } catch { /* ממשיכים */ }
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
async function callGeminiWithFile(base64Data: string, mimeType: string, prompt: string, geminiKey: string): Promise<{ text: string | null; rateLimited: boolean }> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=' + geminiKey,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: base64Data } }, { text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 16000, temperature: 0.1, thinkingConfig: { thinkingLevel: 'LOW' } },
          }),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        console.error('[verify-car-spec] Gemini נכשל: HTTP ' + res.status + ' — ' + errText.slice(0, 400));
        if ((res.status === 429 || res.status >= 500) && attempt < 3) {
          const delay = extractRetryDelayMs(errText) ?? 2000 * attempt;
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        return { text: null, rateLimited: res.status === 429 };
      }
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const finalPart = Array.isArray(parts) ? parts.find((p: any) => p.text && !p.thought) : null;
      return { text: finalPart?.text ?? null, rateLimited: false };
    } catch (e) {
      console.error('[verify-car-spec] חריגה בקריאת Gemini: ' + String(e));
      if (attempt < 3) { await new Promise((r) => setTimeout(r, 1500 * attempt)); continue; }
      return { text: null, rateLimited: false };
    }
  }
  return { text: null, rateLimited: true };
}

// ═══ סינון "שגיאות" שהן בעצם אותו ערך (05.11.2026) ═══
// Gemini מדווח לפעמים 280 מול "28.55" — אותו מומנט ביחידות שונות (נ״מ מול קג״מ). זו לא שגיאה ואסור שתחסום.
const NM_KGM = 9.80665;
const numOf = (v: unknown): number | null => { const m = String(v ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= Math.max(0.15, Math.abs(b) * rel);
function isTorqueField(field: string | null): boolean {
  const k = String(field || '').replace(/^trims\[.+?\]\./, '');
  return ['torque', 'electric_nm', 'system_nm', 'boost_nm'].includes(k);
}
function isEquivalentValue(field: string | null, extracted: unknown, correct: unknown): boolean {
  const a = numOf(extracted), b = numOf(correct);
  if (a === null || b === null) return false;
  if (a === b) return String(extracted).replace(/[\s,]/g, '') === String(correct).replace(/[\s,]/g, '') || /^\s*-?[\d,.]+\s*$/.test(String(correct));
  if (!isTorqueField(field)) return false;
  // השדה בקג״מ: תקין אם שווה לערך במסמך (עיגול), או לערך במסמך כשהוא בנ״מ אחרי המרה
  return near(a, b, 0.015) || near(a, b / NM_KGM, 0.02);
}
// כשהחילוץ שמר נ״מ (ישן) והמסמך בקג״מ — ההצעה היא הערך בקג״מ כפי שכתוב; כשהמסמך בנ״מ — ממירים
function kgmSuggestion(extracted: unknown, correct: unknown): number | null {
  const b = numOf(correct);
  if (b === null) return null;
  const unitNm = /n\s*[·.]?\s*m|נ״?"?מ/i.test(String(correct)) && !/kg|קג/i.test(String(correct));
  return unitNm || b >= 100 ? Math.round(b / NM_KGM * 10) / 10 : b; // קג״מ — בדיוק כפי שכתוב במסמך
}

// ═══ בדיקות דטרמיניסטיות (בלי AI) ═══
function runDeterministicChecks(d: Record<string, any>): { blocking: Issue[]; warnings: Issue[] } {
  const blocking: Issue[] = [];
  const warnings: Issue[] = [];
  for (const field of ['brand', 'model', 'year', 'horsepower']) {
    const v = d[field];
    if (v === null || v === undefined || v === '') blocking.push({ category: 'שדה חובה חסר', field, text: field === 'year'
      ? 'שנת הדגם לא כתובה במפרט במפורש — הזן אותה (למשל 2026)'
      : `השדה "${labelOf(field)}" לא נמצא במפרט — חובה למלא לפני פרסום` });
  }
  // מחיר: לא חוסם. הרבה גיליונות מפרט לא כוללים מחיר — הרכב יוצג "מחיר טרם פורסם" עד שיוזן.
  if (d.price === null || d.price === undefined || d.price === '') warnings.push({ category: 'אין מחיר במסמך', field: 'price', text: 'המסמך לא כולל מחיר — הרכב יוצג "מחיר טרם פורסם". אפשר להזין מחיר ידנית בטופס.' });
  if (d.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) blocking.push({ category: 'פורמט לא תקין', field: 'slug', text: 'ה-slug חייב להכיל רק אותיות אנגליות קטנות, ספרות ומקפים (כמו brand-model-2025)' });
  const currentYear = new Date().getFullYear();
  if (typeof d.year === 'number' && (d.year < 2010 || d.year > currentYear + 2)) warnings.push({ category: 'ערך חריג', field: 'year', text: `שנת ${d.year} נראית חריגה — ודא שזו אכן שנת הדגם` });
  else if (typeof d.year === 'number' && d.year < currentYear) warnings.push({ category: 'בדוק שנת דגם', field: 'year', text: `שנת הדגם חולצה כ-${d.year}. אם זה מפרט של דגם חדש, ייתכן שזו שנת הדפסת המסמך ולא שנת הדגם — תקן אם צריך` });
  if (typeof d.horsepower === 'number' && (d.horsepower <= 0 || d.horsepower > 2000)) warnings.push({ category: 'ערך חריג', field: 'horsepower', text: `הספק ${d.horsepower} כ״ס נראה חריג` });
  if (typeof d.price === 'number' && (d.price < 20000 || d.price > 5000000)) warnings.push({ category: 'ערך חריג', field: 'price', text: `מחיר ${d.price} נראה חריג — ודא שאין ספרות חסרות/עודפות` });
  if (typeof d.pollution_index === 'number' && (d.pollution_index < 1 || d.pollution_index > 15)) warnings.push({ category: 'ערך חריג', field: 'pollution_index', text: `מדד זיהום ${d.pollution_index} מחוץ לסולם (1-15)` });

  const trims = Array.isArray(d.trims) ? d.trims : [];
  if (!d.drive_type && !trims.some((t: any) => t && t.drive_type)) warnings.push({ category: 'חסר בחילוץ', field: 'drive_type', text: 'סוג ההנעה (קדמית / אחורית / כפולה) לא נמצא במסמך — אפשר למלא ידנית בטופס' });
  if (!trims.length) warnings.push({ category: 'אין גרסאות', field: 'trims', text: 'לא חולצה אף גרסה — עמוד "מפרט טכני מלא" יציג רק את הנתונים הכלליים. מומלץ להריץ חילוץ שוב.' });
  const seen = new Set<string>();
  trims.forEach((t: any, i: number) => {
    if (!t || !t.name) { warnings.push({ category: 'גרסה חסרת שם', field: null, text: `גרסה מספר ${i + 1} חסרת שם — בדוק ידנית` }); return; }
    const key = String(t.name).trim().toLowerCase();
    if (seen.has(key)) warnings.push({ category: 'גרסה כפולה', field: null, text: `הגרסה "${t.name}" מופיעה פעמיים — ייתכן כפילות בחילוץ` });
    seen.add(key);
  });
  for (const r of rangeIssues(d)) warnings.push({ category: 'ערך חריג', field: r.field, text: r.text });
  return { blocking, warnings };
}

function buildFactCheckPrompt(extractedData: Record<string, any>): string {
  const clean = JSON.parse(JSON.stringify(extractedData));
  delete clean._schema;
  if (Array.isArray(clean.highlights)) clean.highlights = clean.highlights.map((h: any) => h?.title || h);
  (clean.trims || []).forEach((t: any) => { delete t.v; Object.keys(t).forEach((k) => { if (t[k] === null || (Array.isArray(t[k]) && !t[k].length)) delete t[k]; }); });
  return (
    'אתה בודק עובדות (fact-checker) קפדן. מצורף קובץ מפרט טכני רשמי של רכב, ולצידו נתונים מובנים שמישהו אחר חילץ ממנו. ' +
    'קרא את הקובץ בעצמך — כל העמודים, כולל טבלאות צריכה/זיהום ובטיחות — ובדוק שכל ערך בנתונים אכן מופיע במסמך ושייך לגרסה הנכונה, ושלא נשכח נתון.\n\n' +
    'הנתונים כוללים מערך trims — פריט לכל גרסה (עמודה בטבלת המפרט). בדוק כל שדה בכל גרסה. ' +
    'שדה שלא מופיע בנתונים = לא חולץ (null). ' +
    'הספק/מומנט: horsepower/torque = מנוע הבעירה, electric_hp/electric_nm = המנוע החשמלי, system_hp/system_nm = ערך "משולב" רק אם כתוב במפורש. ' +
    'boost_hp/boost_nm = תוספת מערכת מייל-היבריד (EQ Boost). ערכים כמו "381/5,800-6,100" מפוצלים להספק ולסל״ד (hp_rpm). ' +
    'מומנט: כל שדות המומנט (torque, electric_nm, system_nm, boost_nm) נשמרים בקג״מ. אם המסמך כותב בנ״מ (Nm), הערך הנכון = נ״מ חלקי 9.80665 מעוגל לספרה אחת ' +
    '(למשל 280 נ״מ = 28.6 קג״מ). ערך שתואם אחרי המרה הוא נכון — אל תדווח עליו. ב-correct_value של מומנט תן תמיד ערך בקג״מ.\n' +
    'year = שנת דגם (Model Year) רק כשכתובה במסמך כשנת דגם; שנה שמופיעה כתאריך המסמך/המחירון/זכויות יוצרים היא לא שנת דגם — דווח mismatch.\n' +
    'turning_circle = קוטר סיבוב, turning_radius = רדיוס סיבוב — לפי המילה שכתובה במסמך.\n' +
    'כושר גרירה "750/2,100" = towing_unbraked/towing_braked. אם המסמך לא נותן ערך משולב מפורש, system_hp ריק זו התנהגות נכונה — אל תדווח ואל תציע סכום.\n\n' +
    'סווג כל בעיה:\n' +
    '1. mismatches — ערך שונה מהמסמך, או ערך ששויך לגרסה הלא נכונה.\n' +
    '2. unsupported — ערך שלא מופיע בשום מקום במסמך (חשד להמצאה).\n' +
    '3. missing_from_extraction — נתון שמופיע במסמך אך חסר. אם גרסה שלמה חסרה — field "trims".\n' +
    'שם שדה בתוך גרסה: "trims[<שם הגרסה>].<שדה>" (למשל "trims[E 300 e].electric_hp"). מספרים ב-correct_value/value_found — מספר בלבד בלי פסיקים ויחידות.\n' +
    'equipment = רשימת האבזור לפי קבוצות (groups) וחבילות/תוספות (packages): בדוק שכל פריט אכן מופיע במסמך בקבוצה הנכונה, ושלא חסרים פריטים. ' +
    'פריט שלא במסמך = unsupported עם field "equipment". פריטים שחסרים = missing_from_extraction עם field "equipment" ו-value_found עם רשימת הפריטים החסרים.\n' +
    'אל תדווח על שדות נכונים. אם הכל תקין — כל המערכים ריקים.\n\n' +
    'החזר אך ורק JSON:\n' +
    '{"mismatches":[{"field":"","extracted_value":"","correct_value":"","reason":""}],"unsupported":[{"field":"","value":"","reason":""}],"missing_from_extraction":[{"field":"","value_found":""}]}\n\n' +
    '=== הנתונים לבדיקה ===\n' + JSON.stringify(clean)
  );
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });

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

    const { draftId } = await req.json();
    if (!draftId) return json({ error: 'חסר draftId' }, 400);
    const { data: draft, error: draftErr } = await supabase.from('car_drafts').select('*').eq('id', draftId).single();
    if (draftErr || !draft) return json({ error: 'הטיוטה לא נמצאה' }, 404);
    if (!draft.extracted_data) return json({ error: 'לטיוטה הזו אין עדיין נתונים מחולצים — הרץ קודם "חלץ נתונים"' }, 400);

    const blockingIssues: Issue[] = [];
    const warnings: Issue[] = [];
    const fieldSuggestions: Record<string, any> = {};

    const det = runDeterministicChecks(draft.extracted_data);
    blockingIssues.push(...det.blocking);
    warnings.push(...det.warnings);

    let sourceChecked = false;
    let factCheckNote = '';
    if (!draft.source_file_url) {
      blockingIssues.push({ category: 'אין מקור', field: null, text: 'לטיוטה אין קובץ מקור — אי אפשר לאמת, בדוק ידנית' });
    } else if (!geminiKey) {
      blockingIssues.push({ category: 'בדיקה לא זמינה', field: null, text: 'מפתח Gemini לא מוגדר — לא בוצעה בדיקת עובדות אוטומטית' });
    } else {
      const { data: fileBlob, error: dlErr } = await supabase.storage.from(SPEC_BUCKET).download(draft.source_file_url);
      if (dlErr || !fileBlob) {
        blockingIssues.push({ category: 'מקור לא נגיש', field: null, text: 'הורדת קובץ המפרט לבדיקה חוזרת נכשלה — בדוק ידנית' });
      } else {
        const base64Data = arrayBufferToBase64(await fileBlob.arrayBuffer());
        const result = await callGeminiWithFile(base64Data, extToMime(draft.source_file_url), buildFactCheckPrompt(draft.extracted_data), geminiKey);
        if (!result.text) {
          blockingIssues.push({ category: 'בדיקה נכשלה', field: null, text: result.rateLimited ? 'מכסת Gemini נגמרה זמנית — נסה שוב בעוד דקה' : 'בדיקת העובדות לא החזירה תשובה — נסה שוב' });
        } else {
          const parsed = extractJsonObject(result.text);
          if (!parsed) {
            blockingIssues.push({ category: 'בדיקה לא ודאית', field: null, text: 'תשובת בדיקת העובדות לא הייתה JSON תקני — נסה שוב' });
          } else {
            sourceChecked = true;
            const mismatches = Array.isArray(parsed.mismatches) ? parsed.mismatches : [];
            const unsupported = Array.isArray(parsed.unsupported) ? parsed.unsupported : [];
            const missing = Array.isArray(parsed.missing_from_extraction) ? parsed.missing_from_extraction : [];
            for (const m of mismatches) {
              const field = m.field || null;
              if (isEquivalentValue(field, m.extracted_value, m.correct_value)) continue; // אותו ערך (פורמט/יחידה שונים) — לא שגיאה
              if (isTorqueField(field)) { const k = kgmSuggestion(m.extracted_value, m.correct_value); if (k !== null) m.correct_value = k; }
              blockingIssues.push({ category: 'ערך שגוי', field, text: `[${labelOf(field)}] חולץ "${m.extracted_value}" אך במסמך כתוב "${m.correct_value}" — ${m.reason || ''}` });
              if (field && m.correct_value !== undefined) fieldSuggestions[field] = m.correct_value;
            }
            for (const u of unsupported) {
              const field = u.field || null;
              blockingIssues.push({ category: 'ערך לא נתמך במקור', field, text: `[${labelOf(field)}] הערך "${u.value}" לא נמצא במסמך — ${u.reason || 'ייתכן שהוא מוערך/מומצא'}` });
              if (field) fieldSuggestions[field] = null;
            }
            for (const ms of missing) {
              const field = ms.field || null;
              warnings.push({ category: 'חסר בחילוץ', field, text: `[${labelOf(field)}] המסמך מציין "${ms.value_found}" אך השדה נשאר ריק` });
              if (field && ms.value_found !== undefined) fieldSuggestions[field] = ms.value_found;
            }
            if (!mismatches.length && !unsupported.length && !missing.length) factCheckNote = 'כל השדות שנבדקו תואמים למה שכתוב בקובץ המקור.';
          }
        }
      }
    }

    const ok = blockingIssues.length === 0;
    // מזהה יציב לכל בעיה — מאפשר לאדמין "אמץ"/"התעלם" ישירות משורת הטיוטה
    blockingIssues.forEach((x: any, i: number) => { x.id = 'b' + i; });
    warnings.forEach((x: any, i: number) => { x.id = 'w' + i; });
    const report = { ok, blockingIssues, warnings, fieldSuggestions, sourceChecked, factCheckNote, checkedAt: new Date().toISOString() };
    await supabase.from('car_drafts').update({ verification_report: report }).eq('id', draftId);
    console.log('[verify-car-spec] טיוטה ' + draftId + ': ok=' + ok + ' blocking=' + blockingIssues.length + ' warnings=' + warnings.length);
    return json(report);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
