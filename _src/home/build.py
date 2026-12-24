# Build the home and pricing pages: python3 -I _src/home/build.py [out_dir]
# Writes index.html, home-v6.css and home-v6.js from this folder, and pricing.html, pricing-v3.css and pricing-v2.js from
# _src/pricing (to the repo root unless out_dir is given).
# The output is committed, because GitHub Pages publishes this repo as it is. A second run changes nothing.
#
# Older versions (home.css, home.js, home-v4.*, home-v5.*, pricing-v2.css) stay in the repo root as they are: a
# visitor's cached page may still ask for them, and they make a quick rollback. Nothing builds them any more.
import json
import os
import re
import sys

SRC = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(SRC))
PRICING = os.path.join(os.path.dirname(SRC), 'pricing')
OUT = sys.argv[1] if len(sys.argv) > 1 else ROOT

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


def icons(text):
    # [[i name]] is a line icon, [[d name]] only its path and [[s name colour]] a brand mark, all from icons.json
    text = re.sub(r'\[\[d (\w+)\]\]', lambda m: ICONS['ui'][m.group(1)], text)
    text = re.sub(r'\[\[i (\w+)\]\]', lambda m: line_icon(m.group(1)), text)
    return re.sub(r'\[\[s (\w+) ([^\]]+)\]\]', lambda m: brand_icon(m.group(1), m.group(2)), text)



def js_string(text):
    # text for a single-quoted string in the script
    return text.replace('\\', '\\\\').replace("'", "\\'").replace('\n', ' ').replace('</', '<\\/')


def bare(text):
    # without the comments that have their own lines; the sources keep them, visitors don't download them
    return re.sub(r'(?m)^[ \t]*/\*(?:(?!\*/)[\s\S])*\*/[ \t]*$\n?', '', text)


VOICES = json.loads(read('voice.json'))
MAC_CSS = bare(read('mac.css')).rstrip('\n')


def tight(take):
    # the loudness, one digit every 0.05 s, as a string. Each word as word|silence before it|its length, in 0.01 s
    out, end = dict(take, lv=''.join(str(n) for n in take['lv'])), 0
    if isinstance(take['w'][0][0], str):
        row = []
        for word, a, b, *um in take['w']:
            a, b = round(a * 100), round(b * 100)
            row += [('~' if um else '') + word, str(a - end or ''), str(b - a)]
            end = b
        out['w'] = '|'.join(row)
    return out


def said(name):
    # the words of one recording, each with the second it starts at; a word marked in the data is one cleanup takes out
    return ''.join('<span%s data-t="%s">%s </span>' % (' class=um' if len(word) > 3 else '', word[1], word[0])
                   for word in VOICES[name]['w'])


def card(name):
    # a card as it ends up, for a page without JavaScript: a declarative shadow root the script later takes over
    return '<template shadowrootmode="open"><style>%s</style><div class="st" inert>%s</div></template>' % (
        MAC_CSS, read('card-%s.html' % name).rstrip('\n'))


# <!--@name--> in the page takes name.html; [[w a sentence]] wraps each word, so the script can reveal them in turn
page = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html').rstrip('\n'), read('landing-v6.src.html'))
page = re.sub(r'\[\[say (\w+)\]\]', lambda m: said(m.group(1)), page)
page = icons(page)
page = re.sub(r'\[\[card (\w+)\]\]', lambda m: card(m.group(1)), page)
page = re.sub(r'\[\[w ([^\]]+)\]\]', lambda m: words(m.group(1)), page)


def part(name):
    return icons(read(name)).rstrip('\n')


# the script: v6.js with each /*@name*/ replaced by that file. The libraries go in as they are
script = icons(read('v6.js'))
for name in ('voice', 'phone', 'mac', 'scene1', 'scenes'):
    assert script.count('/*@%s*/' % name) == 1, name
    script = script.replace('/*@%s*/' % name, part(name + '.js'))
for name in ('phone', 'mac'):
    assert script.count('/*@%s-lib*/' % name) == 1, name
    script = script.replace('/*@%s-lib*/' % name, read(name + '-lib.js').rstrip('\n'))
times = [word[1] for word in VOICES['phone_en']['w']]
for mark, value in (('voices', json.dumps({k: tight(v) for k, v in VOICES.items()}, ensure_ascii=False, separators=(',', ':'))),
                    ('call', json.dumps(tight(json.loads(read('call.json'))), ensure_ascii=False, separators=(',', ':'))),
                    ('phone_times', json.dumps(times, separators=(',', ':'))),
                    ('phone_css', js_string(bare(read('phone.css')).rstrip('\n'))),
                    ('mac_css', js_string(MAC_CSS))):
    assert script.count('{{%s}}' % mark) == 1, mark
    script = script.replace('{{%s}}' % mark, value)
for built in (page, script):
    left = re.findall(r'\{\{\w+\}\}|\[\[[a-z]+ [^\]]+\]\]|/\*@[\w-]+\*/', built)
    assert not left, left

# the pricing page: <!--@name--> takes _src/pricing/name.html, and so does one inside that file
def include(text):
    return re.sub(r'<!--@([\w-]+)-->', lambda m: include(read(m.group(1) + '.html', PRICING).rstrip('\n')), text)


pricing = include(read('page.src.html', PRICING))
left = re.findall(r'\{\{\w+\}\}|<!--@[\w-]+-->', pricing)
assert not left, left

write('index.html', page)
write('home-v6.css', bare(read('v6.css')))
write('home-v6.js', bare(script))
write('pricing.html', pricing)
write('pricing-v3.css', read('pricing.css', PRICING))
write('pricing-v2.js', read('pricing.js', PRICING))
