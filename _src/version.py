# python3 -I _src/version.py [x.y.z]
# Writes the app's version into download.html and the two text copies of that page, so that nobody types it by hand.
# With no number it asks GitHub for the latest release, which is the one the download button serves.
# _tests/version.test.mjs fails while the page is behind that release.
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ('download.html', 'llms.txt', 'llms-full.txt')
LATEST = 'https://api.github.com/repos/gowritegrisha/ownflow-releases/releases/latest'


def latest():
    request = urllib.request.Request(LATEST, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'ownflow-site'})
    with urllib.request.urlopen(request, timeout=20) as answer:
        return json.load(answer)['tag_name']


version = (sys.argv[1] if len(sys.argv) > 1 else latest()).removeprefix('v')
assert re.fullmatch(r'\d+\.\d+\.\d+', version), version

# every file is read and checked before any of them is written
new = {}
for name in FILES:
    with open(os.path.join(ROOT, name), encoding='utf-8', newline='') as f:
        new[name], found = re.subn(r'\bOwnflow \d+\.\d+\.\d+', 'Ownflow ' + version, f.read())
    assert found == 1, '%s names the version %d times' % (name, found)
for name, text in new.items():
    with open(os.path.join(ROOT, name), 'w', encoding='utf-8', newline='') as f:
        f.write(text)
    print(name, version)
