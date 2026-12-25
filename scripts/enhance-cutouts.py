# scripts/enhance-cutouts.py  (24.12.2026)
#
# שחזור תמונות "ללא רקע" קטנות לרזולוציה גבוהה, אוטומטית, לכל דגם קיים ולכל דגם שיתווסף.
# קורא מהמאגר הציבורי את image_cutout ואת color_images (וגם של שנתונים קודמים), מאתר קבצים
# שהרכב בהם צר מ-MIN_CAR פיקסלים, משחזר אותם ב-Real-ESRGAN ושומר ב-car-media/hq/<מזהה>.webp.
# המקור לא נמחק ולא משתנה. האתר משתמש בגרסה המשופרת רק אם היא רשומה ב-car-media/hq/index.js.
import hashlib, io, json, os, re, sys, time, urllib.error, urllib.request
if '--pending' not in sys.argv:      # הבדיקה המהירה רצה בלי שום חבילה
    import numpy as np
    from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'car-media', 'hq')
SITE = 'https://speedometer10.co.il/'
SB = 'https://kaykrrnmykqrfhawgtqt.supabase.co'
STORE = SB + '/storage/v1/object/public/car-photos/'
KEY = os.environ.get('SUPABASE_ANON_KEY') or 'sb_publishable_Ms6YFTnADm-qAd9617Ey9A_D3x-Zumi'
MIN_CAR = 1400      # רכב רחב מזה כבר חד מספיק, לא נוגעים
TARGET = 2000       # רוחב הרכב בקובץ המשופר
TOO_SMALL = 200     # קטן מדי: שחזור ימציא פרטים, עדיף להשאיר
MODEL_URL = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth'
MODEL_SHA = '4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1'
MAX_BYTES = 15 * 1024 * 1024


def get(url, headers=None, limit=MAX_BYTES):
    req = urllib.request.Request(url, headers={'User-Agent': 'speedometer-build', **(headers or {})})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read(limit + 1)
    if len(data) > limit:
        raise ValueError('הקובץ גדול מדי')
    return data


def key_of(url):
    """המזהה של התמונה. חייב להיות זהה ל-hqKey ב-cars-core.js / car-page.js."""
    if not isinstance(url, str) or not (url.startswith(STORE) or url.startswith(SITE + 'car-media/')):
        return None
    stem = url.split('?')[0].rsplit('/', 1)[-1].rsplit('.', 1)[0]
    return stem if re.fullmatch(r'[A-Za-z0-9_-]+', stem) else None


def rows(path):
    return json.loads(get(SB + '/rest/v1/' + path, {'apikey': KEY}))


def sources():
    urls = []
    for c in rows('cars?select=image_cutout,color_images&or=(deleted.is.null,deleted.eq.false)'):
        urls.append(c.get('image_cutout'))
        urls += list((c.get('color_images') or {}).values())
    try:
        for v in rows('car_versions?select=cut:snapshot->>image_cutout'):
            urls.append(v.get('cut'))
    except Exception as e:
        print('car_versions:', e, file=sys.stderr)
    out = {}
    for u in urls:
        k = key_of(u)
        if k and k not in out:
            out[k] = u
    return out


def load(url):
    if url.startswith(SITE):                       # קובץ מהריפו עצמו
        p = os.path.realpath(os.path.join(ROOT, url[len(SITE):].split('?')[0]))
        if not p.startswith(os.path.join(ROOT, 'car-media') + os.sep):
            raise ValueError('נתיב לא תקין')
        return Image.open(p).convert('RGBA')
    return Image.open(io.BytesIO(get(url))).convert('RGBA')


def crop_car(im):
    """חיתוך השוליים השקופים. None = אין שקיפות אמיתית, לא נוגעים."""
    a = np.asarray(im)[..., 3]
    if (a < 10).mean() < 0.08:
        return None
    ys, xs = np.where(a > 8)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)) if len(xs) else None


