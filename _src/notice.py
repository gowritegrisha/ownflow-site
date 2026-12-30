#!/usr/bin/env python3
"""Make privacy.html, notice.html and dpa.html from the rendered notice.

The words come from the renderer in the voice-app repo. This script only puts them into the site's layout: the head,
header and footer stay as the page has them, and <main> is written again with the table of contents, the folds and
the labelled table cells. From the repo root:

    python3 -I _src/notice.py --voice-app ../voice-app --date 2026-12-26 --set site_email_code=true --keep <folder>
    python3 -I _tests/notice-words.py <folder>

`--keep` leaves the rendered files in <folder> for the word check. `--rendered <folder>` takes files that are already
rendered instead of running the renderer. The voice-app checkout is not changed: the renderer runs on a copy.
"""

from __future__ import annotations

import argparse
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ("privacy.html", "notice.html", "dpa.html")
RENDERER = "publish-2026-12-29.1"
EMAIL = "support@ownflow.ai"

# The section ids of the privacy page, by heading. A new heading has to be added here and to its table of contents.
PRIVACY_IDS = {
    "Without an account, and this website": "free-app",
    "Who is responsible": "responsible",
    "Text that goes to an AI provider": "ai-provider",
    "What an account is used for": "purpose",
    "Connected apps": "connected-apps",
    "What stays on your Mac": "where",
    "Ownflow on iPhone": "iphone",
    "Who receives data": "processors",
    "How long Ownflow keeps it": "retention",
    "Your rights": "rights",
}


class Links:
    """Site addresses and data-cta-id values, numbered in the order they appear."""

    def __init__(self, page: str):
        self.page = page
        self.seen: dict[str, int] = {}

    def cta(self, slot: str) -> str:
        self.seen[slot] = self.seen.get(slot, 0) + 1
        number = self.seen[slot]
        return f"{self.page}-{slot}" + (f"_{number}" if number > 1 else "")

    def anchor(self, match: re.Match) -> str:
        if match.group(0) == EMAIL:
            return f'<a href="mailto:{EMAIL}" data-cta-id="{self.cta("email_link")}">{EMAIL}</a>'
        href, text = match.group(1), match.group(2)
        own = re.fullmatch(r"https://ownflow\.ai/([a-z-]+)(?:\.html)?(?:#([a-z-]+))?", href)
        if own:
            name, anchor = own.group(1), own.group(2)
            href = name + (f"#{anchor}" if anchor else "")
            slot = f"{name}_{anchor}_link" if anchor else f"{name}_link"
        else:
            name = {"Amazon Web Services": "amazon", "Google API Services User Data Policy": "google_api_policy"}.get(text) or text.lower()
            slot = f"processor_{name}"
        return f'<a href="{href}" data-cta-id="{self.cta(slot)}">{text}</a>'

    def inline(self, text: str) -> str:
        text = re.sub(r"\butm_(?!\w)", "<code>utm_</code>", text)
        return re.sub(rf'<a href="([^"]*)">([^<]*)</a>|{re.escape(EMAIL)}', self.anchor, text)


def blocks(rendered: str) -> list:
    """The rendered <main> as (kind, content) pairs."""
    lines = [line.strip() for line in rendered.split("<main>", 1)[1].split("</main>", 1)[0].split("\n") if line.strip()]
    found, i = [], 0
    while i < len(lines):
        line = lines[i]
        one = re.fullmatch(r"<(h1|h2|h3|p)( id=\"[a-z-]+\")?>(.*)</\1>", line)
        if one:
            found.append((one.group(1), (one.group(2) or "", one.group(3))))
        elif line == "<ul>":
            items = []
            i += 1
            while lines[i] != "</ul>":
                items.append(re.fullmatch(r"<li>(.*)</li>", lines[i]).group(1))
                i += 1
            found.append(("ul", items))
        elif line == "<table>":
            head = re.findall(r"<th>(.*?)</th>", lines[i + 1])
            assert head and lines[i + 2] == "<tbody>", f"a table this script can't read: {lines[i + 1]}"
            rows = []
            i += 3
            while lines[i] != "</tbody>":
                cells = re.findall(r"<td>(.*?)</td>", lines[i])
                assert len(cells) == len(head) and "".join(f"<td>{c}</td>" for c in cells) == lines[i][4:-5], f"a row this script can't read: {lines[i]}"
                rows.append(cells)
                i += 1
            assert lines[i + 1] == "</table>"
            i += 1
            found.append(("table", (head, rows)))
        else:
            raise SystemExit(f"notice: a line this script can't read: {line}")
        i += 1
    return found


