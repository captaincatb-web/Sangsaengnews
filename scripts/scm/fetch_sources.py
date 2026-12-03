"""Download the cited public originals and record each retrieval outcome.

Run from any directory with a writable cache location, for example
python scripts/scm/fetch_sources.py --output /tmp/scm-sources

The checked-in CSVs contain reviewed values. Downloading sources never changes them.
"""
import argparse
import csv
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urldefrag
from urllib.request import Request, urlopen


SOURCE_INDEX = Path(__file__).resolve().parents[2] / "data" / "scm" / "sources.csv"


def load_sources(source_ids):
    with SOURCE_INDEX.open(encoding="utf-8-sig") as stream:
        sources = list(csv.DictReader(stream))
    unknown = set(source_ids) - {row["source_id"] for row in sources}
    if unknown:
        raise ValueError("Unknown source IDs: " + ", ".join(sorted(unknown)))
    return [row for row in sources if not source_ids or row["source_id"] in source_ids]


def retrieve(url, directory):
    name = hashlib.sha256(url.encode()).hexdigest()[:24] + ".html"
    destination = directory / name
    try:
        request = Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urlopen(request, timeout=25) as response:
            body = response.read()
            status = response.status
        if not body.strip():
            return {"status": status, "error": "Empty response"}
        destination.write_bytes(body)
        return {"status": status, "file": name, "sha256": hashlib.sha256(body).hexdigest()}
    except HTTPError as error:
        return {"status": error.code, "error": str(error)}
    except (OSError, ValueError) as error:
        return {"error": str(error)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--source-id", action="append", default=[])
    args = parser.parse_args()
    try:
        sources = load_sources(args.source_id)
    except ValueError as error:
        parser.error(str(error))

    args.output.mkdir(parents=True, exist_ok=True)
    retrievals = {}
    results = []
    for source in sources:
        url, _fragment = urldefrag(source["url"])
        if url not in retrievals:
            retrievals[url] = retrieve(url, args.output)
        results.append({"source_id": source["source_id"], "url": source["url"], **retrievals[url]})

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    manifest = args.output / f"retrieval-{stamp}.json"
    manifest.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(manifest)
    return int(any("error" in result for result in results))


if __name__ == "__main__":
    raise SystemExit(main())
