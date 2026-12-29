# Build the home and pricing pages: python3 -I _src/home/build.py [out_dir]
# Writes index.html, home-v7.css and home-v7.js from this folder, and pricing.html, pricing-v3.css and pricing-v2.js from
# _src/pricing (to the repo root unless out_dir is given).
# The output is committed, because GitHub Pages publishes this repo as it is. A second run changes nothing.
#
# Older versions (home.css, home.js, home-v4.*, home-v5.*, home-v6.*, pricing-v2.css) stay in the repo root as they are: a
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


# <!--@name--> in the page takes name.html
page = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html').rstrip('\n'), read('landing-v7.src.html'))
page = icons(page)


def part(name):
    return icons(read(name)).rstrip('\n')


# the script: v7.js with each /*@name*/ replaced by that file. The libraries go in as they are
script = icons(read('v7.js'))
for name in ('voice', 'phone', 'story-kit', 'story', 'stages'):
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

write('index.html', page)
write('home-v7.css', bare(read('v7.css')))
write('home-v7.js', bare(script))
write('pricing.html', pricing)
write('pricing-v3.css', read('pricing.css', PRICING))
write('pricing-v2.js', read('pricing.js', PRICING))
