# Build the home and pricing pages: python3 -I _src/home/build.py [out_dir] [--lines=design|today]
# Writes index.html, home-v4.css and home-v4.js from this folder, and pricing.html, pricing-v2.css and pricing-v2.js from
# _src/pricing (to the repo root unless out_dir is given), and sets the one sentence of download.html that goes with them.
# The output is committed, because GitHub Pages publishes this repo as it is. A second run changes nothing.
#
# The older home.css and home.js stay in the repo root as they are: a visitor's cached index.html may still ask for
# them, and they make a quick rollback. Nothing builds them any more.
import json
import os
import re
import sys

SRC = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(SRC))
PRICING = os.path.join(os.path.dirname(SRC), 'pricing')
ARGS = [a for a in sys.argv[1:] if not a.startswith('--lines=')]
OUT = ARGS[0] if ARGS else ROOT

# The lines about calls, recordings and data have two wordings, in lines.json: 'design' is the approved page's, 'today'
# describes the app as it is released now. The last word here is the one published; --lines=design builds the other
# once, without editing this file.
LINES = next((a[len('--lines='):] for a in sys.argv[1:] if a.startswith('--lines=')), 'today')


def read(name, folder=SRC):
    with open(os.path.join(folder, name), encoding='utf-8') as f:
        return f.read()


def write(name, text):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print(name, len(text.encode('utf-8')))


ICONS = json.loads(read('icons.json'))


def line_icon(name):
    return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg>' % ICONS['ui'][name]


def brand_icon(name, fill):
    return '<svg viewBox="0 0 24 24" style="fill:%s" aria-hidden="true"><path d="%s"/></svg>' % (fill, ICONS['brand'][name])


def words(text):
    return ' '.join('<span style="--n:%d">%s</span>' % (n, word) for n, word in enumerate(text.split()))


WORDS = json.loads(read('lines.json'))


def lines(text):
    # {{name}} is one of the lines with two wordings
    return re.sub(r'\{\{(\w+)\}\}', lambda m: WORDS[m.group(1)][LINES], text)


def icons(text):
    # [[i name]] is a line icon, [[d name]] only its path and [[s name colour]] a brand mark, all from icons.json
    text = re.sub(r'\[\[d (\w+)\]\]', lambda m: ICONS['ui'][m.group(1)], text)
    text = re.sub(r'\[\[i (\w+)\]\]', lambda m: line_icon(m.group(1)), text)
    return re.sub(r'\[\[s (\w+) ([^\]]+)\]\]', lambda m: brand_icon(m.group(1), m.group(2)), text)


# <!--@name--> in the page takes name.html; [[w a sentence]] wraps each word, so the script can reveal them in turn
page = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html').rstrip('\n'), read('landing-v4.src.html'))
page = icons(lines(page))
page = re.sub(r'\[\[w ([^\]]+)\]\]', lambda m: words(m.group(1)), page)
script = icons(read('v4.js'))
for built in (page, script):
    left = re.findall(r'\{\{\w+\}\}|\[\[[a-z]+ [^\]]+\]\]', built)
    assert not left, left

# the pricing page: <!--@name--> takes _src/pricing/name.html, and its data lines come from the same lines.json
pricing = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html', PRICING).rstrip('\n'), read('page.src.html', PRICING))
pricing = lines(pricing)
left = re.findall(r'\{\{\w+\}\}|<!--@[\w-]+-->', pricing)
assert not left, left

# download.html is written by hand, so only its sentence is set, whichever wording it holds
with open(os.path.join(ROOT, 'download.html'), encoding='utf-8') as f:
    download = f.read()
sentence = WORDS['download_sign_in']
assert download.count(sentence['design']) + download.count(sentence['today']) == 1
for wording in ('design', 'today'):
    download = download.replace(sentence[wording], sentence[LINES])

write('download.html', download)
write('index.html', page)
write('home-v4.css', read('v4.css'))
write('home-v4.js', script)
write('pricing.html', pricing)
write('pricing-v2.css', read('pricing.css', PRICING))
write('pricing-v2.js', read('pricing.js', PRICING))