# ── הרשת (RRDBNet, המבנה הרשמי של RealESRGAN_x4plus) ──
def build_model():
    import torch
    from torch import nn
    import torch.nn.functional as F
    path = os.environ.get('SR_MODEL') or os.path.join(os.path.expanduser('~'), '.cache', 'sr', 'x4plus.pth')
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = get(MODEL_URL, limit=100 * 1024 * 1024)
        with open(path, 'wb') as f:
            f.write(data)
    if hashlib.sha256(open(path, 'rb').read()).hexdigest() != MODEL_SHA:
        os.remove(path)
        raise SystemExit('קובץ המודל לא תואם לחתימה, עוצרים')

    class RDB(nn.Module):
        def __init__(s, n=64, g=32):
            super().__init__()
            for i in range(5):
                setattr(s, f'conv{i+1}', nn.Conv2d(n + i * g, g if i < 4 else n, 3, 1, 1))

        def forward(s, x):
            f = [x]
            for i in range(4):
                f.append(F.leaky_relu(getattr(s, f'conv{i+1}')(torch.cat(f, 1)), 0.2))
            return s.conv5(torch.cat(f, 1)) * 0.2 + x

    class RRDB(nn.Module):
        def __init__(s):
            super().__init__()
            s.rdb1, s.rdb2, s.rdb3 = RDB(), RDB(), RDB()

        def forward(s, x):
            return s.rdb3(s.rdb2(s.rdb1(x))) * 0.2 + x

    class Net(nn.Module):
        def __init__(s):
            super().__init__()
            s.conv_first = nn.Conv2d(3, 64, 3, 1, 1)
            s.body = nn.Sequential(*[RRDB() for _ in range(23)])
            for n in ('conv_body', 'conv_up1', 'conv_up2', 'conv_hr'):
                setattr(s, n, nn.Conv2d(64, 64, 3, 1, 1))
            s.conv_last = nn.Conv2d(64, 3, 3, 1, 1)

        def forward(s, x):
            f = s.conv_first(x)
            f = f + s.conv_body(s.body(f))
            for up in (s.conv_up1, s.conv_up2):
                f = F.leaky_relu(up(F.interpolate(f, scale_factor=2, mode='nearest')), 0.2)
            return s.conv_last(F.leaky_relu(s.conv_hr(f), 0.2))

    net = Net().eval()
    net.load_state_dict(torch.load(path, map_location='cpu', weights_only=True)['params_ema'], strict=True)

    def run(rgb, tile=256, pad=16):
        x = torch.from_numpy(rgb.astype(np.float32) / 255).permute(2, 0, 1)[None]
        h, w = x.shape[2:]
        out = torch.zeros(1, 3, h * 4, w * 4)
        with torch.inference_mode():
            for y in range(0, h, tile):
                for z in range(0, w, tile):
                    y0, x0, y1, x1 = max(0, y - pad), max(0, z - pad), min(h, y + tile + pad), min(w, z + tile + pad)
                    p = net(x[:, :, y0:y1, x0:x1])
                    ye, xe = min(h, y + tile), min(w, z + tile)
                    out[:, :, y * 4:ye * 4, z * 4:xe * 4] = p[:, :, (y - y0) * 4:(ye - y0) * 4, (z - x0) * 4:(xe - x0) * 4]
        return (out[0].clamp(0, 1).permute(1, 2, 0).numpy() * 255).round().astype(np.uint8)
    return run


def bleed(rgb, solid, rounds=24):
    """מורח את צבע הרכב אל מעבר לקצה, כדי שלא תיווצר הילה לבנה או שחורה סביבו."""
    out, known = rgb.astype(np.float32), solid.copy()
    for _ in range(rounds):
        acc, cnt = np.zeros_like(out), np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            acc += np.roll(out, (dy, dx), (0, 1)) * k[..., None]
            cnt += k
        new = ~known & (cnt > 0)
        out[new] = acc[new] / cnt[new][:, None]
        known |= new
        if known.all():
            break
    if not known.all():
        out[~known] = out[solid].mean(0)
    return out.round().astype(np.uint8)