def body(kind: str, content, links: Links, pad: str) -> list:
    if kind in ("p", "h3"):
        attrs, text = content
        if kind == "p" and text.startswith("Site analytics, only if you allow it."):
            attrs = ' id="site-analytics"'
        return [f"{pad}<{kind}{attrs}>{links.inline(text)}</{kind}>"]
    if kind == "ul":
        return [f"{pad}<ul>"] + [f"{pad}  <li>{links.inline(item)}</li>" for item in content] + [f"{pad}</ul>"]
    head, rows = content
    out = [f"{pad}<table>", f"{pad}  <thead>", f"{pad}    <tr>"]
    out += [f'{pad}      <th scope="col">{name}</th>' for name in head]
    out += [f"{pad}    </tr>", f"{pad}  </thead>", f"{pad}  <tbody>"]
    for row in rows:
        out.append(f"{pad}    <tr>")
        for column, (name, cell) in enumerate(zip(head, row)):
            value = f'<span class="cell-label">{name}</span><span class="cell-value">{links.inline(cell)}</span>'
            out.append(f'{pad}      <th scope="row">{value}</th>' if column == 0 else f"{pad}      <td>{value}</td>")
        out.append(f"{pad}    </tr>")
    return out + [f"{pad}  </tbody>", f"{pad}</table>"]


def main_of(name: str, rendered: str, toc: str, ids: dict) -> str:
    page = name.removesuffix(".html")
    links = Links(page)
    found = blocks(rendered)
    assert found[0][0] == "h1", f"{name}: no heading"
    intro, sections = [], []
    for kind, content in found[1:]:
        if kind == "h2":
            sections.append((content, []))
        elif sections:
            sections[-1][1].append((kind, content))
        else:
            intro.append((kind, content))

    out = ['  <main id="content">', '    <div class="band calm"><div class="w">', f"    <h1>{found[0][1][1]}</h1>", "    </div></div>", '    <div class="paper"><div class="w">', '    <div class="intro"><div class="txt">']
    for kind, content in intro:
        out += body(kind, content, links, "    ")
    if toc:
        headings = [title for (_, title), _ in sections]
        entries = re.findall(r'<a href="#([a-z-]+)"[^>]*>([^<]*)</a>', toc)
        assert entries == [(PRIVACY_IDS.get(t), t) for t in headings], f"{name}: the table of contents and the headings differ: {headings}"
        out += ["", toc]
    out.append("    </div></div>")

    for number, ((attrs, title), content) in enumerate(sections):
        out.append("")
        if page == "privacy" and number > 0:
            ident = PRIVACY_IDS[title]
            out += [f'    <details class="fold row" id="{ident}" open>', f'      <summary data-cta-id="privacy-fold_{ident.replace("-", "_")}">{title}</summary>', '      <div class="fold-body txt">']
            for kind, block in content:
                out += body(kind, block, links, "        ")
            out += ["      </div>", "    </details>"]
            continue
        first = page == "privacy"
        attrs = attrs or ids.get(title, "")
        out.append(f'    <section class="row" id="{PRIVACY_IDS[title]}">' if first else '    <section class="row">')
        out += [f"{'      ' if first else '    '}<h2{attrs}>{title}</h2>", '    <div class="txt">']
        for kind, block in content:
            out += body(kind, block, links, "      " if first else "    ")
        out += ["    </div>", "    </section>"]
    return "\n".join(out + ["    </div></div>", "  </main>"])


def page_of(name: str, rendered: str, current: str) -> str:
    before, rest = current.split('  <main id="content">', 1)
    old, after = rest.split("  </main>", 1)
    toc = re.search(r' *<nav class="toc".*?</nav>', old, re.S)
    # A heading's anchor that other pages link to (dpa#sub-processors) is the site's own, so it is carried over.
    ids = {title: attrs for attrs, title in re.findall(r'<h2( id="[a-z-]+")>([^<]*)</h2>', old)}
    return before + main_of(name, rendered, toc.group(0) if toc else "", ids) + after


def render(voice_app: pathlib.Path, date: str, values: list, into: pathlib.Path) -> None:
    with tempfile.TemporaryDirectory() as scratch:
        copy = pathlib.Path(scratch) / "privacy"
        shutil.copytree(voice_app / "docs" / "privacy", copy)
        command = [sys.executable, "-I", str(copy / RENDERER / "render.py"), "--date", date]
        for value in values:
            command += ["--set", value]
        for extra in ([], ["--check"]):
            subprocess.run(command + extra, check=True)
        into.mkdir(parents=True, exist_ok=True)
        for name in PAGES:
            shutil.copyfile(copy / RENDERER / name, into / name)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--voice-app", type=pathlib.Path, help="a checkout of voice-app at origin/main")
    source.add_argument("--rendered", type=pathlib.Path, help="a folder with the three rendered files")
    parser.add_argument("--date", help="day of publication, YYYY-MM-DD (with --voice-app)")
    parser.add_argument("--set", action="append", default=[], metavar="KEY=true|false")
    parser.add_argument("--keep", type=pathlib.Path, help="keep the rendered files here (with --voice-app)")
    args = parser.parse_args()
    if args.voice_app and not args.date:
        parser.error("--voice-app needs --date")

    with tempfile.TemporaryDirectory() as scratch:
        folder = args.rendered
        if args.voice_app:
            folder = args.keep or pathlib.Path(scratch)
            render(args.voice_app, args.date, args.set, folder)
        pages = {name: page_of(name, (folder / name).read_text(encoding="utf-8"), (ROOT / name).read_text(encoding="utf-8")) for name in PAGES}
    for name, text in pages.items():
        (ROOT / name).write_text(text, encoding="utf-8")
        print(f"wrote {name}")


if __name__ == "__main__":
    main()
