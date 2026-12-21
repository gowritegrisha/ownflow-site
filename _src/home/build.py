# Build the home page: python3 -I _src/home/build.py [out_dir]
# Writes index.html, home-v4.css and home-v4.js (to the repo root unless out_dir is given). The output is committed,
# because GitHub Pages publishes this repo as it is. A second run changes nothing.
#
# The older home.css and home.js stay in the repo root as they are: a visitor's cached index.html may still ask for
# them, and they make a quick rollback. Nothing builds them any more.
import json
import os
import re
import sys

SRC = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(SRC))


def read(name):
    with open(os.path.join(SRC, name), encoding='utf-8') as f:
        return f.read()


def write(name, text):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print(name, len(text.encode('utf-8')))


ICONS = json.loads(read('icons.json'))


def svg_icon(name):
    return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg>' % ICONS['ui'][name]


def brand_icon(name):
    return '<svg class="s%s" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg>' % (
        ' zm' if name == 'zoom' else '', ICONS['brand'][name])


# <!--@name--> in the page takes name.html: the symbols, the structured data, the iPhone screens and the first
# frames of the two drawn windows (written by tools/prerender-frames.mjs)
page = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html').rstrip('\n'), read('landing-v4.src.html'))
# [[i name]] is a line icon and [[s name]] a brand mark, both from icons.json
page = re.sub(r'\[\[i (\w+)\]\]', lambda m: svg_icon(m.group(1)), page)
page = re.sub(r'\[\[s (\w+)\]\]', lambda m: brand_icon(m.group(1)), page)
left = re.findall(r'\{\{\w+\}\}|\[\[[a-z]+ \w+\]\]', page)
assert not left, left

# the script carries only the icons it names, in quotes
script = read('v4.js')
named = set(re.findall(r"""['"]([a-z]+)['"]""", script))
script = script.replace('{{icons}}', json.dumps({k: v for k, v in sorted(ICONS['ui'].items()) if k in named}, ensure_ascii=False))
script = script.replace('{{si}}', json.dumps({k: v for k, v in sorted(ICONS['brand'].items()) if k in named}, ensure_ascii=False))
assert '{{' not in script

write('index.html', page)
write('home-v4.css', read('v4.css'))
write('home-v4.js', script)