def enhance(car, run):
    a = np.asarray(car)
    pad = 8
    rgb = np.pad(a[..., :3], ((pad, pad), (pad, pad), (0, 0)), mode='edge')
    al = np.pad(a[..., 3], pad)
    solid = al > 200
    if not solid.any():
        return None
    base = bleed(rgb, al > 48)
    big = run(base)
    size = (big.shape[1], big.shape[0])
    # הצבעים נשארים של המקור: מהמודל לוקחים רק את הפרטים, לא גוון חדש
    from PIL import ImageFilter
    soft = np.asarray(Image.fromarray(base).resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(14)), np.float32)
    mine = np.asarray(Image.fromarray(big).filter(ImageFilter.GaussianBlur(14)), np.float32)
    col = np.clip(big.astype(np.float32) + soft - mine, 0, 255).round().astype(np.uint8)
    alpha = Image.fromarray(al).resize(size, Image.BICUBIC)
    # חידוד קצה הרכב בלבד; הצל הרך (שקיפות חלקית) נשאר רך
    sharp = np.asarray(run(np.repeat(al[..., None], 3, 2)), np.float32).mean(2)
    av = np.asarray(alpha, np.float32)
    near = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).resize(size, Image.BILINEAR), np.float32) / 255
    av = np.clip(sharp * near + av * (1 - near), 0, 255)
    av[av < 3] = 0
    res = Image.fromarray(np.dstack([col, av.round().astype(np.uint8)]), 'RGBA')
    p = pad * 4
    res = res.crop((p, p, res.width - p, res.height - p))
    w = min(TARGET, res.width)
    if w < res.width:                              # הקטנה עם צבע מוכפל בשקיפות, בלי הילה
        res = res.convert('RGBa').resize((w, round(res.height * w / res.width)), Image.LANCZOS).convert('RGBA')
    return res


def write_index():
    keys = sorted(f[:-5] for f in os.listdir(OUT) if f.endswith('.webp'))
    js = ('/* נוצר אוטומטית ע"י scripts/enhance-cutouts.py: תמונות ללא רקע שיש להן גרסה ברזולוציה גבוהה */\n'
          'window.SP_HQ=' + json.dumps({k: 1 for k in keys}, separators=(',', ':')) + ';\n')
    with open(os.path.join(OUT, 'index.js'), 'w', encoding='utf-8') as f:
        f.write(js)
    print('index.js:', len(keys))


def main():
    os.makedirs(OUT, exist_ok=True)
    skip_file = os.path.join(OUT, 'skip.json')     # תמונות שנבדקו ואין צורך לשפר
    skip = json.load(open(skip_file)) if os.path.exists(skip_file) else {}
    src, todo = sources(), []
    if '--pending' in sys.argv:
        print(sum(1 for k in src if k not in skip and not os.path.exists(os.path.join(OUT, k + '.webp'))))
        return
    t0, budget = time.time(), float(os.environ.get('BUDGET_MIN') or 150) * 60
    for k, u in src.items():
        if k in skip or os.path.exists(os.path.join(OUT, k + '.webp')):
            continue
        try:
            car = crop_car(load(u))
            why = 'no-alpha' if car is None else 'large' if car.width >= MIN_CAR else 'too-small' if car.width < TOO_SMALL else None
            if why:
                skip[k] = [why, car.width if car else 0]
                print('דילוג', k, skip[k])
            else:
                todo.append((k, car))
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):
                skip[k] = ['missing', 0]
            print('שגיאה', k, e.code)
        except Exception as e:                     # תקלת רשת: ננסה שוב בריצה הבאה
            print('שגיאה', k, e)
    print('לשיפור:', len(todo), 'מתוך', len(src))
    if '--check' in sys.argv:
        return
    if todo:
        run = build_model()
        for k, car in todo:
            if time.time() - t0 > budget:
                print('נגמר הזמן, ההמשך בריצה הבאה')
                break
            res = enhance(car, run)
            if res is None:
                skip[k] = ['empty', 0]
                continue
            res.save(os.path.join(OUT, k + '.webp'), quality=94, method=6, alpha_quality=100)
            print('✓', k, car.size, '->', res.size, flush=True)
    with open(skip_file, 'w') as f:
        json.dump(skip, f, indent=0, sort_keys=True)
    write_index()


if __name__ == '__main__':
    main()
