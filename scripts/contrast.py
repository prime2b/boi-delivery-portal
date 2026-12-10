"""Calcula razões de contraste WCAG 2.2 para os pares de tokens propostos (P0)."""
import sys

def lum(h):
    h = h.lstrip('#'); r, g, b = (int(h[i:i+2], 16) / 255 for i in (0, 2, 4))
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

PAIRS = [
    ("text-primary #211B19 / canvas #FAF9F7", "#211B19", "#FAF9F7", 4.5),
    ("text-primary #211B19 / surface #FFFFFF", "#211B19", "#FFFFFF", 4.5),
    ("text-muted #6B625E / surface #FFFFFF", "#6B625E", "#FFFFFF", 4.5),
    ("text-muted #6B625E / canvas #FAF9F7", "#6B625E", "#FAF9F7", 4.5),
    ("text-muted #6B625E / cream #F8E9DA", "#6B625E", "#F8E9DA", 4.5),
    ("on-primary #FFFFFF / brand-primary #781215", "#FFFFFF", "#781215", 4.5),
    ("brand-primary #781215 / surface #FFFFFF (texto/link)", "#781215", "#FFFFFF", 4.5),
    ("brand-primary #781215 / cream #F8E9DA", "#781215", "#F8E9DA", 4.5),
    ("on-accent #211B19 / brand-accent #FFD03C", "#211B19", "#FFD03C", 4.5),
    ("brand-primary #781215 / brand-accent #FFD03C", "#781215", "#FFD03C", 4.5),
    ("branco #FFFFFF / brand-accent #FFD03C (PROIBIDO p/ texto)", "#FFFFFF", "#FFD03C", 4.5),
    ("branco #FFFFFF / campaign-red #E03535 (somente texto grande >=24px ou 19px bold)", "#FFFFFF", "#E03535", 3.0),
    ("branco #FFFFFF / site-red #C23631", "#FFFFFF", "#C23631", 4.5),
    ("site-heading #A01F1F / surface #FFFFFF", "#A01F1F", "#FFFFFF", 4.5),
    ("accent #FFD03C / brand-primary #781215 (destaque não textual)", "#FFD03C", "#781215", 3.0),
    ("border-control #8A817C / surface #FFFFFF (não textual)", "#8A817C", "#FFFFFF", 3.0),
    ("border decorativa #E8E3DF / surface #FFFFFF (não textual)", "#E8E3DF", "#FFFFFF", 3.0),
    ("focus-ring #1D4ED8 / surface #FFFFFF (não textual)", "#1D4ED8", "#FFFFFF", 3.0),
    ("success #166534 / surface", "#166534", "#FFFFFF", 4.5),
    ("warning #92400E / surface", "#92400E", "#FFFFFF", 4.5),
    ("danger #B91C1C / surface", "#B91C1C", "#FFFFFF", 4.5),
    ("info #1D4ED8 / surface", "#1D4ED8", "#FFFFFF", 4.5),
    ("success #166534 / success-bg #DCFCE7", "#166534", "#DCFCE7", 4.5),
    ("warning #92400E / warning-bg #FEF3C7", "#92400E", "#FEF3C7", 4.5),
    ("danger #B91C1C / danger-bg #FEE2E2", "#B91C1C", "#FEE2E2", 4.5),
    ("info #1D4ED8 / info-bg #DBEAFE", "#1D4ED8", "#DBEAFE", 4.5),
    ("sidebar texto #FFFFFF / brand-primary #781215", "#FFFFFF", "#781215", 4.5),
    ("sidebar muted #E9CFCF / brand-primary #781215", "#E9CFCF", "#781215", 4.5),
]

print("| Par | Razão | Mínimo | Resultado |\n|---|---|---|---|")
fails = 0
for name, fg, bg, need in PAIRS:
    r = ratio(fg, bg); ok = r >= need
    fails += (not ok) and "PROIBIDO" not in name and "decorativa" not in name
    print(f"| {name} | {r:.2f}:1 | {need}:1 | {'passa' if ok else 'NÃO passa'} |")
sys.exit(1 if fails else 0)
