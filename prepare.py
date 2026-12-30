#!/usr/bin/env python3
"""Prepare PHerc. Paris. 4 benchmark inputs. Run from the package root.

    python -m pip install Pillow==12.3.0
    python prepare.py
    python prepare.py --offline
    python prepare.py --offline --cache /path/to/previous/data

The data directory is its own cache. A second, read-only cache can supply
missing originals using the same relative paths as sources.json. Allow
1.2 GB for the 16 source files and six decoded grayscale arrays.
"""

import argparse
import hashlib
import json
from pathlib import Path
import tempfile
from urllib.request import Request, urlopen

from PIL import Image


MANIFEST = Path(__file__).with_name("sources.json")
CHUNK = 1024 * 1024


def blocks(stream):
    return iter(lambda: stream.read(CHUNK), b"")


def verify(chunks, size, expected, label, output=None):
    digest = hashlib.sha256()
    count = 0
    for block in chunks:
        count += len(block)
        if count > size:
            raise ValueError(f"{label} exceeds the expected {size} bytes")
        digest.update(block)
        if output is not None:
            output.write(block)
    if count != size or digest.hexdigest() != expected:
        raise ValueError(f"{label} failed verification ({count} bytes, "
                         f"SHA-256 {digest.hexdigest()}). Expected {size} bytes, {expected}.")


def install(path, chunks, size, expected):
    """Replace a local file only after checking its entire contents."""
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        tmp = Path(folder) / path.name
        with tmp.open("wb") as out:
            verify(chunks, size, expected, path, out)
        tmp.replace(path)


def obtain(record, args):
    path = args.data / record["path"]
    size, digest = record["bytes"], record["sha256"]
    if path.exists():
        with path.open("rb") as src:
            verify(blocks(src), size, digest, path)
        return path

    path.parent.mkdir(parents=True, exist_ok=True)
    cache = args.cache / record["path"] if args.cache else None
    if cache and cache.is_file():
        with cache.open("rb") as src:
            install(path, blocks(src), size, digest)
    elif args.offline:
        raise FileNotFoundError(f"Missing {path} offline. Source: {record['url']}")
    else:
        request = Request(record["url"], headers={"User-Agent": "PHercParis4-benchmark/1"})
        with urlopen(request, timeout=120) as src:
            install(path, blocks(src), size, digest)
    return path


def decode(path, record):
    width, height = record["width"], record["height"]
    dest = path.with_suffix(".lum")
    # The two large grayscale images exceed Pillow's normal pixel limit.
    # Only decode the exact JPEGs after checking their SHA-256 digests.
    Image.MAX_IMAGE_PIXELS = 19360 * 11760
    with Image.open(path, formats=["JPEG"]) as image:
        if image.mode != "L" or image.size != (width, height):
            raise ValueError(f"Unexpected image format or dimensions for {path}")
        # A few rows at a time avoids a second full-size copy in memory.
        rows = (image.crop((0, y, width, min(y + 256, height))).tobytes()
                for y in range(0, height, 256))
        install(dest, rows, width * height, record["lum_sha256"])


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, default=Path("data"), help="output directory")
    parser.add_argument("--cache", type=Path, help="read missing originals from this directory first")
    parser.add_argument("--offline", action="store_true", help="never access the network")
    args = parser.parse_args()
    records = json.loads(MANIFEST.read_text(encoding="utf-8"))["files"]
    for record in records:
        print(record["path"], flush=True)
        path = obtain(record, args)
        if "lum_sha256" in record:
            decode(path, record)
    print(f"Verified {len(records)} sources and prepared all inputs in {args.data}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
