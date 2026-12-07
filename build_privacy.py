"""Copy GodaamPe's privacy policy from the app into the website's Privacy Policy page.

The app shows the policy in full before anyone registers, and the services record which version each account
accepted, so the website must show the same text, word for word. This script reads it from the app's source:

    src/App/Helpers/PrivacyPolicy.cs   the policy (PrivacyPolicy.Blocks) and its version
    src/App/Helpers/LegalNotices.cs    On This PC (LegalNotices.OnThisPc)

and rewrites the parts of website/privacy/index.html between its "generated:" markers. Nothing else on the page
changes.

    python website/build_privacy.py            update the page
    python website/build_privacy.py --check    only compare: exit code 1 if the page is out of date

Standard library only; Python 3.9 or later.
"""

from __future__ import annotations

import argparse
import html
import re
import sys
from dataclasses import dataclass
from datetime import date
from pathlib import Path

WEBSITE = Path(__file__).resolve().parent
REPO = WEBSITE.parent
POLICY_CS = REPO / "src" / "App" / "Helpers" / "PrivacyPolicy.cs"
NOTICES_CS = REPO / "src" / "App" / "Helpers" / "LegalNotices.cs"
PAGE = WEBSITE / "privacy" / "index.html"

# A C# regular string literal, quotes included.
STRING = r'"(?:[^"\\]|\\.)*"'

MONTHS = ("January", "February", "March", "April", "May", "June",
          "July", "August", "September", "October", "November", "December")

# Web addresses (without a full stop or comma that ends the sentence), email addresses, and "Section 6" references.
LINK = re.compile(
    r"(?P<url>https?://[^\s\"<>]+?)(?=[.,;:)]*(?:\s|$))"
    r"|(?P<email>[\w.+-]+@[\w-]+(?:\.[\w-]+)+)"
    r"|(?P<section>\bSection (?P<number>\d+)\b)"
)

MARKER = re.compile(
    r"(?P<indent>[ \t]*)<!-- generated:(?P<name>[\w-]+) -->(?P<body>.*?)<!-- /generated:(?P=name) -->",
    re.S,
)


@dataclass(frozen=True)
class Block:
    kind: str  # Section, Subsection, Paragraph, Bullet or Step, as in PolicyBlockKind
    text: str
    number: int = 0  # a step's number in its list


def fail(message: str) -> None:
    sys.exit(f"build_privacy: {message}")


def unescape(literal: str) -> str:
    """The value of a C# string literal."""
    escapes = {"n": "\n", "t": "\t", "r": "\r", "0": "\0"}
    return re.sub(r"\\(.)", lambda m: escapes.get(m.group(1), m.group(1)), literal[1:-1])


def list_body(source: str, member: str) -> str:
    """What is between "<member> { get; } = [" and its closing "];"."""
    match = re.search(re.escape(member) + r"\s*\{\s*get;\s*\}\s*=\s*\[(.*?)^\s*\];", source, re.S | re.M)
    if not match:
        fail(f"can't find {member} in the app's source")
    body = match.group(1)
    if '$"' in body or '@"' in body:
        fail(f"{member} uses an interpolated or verbatim string, which this script can't read")
    return body


def read_policy() -> tuple[str, list[Block]]:
    source = POLICY_CS.read_text(encoding="utf-8")
    version = re.search(r"const string Version\s*=\s*(" + STRING + r")\s*;", source)
    if not version:
        fail(f"can't find PrivacyPolicy.Version in {POLICY_CS}")

    body = list_body(source, "Blocks")
    call = re.compile(
        r"\b(?P<kind>Section|Subsection|Paragraph|Bullet)\(\s*(?P<text>" + STRING + r")\s*\)"
        r"|\bSteps\((?P<steps>(?:\s*" + STRING + r"\s*,?)+)\)"
    )
    blocks: list[Block] = []
    position = 0
    for match in call.finditer(body):
        between = body[position:match.start()]
        if not re.fullmatch(r"[\s,.]*", between):
            fail(f"PrivacyPolicy.Blocks has something this script doesn't know: {between.strip()[:80]!r}")
        position = match.end()
        if match.group("kind"):
            blocks.append(Block(match.group("kind"), unescape(match.group("text"))))
        else:
            steps = re.findall(STRING, match.group("steps"))
            blocks.extend(Block("Step", unescape(step), number) for number, step in enumerate(steps, 1))
    if not re.fullmatch(r"[\s,.]*", body[position:]):
        fail(f"PrivacyPolicy.Blocks ends with something this script doesn't know: {body[position:].strip()[:80]!r}")
    if not blocks:
        fail("PrivacyPolicy.Blocks is empty")
    return unescape(version.group(1)), blocks


def read_on_this_pc() -> list[str]:
    """LegalNotices.OnThisPc: one string per line, some made of literals joined with +."""
    body = list_body(NOTICES_CS.read_text(encoding="utf-8"), "OnThisPc")
    items: list[str] = []
    parts: list[str] = []
    for token in re.finditer(STRING + r"|\S", body):
        value = token.group(0)
        if value.startswith('"'):
            parts.append(unescape(value))
        elif value == ",":
            items.append("".join(parts))
            parts = []
        elif value != "+":
            fail(f"LegalNotices.OnThisPc has something this script doesn't know: {value!r}")
    if parts:
        items.append("".join(parts))
    return items


