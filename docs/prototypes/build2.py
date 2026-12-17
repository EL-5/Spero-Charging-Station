"""Assemble the Direction D build.

    python3 -I build2.py                 -> /home/claude/spero2/spero-c.html
    python3 -I build2.py out-s1.html     -> /home/claude/spero2/out-s1.html

Pass your own output name when several agents build at once, so two runs
never write the same file.
"""
import os, sys

P = '/home/claude/spero2/parts/'
parts = ['c-a.html',      # tokens            — design systems
         'c-b.html',      # components        — design systems
         'c-shell.html',  # workspace chrome
         'c-data.html',   # data model
         'c-s1.html',     # launch & account  — splash onboard auth verify profilesetup
         'c-s2.html',     # find & choose     — home map station navigate charger
         'c-s3.html',     # charge            — scan starting session complete
         'c-s4.html',     # money & manage    — wallet history receipt garage favorites notifs profile
         'c-docs.html',   # foundations + components views — design systems
         'c-app.html']    # registry + logic  (must stay last)

out = []
for p in parts:
    fp = os.path.join(P, p)
    out.append(open(fp, encoding='utf-8').read() if os.path.exists(fp)
               else '<!-- %s not written yet -->' % p)
name = sys.argv[1] if len(sys.argv) > 1 else 'spero-c.html'
# second arg: only these screen parts, e.g. "c-s3" — keeps a build free of a
# sibling designer's half-written file while several people work at once
if len(sys.argv) > 2:
    keep = set(x if x.endswith('.html') else x + '.html' for x in sys.argv[2].split(','))
    import re as _re
    screen = _re.compile(r'^c-s\d+\.html$')          # c-s1..c-s4, never c-shell
    out = [('<!-- %s omitted -->' % p) if (screen.match(p) and p not in keep) else chunk
           for p, chunk in zip(parts, out)]

s = '\n'.join(out)
s = s.replace('__LOGO__', open('/home/claude/brand/logo_b64.txt').read().strip())
s = s.replace('__MARK__', open('/home/claude/brand/mark_b64.txt').read().strip())
dst = name if os.path.isabs(name) else os.path.join('/home/claude/spero2/', name)
open(dst, 'w', encoding='utf-8').write(s)
print(len(s) // 1024, 'KB ->', dst)
