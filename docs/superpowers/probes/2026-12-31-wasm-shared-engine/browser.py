#!/usr/bin/env python3
"""Optional automated run of compare.html against a loopback static server."""
import argparse
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "public, max-age=3600, immutable")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        if self.path.endswith(".wasm"):
            self.server.hits[self.path, int(code)] += 1


def compare(browser, url, rounds, layouts):
    page = browser.new_page()
    try:
        page.goto(url)
        report = page.locator("#report[data-status]")
        report.wait_for(timeout=rounds * 180_000)
        if report.get_attribute("data-status") != "passed":
            raise RuntimeError(report.inner_text()[-1000:])
        rows = json.loads(report.inner_text())
        if len(rows) != rounds * layouts:
            raise RuntimeError("Incomplete run")
        return rows
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--chromium", help="optional local Chromium executable")
    parser.add_argument("--rounds", type=int, default=10)
    parser.add_argument("--equal", action="store_true")
    parser.add_argument("--trim", action="store_true")
    parser.add_argument("--count", action="store_true")
    parser.add_argument("--placement", action="store_true", help="compare only the two static layouts")
    args = parser.parse_args()
    if not (args.site / "compare.html").is_file() or not 1 <= args.rounds <= 100:
        parser.error("expected a built site and 1 to 100 rounds")
    flags = "".join("&" + k for k in ("equal", "trim", "count", "placement") if getattr(args, k))
    handler = partial(Handler, directory=str(args.site.resolve()))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http, sync_playwright() as pw:
        http.hits = Counter()
        threading.Thread(target=http.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=args.chromium)
        try:
            print("Chromium", browser.version, flush=True)
            url = f"http://127.0.0.1:{http.server_port}/compare.html?rounds={args.rounds}{flags}"
            rows = compare(browser, url, args.rounds, 2 if args.placement else 4)
            args.output.write_text(json.dumps(rows, indent=2) + "\n")
            print("Wasm HTTP requests", dict(http.hits))
        finally:
            browser.close()
            http.shutdown()


if __name__ == "__main__":
    main()