def anchor(heading: str) -> str:
    """ "6. Your Control…" gives section-6, "6.1 Export your data" section-6-1; any other heading its words."""
    numbered = re.match(r"(\d+)(?:\.(\d+))?\.?\s", heading)
    if numbered:
        return "section-" + "-".join(group for group in numbered.groups() if group)
    return re.sub(r"[^a-z0-9]+", "-", heading.lower()).strip("-")


def text(value: str) -> str:
    return html.escape(value, quote=False)


def linked(value: str) -> str:
    """The text as HTML, with its web addresses, email addresses and section references as links."""
    out: list[str] = []
    position = 0
    for match in LINK.finditer(value):
        out.append(text(value[position:match.start()]))
        if match.group("url"):
            href = match.group("url")
        elif match.group("email"):
            href = "mailto:" + match.group("email")
        else:
            href = "#section-" + match.group("number")
        out.append(f'<a href="{html.escape(href)}">{text(match.group(0))}</a>')
        position = match.end()
    out.append(text(value[position:]))
    return "".join(out)


def policy_html(blocks: list[Block]) -> list[str]:
    lines: list[str] = []
    open_list = ""
    anchors: set[str] = set()
    for block in blocks:
        tag = {"Bullet": "ul", "Step": "ol"}.get(block.kind, "")
        if open_list and (tag != open_list or (block.kind == "Step" and block.number == 1)):
            lines.append(f"</{open_list}>")
            open_list = ""
        if tag and not open_list:
            lines.append(f"<{tag}>")
            open_list = tag

        if block.kind in ("Section", "Subsection"):
            name = anchor(block.text)
            if name in anchors:
                fail(f"two headings would share the anchor #{name}")
            anchors.add(name)
            level = "h2" if block.kind == "Section" else "h3"
            lines.append(f'<{level} id="{name}">{text(block.text)}</{level}>')
        elif block.kind == "Paragraph":
            lines.append(f"<p>{linked(block.text)}</p>")
        else:
            lines.append(f"  <li>{linked(block.text)}</li>")
    if open_list:
        lines.append(f"</{open_list}>")
    return lines


def toc_html(blocks: list[Block]) -> list[str]:
    lines = []
    for block in blocks:
        if block.kind == "Section":
            number, _, title = block.text.partition(" ")
            lines.append(
                f'<li><a href="#{anchor(block.text)}"><span class="toc-number">{text(number)}</span>'
                f"<span>{text(title)}</span></a></li>"
            )
    return lines


def updated_html(version: str) -> str:
    try:
        day = date.fromisoformat(version)
    except ValueError:
        fail(f"PrivacyPolicy.Version should be the date the text was adopted (yyyy-mm-dd), not {version!r}")
    return f'<time datetime="{day.isoformat()}">{day.day} {MONTHS[day.month - 1]} {day.year}</time>'


def fill(page: str, regions: dict[str, list[str]]) -> str:
    """The page with each marked region's content replaced; a region marked on one line stays on one line."""
    newline = "\r\n" if "\r\n" in page else "\n"
    found: set[str] = set()

    def replace(match: re.Match[str]) -> str:
        name = match.group("name")
        if name not in regions:
            fail(f"the page has a generated:{name} region this script doesn't fill")
        found.add(name)
        indent, start, end = match.group("indent"), f"<!-- generated:{name} -->", f"<!-- /generated:{name} -->"
        lines = regions[name]
        if "\n" not in match.group("body"):
            return indent + start + "".join(lines) + end
        return newline.join([indent + start, *(indent + line for line in lines), indent + end])

    filled = MARKER.sub(replace, page)
    missing = sorted(set(regions) - found)
    if missing:
        fail(f"the page has no generated: region for {', '.join(missing)}")
    return filled


def main() -> int:
    parser = argparse.ArgumentParser(description="Copy the app's privacy policy into website/privacy/index.html.")
    parser.add_argument("--check", action="store_true", help="only check the page; exit code 1 if it is out of date")
    args = parser.parse_args()

    version, blocks = read_policy()
    regions = {
        "updated": [updated_html(version)],
        "version": [text(version)],
        "toc": toc_html(blocks),
        "policy": policy_html(blocks),
        "on-this-pc": [f"<li>{linked(item)}</li>" for item in read_on_this_pc()],
    }

    with open(PAGE, encoding="utf-8", newline="") as file:
        page = file.read()
    filled = fill(page, regions)

    if args.check:
        if filled != page:
            print(f"{PAGE.relative_to(REPO)} is out of date with the app's privacy policy: "
                  "run python website/build_privacy.py")
            return 1
        print(f"{PAGE.relative_to(REPO)} matches the app's privacy policy (version {version}).")
        return 0

    if filled == page:
        print(f"{PAGE.relative_to(REPO)} already matches the app's privacy policy (version {version}).")
        return 0
    with open(PAGE, "w", encoding="utf-8", newline="") as file:
        file.write(filled)
    print(f"Updated {PAGE.relative_to(REPO)} to the app's privacy policy (version {version}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
