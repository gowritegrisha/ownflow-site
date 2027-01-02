# Build the home and pricing pages: python3 -I _src/home/build.py [out_dir]
# Writes index.html, home-v8.css and home-v8.js from this folder, and pricing.html, pricing-v3.css and pricing-v2.js from
# _src/pricing (to the repo root unless out_dir is given).
# The output is committed, because GitHub Pages publishes this repo as it is. A second run changes nothing.
#
# Older versions (home.css, home.js, home-v4.*, home-v5.*, home-v6.*, pricing-v2.css) stay in the repo root as they are: a
# visitor's cached page may still ask for them, and they make a quick rollback. Nothing builds them any more.
import argparse
import base64
import json
import math
import os
import re

SRC = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(SRC))
PRICING = os.path.join(os.path.dirname(SRC), 'pricing')
parser = argparse.ArgumentParser()
parser.add_argument('out_dir', nargs='?', default=ROOT)
parser.add_argument('--legacy-v7', action='store_true')
parser.add_argument('--standalone', metavar='HTML')
args = parser.parse_args()
OUT = args.out_dir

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


def flat(css):
    # a shadow root's stylesheet, without comments and line breaks
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S).replace('\n', '')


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


def still_wave():
    # A phone's line as a picture, for the first paint and for a page without the script: the loop's last words and first
    # two on the left, the loudness of the coming sound as bars on the right. It is 600 wide and never scales: a narrower
    # screen crops both outer ends, so the pill in the middle (178 wide) always covers the same place.
    take, half, mid = VOICES['en_hero'], 89, 66

    def y(x):
        return mid + 15 * math.sin(x / 390 * 5.2) * min(1, abs(x) / (390 * 0.3))

    words = [w[0] for w in take['w']]
    phrase = ' '.join(words[-3:]) + '\u2003' + ' '.join(words[:2])
    path = 'M' + ' L'.join('%d %.1f' % (x, y(x)) for x in range(-300, -half + 1, 6)) + ' L%d %.1f' % (-half, y(-half))
    bars = ''
    for i in range((300 - half) // 6):
        x = half + i * 6
        tall = 4 + (take['lv'][(12 + i * 2) % len(take['lv'])] / 9) ** 1.25 * 28
        fade = min(1, (300 - x) / 24)
        bars += '<rect x="%d" y="%.1f" width="3.4" height="%.1f" rx="1.2"%s/>' % (x, y(x + 1.7) - tall / 2, tall, '' if fade == 1 else ' opacity="%.2f"' % fade)
    return ('<svg class="sv" viewBox="-300 0 600 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
            '<path id="p-still" d="%s" fill="none"/><text dominant-baseline="middle"><textPath href="#p-still" startOffset="100%%" text-anchor="end">%s</textPath></text>%s</svg>'
            % (path, phrase, bars))


# <!--@name--> in the page takes name.html
page = read('landing-v7.src.html')
assert page.count('<!--@still-wave-->') == 1
page = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html').rstrip('\n'), page.replace('<!--@still-wave-->', still_wave()))
page = icons(page)


def part(name):
    return icons(read(name)).rstrip('\n')


# the script: v7.js with each /*@name*/ replaced by that file. The libraries go in as they are
script = icons(read('v7.js'))
for name in ('voice', 'phone', 'story-kit', 'story', 'stages', 'hero-phone'):
    assert script.count('/*@%s*/' % name) == 1, name
    script = script.replace('/*@%s*/' % name, part(name + '.js'))
assert script.count('/*@phone-lib*/') == 1
script = script.replace('/*@phone-lib*/', read('phone-lib.js').rstrip('\n'))
times = [word[1] for word in VOICES['phone_en']['w']]
for mark, value in (('voices', json.dumps({k: tight(v) for k, v in VOICES.items()}, ensure_ascii=False, separators=(',', ':'))),
                    ('phone_times', json.dumps(times, separators=(',', ':'))),
                    ('phone_css', js_string(bare(read('phone.css')).rstrip('\n'))),
                    ('kit_css', js_string(flat(read('story-kit.css')))),
                    ('story_css', js_string(flat(read('story.css')))),
                    ('stages_css', js_string(flat(read('stages.css'))))):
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

# Retain a reproducible fixture for cached v7 pages and their playback tests.
if args.legacy_v7:
    write('legacy-v7.html', page)
    write('home-v7.css', bare(read('v7.css')))
    write('home-v7.js', bare(script))

def bundle(names, extension):
    parts = [bare(read('v8/' + name + '.' + extension)) for name in names.split()]
    return re.sub(r'(?m)^[ \t]*//[^\n]*\n', '', '\n'.join(parts))


home = read('v8/landing.src.html').replace('<!--@json-ld-->', read('json-ld.html').rstrip())
styles = bundle('hero story call meetings proofs interview writing pill follow iphone pricing', 'css')
scripts = bundle('hero scenes proofs pill iphone writing rewrite follow pricing call meetings', 'js')
hero = {k: tight(v) for k, v in VOICES.items() if k.endswith('_hero')}
assert scripts.count('{{voices}}') == 1
scripts = scripts.replace('{{voices}}', json.dumps(hero, ensure_ascii=False, separators=(',', ':')))


def data_url(name):
    types = {'svg': 'image/svg+xml', 'webp': 'image/webp', 'woff2': 'font/woff2', 'm4a': 'audio/mp4'}
    with open(os.path.join(ROOT, name), 'rb') as asset:
        return 'data:' + types[name.split('.')[-1]] + ';base64,' + base64.b64encode(asset.read()).decode()


def standalone():
    page = home.replace('<script src="analytics.js"></script>', '')
    page = re.sub(r'(src|href)="((?:assets/home/|fonts/)?[\w.-]+\.(?:webp|svg|woff2))"',
                  lambda m: m[1] + '="' + data_url(m[2]) + '"', page)
    css = styles.replace('fonts/onest.woff2', data_url('fonts/onest.woff2'))
    recordings = {key: data_url('assets/home/voice/' + key + '.m4a') for key in hero}
    audio = "'assets/home/voice/'+H.k+'.m4a'"
    assert scripts.count(audio) == 1
    js = scripts.replace(audio, json.dumps(recordings) + '[H.k]')
    page = page.replace('<link rel="stylesheet" href="home-v8.css">', '<style>' + css + '</style>')
    page = re.sub(r'<script src="home-v8.js"[^>]*></script>', lambda _: '<script>' + js + '</script>', page)
    # Keep local fragments in the file. Other navigation still points to the site.
    return re.sub(r'<a ([^>]*?)href="(?!#|https?:|mailto:)', r'<a \1href="https://ownflow.ai/', page)


if args.standalone:
    with open(args.standalone, 'w', encoding='utf-8') as output:
        output.write(standalone())
else:
    write('index.html', home)
    write('home-v8.css', styles)
    write('home-v8.js', scripts)
    write('pricing.html', pricing)
    write('pricing-v3.css', read('pricing.css', PRICING))
    write('pricing-v2.js', read('pricing.js', PRICING))
