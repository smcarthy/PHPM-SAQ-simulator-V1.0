"""Build a reviewable PHPM news snapshot from the three institutional Atom feeds."""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "content/news.json"
LIMIT = 12  # Per source, so a high-volume publisher cannot displace the others.
ATOM = "{http://www.w3.org/2005/Atom}"
GC = ("https://api.io.canada.ca/io-server/gc/news/en/v2?dept={}"
      "&sort=publishedDate&orderBy=desc&publishedDate%3E=2021-07-23"
      "&pick=50&format=atom&atomtitle={}")
SOURCES = {
    "phac": ("Public Health Agency of Canada",
             GC.format("publichealthagencyofcanada", "Public%20Health%20Agency%20of%20Canada"),
             r"https://www\.canada\.ca/en/public-health/news/"),
    "hc": ("Health Canada", GC.format("departmentofhealth", "Health%20Canada"),
           r"https://www\.canada\.ca/en/health-canada/news/"),
    "statcan": ("Statistics Canada", "https://www150.statcan.gc.ca/n1/en/rss/dai-quo/13-eng.atom",
                r"https://www(?:150)?\.statcan\.gc\.ca/(?:n1/)?daily-quotidien/"),
}


def fetch(url):
    request = Request(url, headers={
        "User-Agent": "PHPM-Exam-Hub/1.0 (+https://github.com/smcarthy/PHPM-SAQ-simulator-V1.0)"
    })
    with urlopen(request, timeout=20) as response:
        data = response.read(2_000_001)
        if len(data) > 2_000_000:
            raise ValueError("Oversized feed")
        return data


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def field(entry, tag):
    node = entry.find(ATOM + tag)
    if node is None:
        return ""
    value = "".join(node.itertext())
    if node.get("type") == "html":
        parser = PlainText()
        parser.feed(value)
        parser.close()
        value = " ".join(parser.parts)
    return " ".join(value.split())


def source_date(value):
    # Preserve the publisher's calendar day, including at UTC day boundaries.
    try:
        return datetime.fromisoformat(value).date().isoformat()
    except ValueError:
        return None


def category(source, title, kind):
    if source == "statcan" or re.search(r"\b(surveillance|survey|statistics)\b", title, re.I):
        return "Surveillance"
    if re.search(r"\b(outbreaks?|alert|emergency|threat|recall)\b", title, re.I):
        return "Emerging issues"
    if re.search(r"\b(guidance|guidelines?|recommendations?|advice)\b", title, re.I):
        return "Guidance"
    if kind == "backgrounders" or re.search(r"\b(reports?|review|study)\b", title, re.I):
        return "Reports"
    if re.search(r"\b(regulations?|policy|act|programs?|funding|investments?|access|measures|initiatives?)\b",
                 title, re.I):
        return "Policy & programs"
    return "Announcements"


def parse_feed(source, data, now):
    name, _, allowed = SOURCES[source]
    if b"<!DOCTYPE" in data.upper():
        raise ValueError("Unexpected document type")
    feed = ET.fromstring(data)
    items = []
    for entry in feed.findall(ATOM + "entry"):
        link = next((el.get("href", "") for el in entry.findall(ATOM + "link")
                     if el.get("rel", "alternate") == "alternate"), "")
        title = field(entry, "title")
        kind = entry.find(ATOM + "category")
        kind = kind.get("term", "") if kind is not None else ""
        if (not re.match(allowed, link) or not title or len(title) > 500
                or kind in ("media advisories", "speeches")):
            continue
        excerpt = field(entry, "summary")
        if len(excerpt) > 185:
            # Prefer a complete sentence when the feed supplies a long description.
            end = excerpt.rfind(". ", 60, 185)
            excerpt = (excerpt[:end + 1] if end >= 0 else
                       excerpt[:185].rsplit(" ", 1)[0].rstrip(",.;:") + "…")
        identity = field(entry, "id") or link
        items.append({
            "id": hashlib.sha256(identity.encode()).hexdigest()[:20],
            "source": source, "organization": name, "jurisdiction": "Canada",
            "title": title, "url": link, "category": category(source, title, kind),
            "published": source_date(field(entry, "published")),
            "updated": source_date(field(entry, "updated")),
            "retrievedAt": now, "excerpt": excerpt if excerpt != title else "",
        })
    if not items:
        raise ValueError("No usable entries")
    return items


def deduplicate(items):
    seen = set()
    unique = []
    for item in sorted(items, key=lambda i: i["updated"] or i["published"] or "", reverse=True):
        url = urlsplit(item["url"])
        title = re.sub(r"^backgrounder:\s*", "", item["title"].casefold())
        keys = {item["id"], url.netloc + url.path.rstrip("/"), re.sub(r"\W+", "", title)}
        if keys.isdisjoint(seen):
            unique.append(item)
        seen.update(keys)
    return unique


def refresh(previous, now, download=fetch):
    records = []
    states = {}
    last_success = previous.get("lastSuccessfulRefresh")
    for source, (_, url, _) in SOURCES.items():
        try:
            items = parse_feed(source, download(url), now)
        except (OSError, HTTPException, ValueError, LookupError, ET.ParseError) as error:
            print(f"{source} unavailable ({type(error).__name__}), keeping saved records", file=sys.stderr)
            items = [i for i in previous.get("items", []) if i["source"] == source]
            last = previous.get("sources", {}).get(source, {}).get("lastSuccess")
            states[source] = {"available": False, "lastSuccess": last}
        else:
            last_success = now
            states[source] = {"available": True, "lastSuccess": now}
        records.extend(deduplicate(items)[:LIMIT])
    return {"lastSuccessfulRefresh": last_success, "sources": states, "items": deduplicate(records)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="Candidate JSON path")
    args = parser.parse_args()
    previous = json.loads(SNAPSHOT.read_text(encoding="utf-8")) if SNAPSHOT.exists() else {}
    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    result = refresh(previous, now)
    if not result["items"]:
        sys.exit("No saved or fresh records. No file written.")
    temp = args.output.with_suffix(".tmp")
    temp.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temp.replace(args.output)
    print(f"Prepared {len(result['items'])} updates for review.")
    if not any(s["available"] for s in result["sources"].values()):
        sys.exit("All sources unavailable. Saved data retained.")


if __name__ == "__main__":
    main()
