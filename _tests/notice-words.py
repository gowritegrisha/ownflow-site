#!/usr/bin/env python3
"""The words of privacy.html, notice.html and dpa.html equal the rendered notice, word for word.

    python3 -I _tests/notice-words.py <folder with the three rendered files>

It works for any date: the rendered files are the input, and a missing file or folder is a failure. What the layout
adds is not counted: the table of contents, and the label each table cell repeats from its column heading (which has
to be that heading). Links have to lead to the same places.
"""

from __future__ import annotations

import html.parser
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ("privacy.html", "notice.html", "dpa.html")
BLOCKS = {"p", "li", "td", "th", "tr", "h1", "h2", "h3", "summary", "div", "section", "details", "table", "ul", "nav"}


class Main(html.parser.HTMLParser):
    """The text, links and table labels inside <main>."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.inside = False
        self.skip: list = []  # open tags of a part that is not counted
        self.text: list = []
        self.links: list = []
        self.headings: list = []
        self.labels: list = []  # (column, label)
        self.column = 0
        self.in_heading = self.in_label = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = (attrs.get("class") or "").split()
        if tag == "main":
            self.inside = True
        if not self.inside:
            return
        if self.skip:
            self.skip.append(tag)
        elif tag == "nav" and "toc" in classes:
            self.skip = [tag]
        elif "cell-label" in classes:
            self.skip, self.in_label = [tag], True
            self.labels.append([self.column, ""])
        if tag == "table":
            self.headings = []
        elif tag == "tr":
            self.column = -1
        elif tag in ("td", "th"):
            self.column += 1
            if tag == "th" and attrs.get("scope") != "row":
                self.headings.append("")
                self.in_heading = True
        elif tag == "a" and not self.skip:
            self.links.append(attrs.get("href") or "")
        if tag in BLOCKS:
            self.text.append(" ")

    def handle_endtag(self, tag):
        if tag == "main":
            self.inside = False
        if not self.inside:
            return
        if tag == "th":
            self.in_heading = False
        if self.skip:
            if self.skip.pop() == tag and not self.skip:
                if self.in_label:
                    column, label = self.labels[-1]
                    assert column < len(self.headings) and self.headings[column] == label, f"a cell is labelled {label!r}, its column is not"
                    self.in_label = False
            return
        if tag in BLOCKS:
            self.text.append(" ")

    def handle_data(self, data):
        if not self.inside:
            return
        if self.in_label:
            self.labels[-1][1] += data
        elif not self.skip:
            self.text.append(data)
            if self.in_heading:
                self.headings[-1] += data


def read(path: pathlib.Path) -> tuple[list, list]:
    parser = Main()
    parser.feed(path.read_text(encoding="utf-8"))
    words = "".join(parser.text).split()
    assert len(words) > 100, f"{path}: no text found in <main>"
    return words, parser.links


def target(href: str) -> str:
    """One spelling for a place: https://ownflow.ai/dpa.html, /dpa and dpa are the same page."""
    return re.sub(r"^(?:https://ownflow\.ai/)?([a-z-]+)(?:\.html)?(#[a-z-]+)?$", r"\1\2", href)


def differences(name: str, rendered: pathlib.Path) -> list:
    want, want_links = read(rendered)
    have, have_links = read(ROOT / name)
    wrong = []
    if want != have:
        at = next((i for i, (a, b) in enumerate(zip(want, have)) if a != b), min(len(want), len(have)))
        around = lambda words: " ".join(words[max(0, at - 8) : at + 8])
        wrong.append(f"{name}: the words differ at word {at + 1}\n  rendered: {around(want)}\n  page:     {around(have)}")
    # The site makes the support address a link; the rendered files have it as text.
    have_links = [target(h) for h in have_links if not h.startswith("mailto:")]
    want_links = [target(h) for h in want_links]
    if want_links != have_links:
        wrong.append(f"{name}: the links differ\n  rendered: {want_links}\n  page:     {have_links}")
    return wrong


def main(argv: list) -> int:
    if len(argv) != 1:
        print(__doc__, file=sys.stderr)
        return 2
    folder = pathlib.Path(argv[0])
    missing = [name for name in PAGES if not (folder / name).is_file()]
    if missing:
        print(f"notice-words: not in {folder}: {', '.join(missing)}", file=sys.stderr)
        return 1
    wrong = [line for name in PAGES for line in differences(name, folder / name)]
    if wrong:
        print("\n".join(wrong), file=sys.stderr)
        return 1
    for name in PAGES:
        print(f"{name}: {len(read(ROOT / name)[0])} words, the same as rendered")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
