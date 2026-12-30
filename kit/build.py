#!/usr/bin/env python3
"""build.py NAME: src/NAME.js + kit parts -> the wallpaper's index.html"""
import json, re, sys, pathlib
K = pathlib.Path(__file__).parent; REPO = K.resolve().parent
EV = {"key": "events", "label": "Events", "type": "select", "default": "normal", "options": [["off", "Off"], ["calm", "Now and then"], ["normal", "Normal"], ["busy", "Often"]]}
BR = {"key": "bright", "label": "Brightness", "type": "range", "min": 0.3, "max": 1.3, "step": 0.05, "default": 1, "help": "Turn down for a calmer desktop behind your icons."}
MSG = [{"key": "messages", "label": "Your messages", "type": "text", "default": "", "placeholder": "Hi Sam|Call Mom|Go outside", "help": "Separate them with | . They are mixed in with the built-in ones."},
       {"key": "only", "label": "Only my messages", "type": "toggle", "default": False, "help": "Leaves out the built-in messages."}]
for f in sys.argv[1:]:
    s = (K / 'src' / (f + '.js')).read_text(); m = re.match(r'/\*META(.*?)\*/\n', s, re.S); meta = json.loads(m[1]); body = s[m.end():]
    names = re.search(r'^const COMMON = \{(.*?)\};', body, re.S | re.M)[1], re.search(r'^const RARE = \{(.*?)\};', body, re.S | re.M)[1]
    common, rare = [re.findall(r"(\w+):", re.sub(r'//.*', '', n)) for n in names]
    P = []
    for p in meta['params']: P += {'EV': [EV], 'BR': [BR], 'MSG': MSG}[p] if isinstance(p, str) else [p]
    P += [{"key": "event", "label": "Repeat one event", "type": "select", "group": "testing", "default": "", "options": [["", "Off (normal)"]] + [[n, n] for n in common] + [[n, n + " (rare)"] for n in rare] + [["all", "All, one after another"]]},
          {"key": "speed", "label": "Time speed", "type": "range", "min": 0.25, "max": 10, "step": 0.25, "default": 1, "group": "testing", "help": "Runs time faster (for testing)."},
          {"key": "debug", "label": "Debug overlay", "type": "toggle", "default": False, "group": "testing"}]
    j = lambda o: json.dumps(o, ensure_ascii=False)
    head = '{\n "about": "Settings panel for the Backgrounds app. Each param is one #key=value option of this page.",\n "name": %s,\n "description": %s,\n "mouse": %s,\n "params": [\n%s\n ]\n}' % (j(meta['name']), j(meta['description']), j(meta['mouse']), ',\n'.join('  ' + j(p) for p in P))
    def wrapn(ns, ind):
        out, l = [], ''
        for n in ns:
            if len(l) + len(n) > 96: out.append(l.rstrip()); l = ''
            l += n + ' '
        return ('\n' + ' ' * ind).join(out + [l.rstrip()])
    opts = '\n'.join('     ' + l for l in meta['options'] + ["#messages=Hi|Yo    your own messages, separated by |      #only  leaves out the built-in ones" if 'MSG' in meta['params'] else '', "#events=normal     off calm normal busy      #bright=1", "#event=name        test mode: repeat one event (or \"all\" to cycle through every event)", "#speed=3           run time faster (for testing)      #debug  show the current event", "#mouse             follow the pointer in a browser (in the app: Settings, General, \"React to the mouse\")"] if l)
    kit = ''.join((K / (k + '.js')).read_text().rstrip() + '\n\n' for k in meta['kit'])
    html = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>{meta['name']} Wallpaper</title>
<script type="application/json" id="wallpaper-settings">
{head}
</script>
<style>
  html, body {{ margin: 0; height: 100%; overflow: hidden; background: {meta.get('back', '#000')}; }}
  canvas {{ width: 100vw; height: 100vh; display: block; }}
  #dbg {{ position: fixed; left: 8px; bottom: 8px; color: #fff; background: #000a; font: 12px monospace; padding: 3px 6px; }}
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
'use strict';
/* =====================================================================
   {meta['name'].upper()}: {meta['tagline']}
   Options (add to the end of the address, joined with &):
{opts}
   Events: {wrapn(common, 11)}
           rare: {wrapn(rare, 17)}
   {meta['how']}
   ===================================================================== */
{kit}{body.rstrip()}
</script>
</body>
</html>
"""
    d = REPO / ('Wallpaper - ' + f); d.mkdir(exist_ok=True); (d / 'index.html').write_text(html)
    print(f, len(html), 'bytes;', len(common), 'common +', len(rare), 'rare')
