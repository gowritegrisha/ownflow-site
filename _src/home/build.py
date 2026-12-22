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

# How long the 20-word email takes to say, in seconds. It is speaking time only, a benchmark of 150 words a minute, not
# a measurement of Ownflow. After a measurement on a real Mac, change this one number and rebuild: the race label, both
# clocks, the typed text shown without JavaScript and the script all follow. The FAQ answer "They speak about 150" is
# text and stays as written until someone changes it.
SAY_SECONDS = 8
TYPE_WORDS_PER_MINUTE = 52  # the Aalto and Cambridge figure, also in the FAQ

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


# <!--@name--> in the page takes name.html: the symbols, the structured data, the voice tracks and the keys
page = re.sub(r'<!--@([\w-]+)-->', lambda m: read(m.group(1) + '.html').rstrip('\n'), read('landing-v4.src.html'))
# [[i name]] is a line icon and [[s name]] a brand mark, both from icons.json
page = re.sub(r'\[\[i (\w+)\]\]', lambda m: svg_icon(m.group(1)), page)
page = re.sub(r'\[\[s (\w+)\]\]', lambda m: brand_icon(m.group(1)), page)

# The race as it stands at second SAY_SECONDS, which is what a visitor sees with reduced motion or without JavaScript:
# the spoken email is done, and the typed one has the share of its letters that the typist has reached by then.
email = re.search(r'<div class="b" id="b2">([^<]*)</div>', page).group(1)
typing_seconds = len(re.findall(r'\S+\s*', email)) / TYPE_WORDS_PER_MINUTE * 60
typed = email[: int(len(email) * min(1, SAY_SECONDS / typing_seconds) + 0.5)]
page = page.replace('{{typed}}', typed)
for name, value in (('say_seconds', str(SAY_SECONDS)), ('say_clock', '0:%02d' % SAY_SECONDS)):
    page = page.replace('{{%s}}' % name, value)
left = re.findall(r'\{\{\w+\}\}|\[\[[a-z]+ \w+\]\]', page)
assert not left, left

script = read('v4.js').replace('{{say_seconds}}', str(SAY_SECONDS))
assert '{{' not in script

write('index.html', page)
write('home-v4.css', read('v4.css'))
write('home-v4.js', script)
