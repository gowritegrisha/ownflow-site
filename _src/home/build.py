# Build the home page: python3 -I _src/home/build.py [out_dir]
# Writes index.html, home.css and home.js (to the repo root unless out_dir is given). The output is committed, because
# GitHub Pages publishes this repo as it is. A second run changes nothing.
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


# <!--@name--> in the page takes name.html: the inline SVG symbols and the mark
write('index.html', re.sub(r'<!--@(\w+)-->', lambda m: read(m.group(1) + '.html'), read('landing-v3.src.html')))
write('home.css', read('v3.css'))
write('home.js', read('core.js') + read('v3.js'))
