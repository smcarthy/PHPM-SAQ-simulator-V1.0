"""Offline checks for the PHPM briefing pipeline. No network or third-party packages."""
import unittest
from xml.sax.saxutils import escape

from scripts import refresh_news as news


NOW = "2026-12-12T15:00:00Z"
LATER = "2026-12-13T16:15:00Z"
PHAC = "https://www.canada.ca/en/public-health/news/"
HC = "https://www.canada.ca/en/health-canada/news/"
STATS = "https://www.statcan.gc.ca/daily-quotidien/"


def feed(*entries):
    return ('<feed xmlns="http://www.w3.org/2005/Atom">' + ''.join(entries) + '</feed>').encode()


def entry(title, link, updated="2026-12-10T23:30:00-05:00", extra=""):
    return f"""<entry><title>{escape(title)}</title>
        <link href="{escape(link)}"/><updated>{updated}</updated>{extra}</entry>"""


def fixture(url):
    if "publichealthagency" in url:
        return feed(entry("Example guidance", PHAC + "one"))
    if "departmentofhealth" in url:
        return feed(entry("Example policy", HC + "two"))
    if "statcan.gc.ca" in url:
        return feed(entry("Example survey", STATS + "three"))
    raise AssertionError("Unexpected source")


class BriefingTests(unittest.TestCase):
    def test_provenance_html_dates_and_exclusions(self):
        url = PHAC + "example.html?a=1&b=two"
        data = feed(
            entry("Outbreak update", url, extra="""
                <published>2026-11-10T10:00:00Z</published>
                <summary type="html">An &lt;b&gt;example&lt;/b&gt; &amp;amp; more.</summary>"""),
            entry("Wrong publisher", HC + "example"),
            entry("Missing link", ""),
            entry("Unsafe", "javascript:alert(1)"),
            entry("Event", PHAC + "event", extra='<category term="media advisories"/>'),
            entry("", PHAC + "missing-title"),
        )
        item, = news.parse_feed("phac", data, NOW)
        self.assertEqual(item["organization"], "Public Health Agency of Canada")
        self.assertEqual(item["jurisdiction"], "Canada")
        self.assertEqual(item["category"], "Emerging issues")
        self.assertEqual(item["url"], url)
        self.assertEqual(item["excerpt"], "An example & more.")
        self.assertEqual(item["published"], "2026-11-10")
        self.assertEqual(item["updated"], "2026-12-10")
        self.assertEqual(item["retrievedAt"], NOW)

    def test_statcan_mixed_xhtml_catalogue_and_unknown_dates(self):
        data = feed(f"""<entry><title type="xhtml">
            <div xmlns="http://www.w3.org/1999/xhtml">Survey, <span>2025 to 2026</span></div>
            </title><link href="{STATS}demo"/><updated>2026-02-29</updated></entry>""",
                    entry("Catalogue", "https://www.statcan.gc.ca/cgi-bin/IPS/display"))
        item, = news.parse_feed("statcan", data, NOW)
        self.assertEqual(item["title"], "Survey, 2025 to 2026")
        self.assertEqual(item["excerpt"], "")
        self.assertIsNone(item["published"])
        self.assertIsNone(item["updated"])

    def test_duplicate_title_url_or_persistent_id_keeps_latest(self):
        data = feed(
            entry("Older", HC + "x?a=1"),
            entry("New report", HC + "x?a=2", "2026-12-12"),
            entry("NEW report!", HC + "y"),
            entry("Old address", HC + "old", extra="<id>stable</id>"),
            entry("New address", HC + "new", "2026-12-11", "<id>stable</id>"),
        )
        items = news.deduplicate(news.parse_feed("hc", data, NOW))
        self.assertEqual([i["title"] for i in items], ["New report", "New address"])

    def test_isolated_source_failure_and_recovery(self):
        initial = news.refresh({}, NOW, fixture)
        self.assertEqual(len(initial["items"]), 3)
        self.assertEqual({i["category"] for i in initial["items"]},
                         {"Surveillance", "Guidance", "Policy & programs"})
        for broken in (b"<bad", b"<feed/>", b'<!DOCTYPE feed><feed/>'):
            partial = news.refresh(initial, LATER,
                                   lambda url: broken if "statcan" in url else fixture(url))
            self.assertEqual(partial["lastSuccessfulRefresh"], LATER)
            self.assertEqual(partial["sources"]["statcan"], {"lastSuccess": NOW, "available": False})
            self.assertEqual(len(partial["items"]), 3)
            for item in partial["items"]:
                self.assertEqual(item["retrievedAt"], NOW if item["source"] == "statcan" else LATER)
            self.assertTrue(news.refresh(partial, LATER, fixture)["sources"]["statcan"]["available"])

    def test_total_outage_keeps_last_success_and_original_retrieval(self):
        initial = news.refresh({}, NOW, fixture)

        def offline(url):
            raise TimeoutError()

        result = news.refresh(initial, LATER, offline)
        self.assertEqual(result["lastSuccessfulRefresh"], NOW)
        self.assertEqual(result["items"], initial["items"])
        self.assertFalse(any(s["available"] for s in result["sources"].values()))
        self.assertIsNone(news.refresh({}, NOW, offline)["lastSuccessfulRefresh"])


if __name__ == "__main__":
    unittest.main()
