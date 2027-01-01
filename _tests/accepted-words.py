#!/usr/bin/env python3
"""The publishing pages say what the accepted review pages say, word for word.

    python3 -I _tests/accepted-words.py <folder with the review pages>

The review pages show a change: removed words in <del>, new words in <ins>, each new one with its number in <sup>.
With the marks resolved, <main> of privacy.html, notice.html, dpa.html and terms.html has to equal the site's, block
for block and link for link, once [number], [número] and [date] hold what the site's own version lines say. The review
page withdraw.html shows screens and not the page itself: each new sentence on it has to be in the word file of its
language.
"""

from __future__ import annotations

import html.parser
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ("privacy.html", "notice.html", "dpa.html", "terms.html")
BLOCKS = {"p", "li", "td", "th", "tr", "h1", "h2", "h3", "summary", "div", "section", "details", "table", "ul", "nav"}


class Main(html.parser.HTMLParser):
    """The blocks of text and the links inside <main>, as they read with the marks resolved."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.inside = False
        self.removed = 0
        self.number = self.marked = False
        self.text: list = []
        self.links: list = []

    def handle_starttag(self, tag, attrs):
        if tag == "main":
            self.inside = True
        if not self.inside:
            return
        if tag == "del":
            self.removed += 1
        elif tag == "sup" and self.marked:
            self.number = True
        self.marked = tag == "ins"
        if self.removed:
            return
        if (dict(attrs).get("class") or "").startswith("cell-"):
            self.text.append(" ")  # a cell's label and its value are two words apart, marks or no marks
        if tag == "a":
            href = dict(attrs).get("href") or ""
            self.links.append(re.sub(r"\.html(?=#|$)", "", href.removeprefix("https://ownflow.ai/")))
        if tag in BLOCKS:
            self.text.append(f"\n<{tag}> ")

    def handle_endtag(self, tag):
        if tag == "main":
            self.inside = False
        if not self.inside:
            return
        self.marked = False
        if tag == "del":
            self.removed -= 1
        elif tag == "sup":
            self.number = False
        elif tag in BLOCKS and not self.removed:
            self.text.append("\n")

    def handle_data(self, data):
        self.marked = False
        if self.inside and not self.removed and not self.number:
            self.text.append(data.replace("\n", " "))

    def blocks(self) -> list:
        lines = (" ".join(line.split()) for line in "".join(self.text).split("\n"))
        return [line for line in lines if line and not re.fullmatch(r"<[a-z0-9]+>", line)]


def read(path: pathlib.Path) -> Main:
    parser = Main()
    parser.feed(path.read_text(encoding="utf-8"))
    parser.close()
    return parser


def version_of(page: str) -> str:
    found = re.search(r"<p>(?:Version|Versión) (\d{4}-\d{2}-\d{2}\.\d+)\.", page)
    assert found, "no version line"
    return found.group(1)


def pages(review: pathlib.Path) -> list:
    problems = []
    site = {name: (ROOT / name).read_text(encoding="utf-8") for name in PAGES}
    notice = {version_of(site[name]) for name in ("privacy.html", "notice.html", "dpa.html")}
    assert len(notice) == 1, f"the three notice pages carry different numbers: {sorted(notice)}"
    day = re.search(r"In force from (\d{1,2} [A-Z][a-z]+ \d{4})\.", site["notice.html"])
    assert day, "no day in force on the full notice"
    for name in PAGES:
        number = version_of(site[name])
        want, have = read(review / name), read(ROOT / name)
        wanted = [line.replace("[number]", number).replace("[número]", number).replace("[date]", day.group(1)) for line in want.blocks()]
        had = have.blocks()
        if wanted != had:
            first = next((i for i, (a, b) in enumerate(zip(wanted, had)) if a != b), min(len(wanted), len(had)))
            problems.append(f"{name}: block {first + 1} differs\n  accepted: {wanted[first:first + 1]}\n  site:     {had[first:first + 1]}")
        elif want.links != have.links:
            problems.append(f"{name}: the links differ: {[x for x in want.links if x not in have.links]}")
        else:
            print(f"{name}: {len(had)} blocks and {len(have.links)} links, as accepted, version {number}")
    print(f"in force from {day.group(1)}")
    return problems


def sentences(review: pathlib.Path) -> list:
    """(language, sentence) for every new sentence on the review page of the withdrawal screens."""
    page = (review / "withdraw.html").read_text(encoding="utf-8").split("</aside>", 1)[1]
    english, spanish = page.split('id="es"', 1)
    found = []
    for language, part in (("en", english), ("es", spanish)):
        for inner in re.findall(r"<ins[^>]*>(.*?)</ins>", part, re.S):
            text = html.unescape(re.sub(r"<sup>\d+</sup>|<[^>]+>", "", inner))
            found.append((language, " ".join(text.split())))
    assert found, "no new sentence on the review page"
    return found


def words(review: pathlib.Path) -> list:
    problems = []
    files = {lang: json.loads((ROOT / "billing" / f"words.{lang}.json").read_text(encoding="utf-8")) for lang in ("en", "es")}
    found = sentences(review)
    for language, sentence in found:
        said = [
            key for key, value in files[language].items()
            # a {date} or {plan} of the file is filled in on the review page; a sentence may also end a longer line
            if re.fullmatch(re.sub(r"\\\{\w+\\\}", ".+?", re.escape(" ".join(value.split()))), sentence)
            or " ".join(value.split()).endswith(f". {sentence}")
        ]
        if not said:
            problems.append(f"words.{language}.json: no line says: {sentence}")
    print(f"withdraw and account: {len(found)} new sentences checked against the word files")
    return problems


def main(argv: list) -> int:
    if len(argv) != 1 or not pathlib.Path(argv[0]).is_dir():
        print("usage: python3 -I _tests/accepted-words.py <folder with the review pages>", file=sys.stderr)
        return 2
    review = pathlib.Path(argv[0])
    problems = pages(review) + words(review)
    for problem in problems:
        print(problem, file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
