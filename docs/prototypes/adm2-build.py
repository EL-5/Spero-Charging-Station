"""Assemble SPERO Control v2 — seven destinations, one wizard, six roles.

    python3 -I adm2-build.py                  -> /home/claude/spero2/spero-control.html
    python3 -I adm2-build.py out-x.html       -> that file instead
    python3 -I adm2-build.py out-x.html s1    -> only that screen part, for parallel work
"""
import os, sys

P = '/home/claude/spero2/parts/'
parts = ['c-a.html',         # tokens      — shared with the driver app, unchanged
         'c-b.html',         # components  — shared, unchanged
         'adm2-chrome.html', # desktop chrome: rail, top bar + role menu, tabs, drawer, wizard
         'c-data.html',      # the model the driver app runs on
         'c-adm.html',       # the console's own model
         'adm2-s1.html',     # Today · Chargers · Add a charger (the wizard)
         'adm2-s2.html',     # Charging now · Problems · Money · Drivers · Settings
         'adm2-app.html']    # routing, roles, the switcher   (must stay last)

out = []
for p in parts:
    fp = os.path.join(P, p)
    out.append(open(fp, encoding='utf-8').read() if os.path.exists(fp)
               else '<!-- %s not written yet -->' % p)

name = sys.argv[1] if len(sys.argv) > 1 else 'spero-control.html'
if len(sys.argv) > 2:
    keep = {('adm2-' + x if not x.startswith('adm2-') else x).replace('.html', '') + '.html'
            for x in sys.argv[2].split(',')}
    out = [('<!-- %s omitted -->' % p) if (p.startswith('adm2-s') and p not in keep) else c
           for p, c in zip(parts, out)]

s = '\n'.join(out)
s = s.replace('__LOGO__', open('/home/claude/brand/logo_b64.txt').read().strip())
s = s.replace('__MARK__', open('/home/claude/brand/mark_b64.txt').read().strip())
dst = name if os.path.isabs(name) else os.path.join('/home/claude/spero2/', name)
open(dst, 'w', encoding='utf-8').write(s)
print(len(s) // 1024, 'KB ->', dst)
