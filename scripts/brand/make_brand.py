# 로고 600x600 · 썸네일 1932x828 PNG를 코드로 그린다(꽉 채운 배경, 크롭 불필요, 글자 넘침 검사).
# 사용: python3 scripts/brand/make_brand.py '제주 호텔 최저가' '제주' '제주시 · 서귀포 · 중문 · 애월 · 함덕' jeju
import sys
from PIL import Image, ImageDraw, ImageFont

NAME, SHORT, AREAS, SCENE = sys.argv[1:5]
FONT = '/Users/yujin/Library/Fonts/Pretendard-'
import os
f = lambda w, s: ImageFont.truetype(next(p for p in (f'{FONT}{w}.ttf', f'{FONT}{w}.otf') if os.path.exists(p)), s)
SKY, SEA, SEA2, INK, SUN, WHITE = (214, 236, 250), (34, 120, 200), (24, 96, 170), (15, 26, 43), (255, 170, 60), (255, 255, 255)
LAND = (88, 150, 96) if SCENE == 'jeju' else (120, 130, 150)

def scene(d, x0, y0, w, h):
    """하늘·바다·호텔 건물(+제주는 한라산, 부산은 다리) — (x0,y0,w,h) 영역에 꽉 채움"""
    hz = y0 + int(h * 0.62)
    d.rectangle([x0, y0, x0 + w, hz], fill=SKY)
    d.rectangle([x0, hz, x0 + w, y0 + h], fill=SEA)
    for i in range(3):
        yy = hz + int((h - (hz - y0)) * (0.3 + 0.22 * i))
        d.line([x0 + int(w * 0.08), yy, x0 + int(w * 0.92), yy], fill=SEA2, width=max(3, w // 120))
    r = int(w * 0.07); d.ellipse([x0 + int(w * 0.47) - r, y0 + int(h * 0.06), x0 + int(w * 0.47) + r, y0 + int(h * 0.06) + 2 * r], fill=SUN)
    if SCENE == 'jeju':  # 한라산 완만한 능선
        d.polygon([(x0, hz), (x0 + int(w * 0.18), y0 + int(h * 0.36)), (x0 + int(w * 0.34), y0 + int(h * 0.3)), (x0 + int(w * 0.52), y0 + int(h * 0.38)), (x0 + int(w * 0.75), hz)], fill=LAND)
    else:  # 광안대교: 주탑 두 개 + 상판 + 케이블
        dy = y0 + int(h * 0.5)
        d.rectangle([x0, dy, x0 + w, dy + max(6, h // 50)], fill=(70, 80, 100))
        for tx in (0.2, 0.55):
            px = x0 + int(w * tx); d.rectangle([px - w // 80, y0 + int(h * 0.3), px + w // 80, hz], fill=(70, 80, 100))
            for k in range(1, 5):
                d.line([px, y0 + int(h * 0.31), px - int(w * 0.035 * k), dy], fill=(110, 120, 140), width=2)
                d.line([px, y0 + int(h * 0.31), px + int(w * 0.035 * k), dy], fill=(110, 120, 140), width=2)
    # 호텔 건물(오른쪽): 흰 타워 + 창문
    bx, bw = x0 + int(w * 0.6), int(w * 0.26); by = y0 + int(h * 0.3)
    d.rectangle([bx, by, bx + bw, hz], fill=WHITE)
    d.rectangle([bx - w // 60, by - h // 40, bx + bw + w // 60, by], fill=INK)
    cols, rows = 3, 5; gx, gy = bw / (cols + 1), (hz - by) / (rows + 1)
    for c in range(cols):
        for rr in range(rows):
            cx, cy = bx + gx * (c + 1), by + gy * (rr + 0.8)
            d.rectangle([cx - gx * 0.25, cy - gy * 0.22, cx + gx * 0.25, cy + gy * 0.22], fill=SEA if (c + rr) % 3 else SUN)

def fit(d, text, weight, size, maxw):
    while d.textlength(text, font=f(weight, size)) > maxw: size -= 2
    return f(weight, size)

# 로고 600x600: 위 장면 꽉, 아래 띠에 짧은 이름
logo = Image.new('RGB', (600, 600), SKY); d = ImageDraw.Draw(logo)
scene(d, 0, 0, 600, 430)
d.rectangle([0, 430, 600, 600], fill=INK)
ft = fit(d, SHORT + ' 호텔', 'ExtraBold', 96, 520)
tw = d.textlength(SHORT + ' 호텔', font=ft); bb = d.textbbox((0, 0), SHORT + ' 호텔', font=ft)
d.text(((600 - tw) / 2, 515 - (bb[1] + bb[3]) / 2), SHORT + ' 호텔', font=ft, fill=WHITE)
logo.save('public/brand/logo.png'); logo.save('app/icon.png')

# 썸네일 1932x828: 왼쪽 글자(패널), 오른쪽 장면 — 전부 꽉 채움
th = Image.new('RGB', (1932, 828), (238, 243, 248)); d = ImageDraw.Draw(th)
scene(d, 1100, 0, 832, 828)
LX, MAXW = 120, 900
t1 = fit(d, NAME, 'ExtraBold', 120, MAXW); t2 = fit(d, '지금 예약 가능한 호텔, 싼 순으로', 'SemiBold', 54, MAXW); t3 = fit(d, AREAS, 'Medium', 40, MAXW)
y = 250
for text, font, col, gap in ((NAME, t1, INK, 40), ('지금 예약 가능한 호텔, 싼 순으로', t2, INK, 30), (AREAS, t3, (79, 93, 112), 0)):
    bb = d.textbbox((LX, y), text, font=font); assert bb[2] <= 1100 - 40 and bb[3] <= 828 - 40, ('넘침', text, bb)
    d.text((LX, y), text, font=font, fill=col); y = bb[3] + gap
th.save('public/brand/thumbnail.png')
print('ok', logo.size, th.size)
