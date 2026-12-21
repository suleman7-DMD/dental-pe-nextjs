"""Pack Census 2025 TIGER/Line address ranges, without private addresses.
The client loads just one of 32 partitions after a complete address + ZIP.
Use the same pyshp and shapely environment as build-market-context.py.
"""
import argparse
import gzip
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

import shapefile
from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://www2.census.gov/geo/tiger/TIGER2025/ADDRFEAT/"
CHECKS = {
    "17031": "5ffc3e97861469ead03c42c2b41441ac1b1b2e4eef7119d536edbe06f5964ae5",
    "17037": "fc41ab317204aac04f9108011242b673ca41adaf224173d169333c2c01ccee76",
    "17043": "568c12c037e36502a9d6ed84619c8e58e9d55bec56775e108ff772fdc2964052",
    "17063": "56d9359a7a3d9309dbedd3a8b718a902542af39c9f10414ea551573f01105ecd",
    "17089": "c330dac9c03cf297c6966219abcb5239e965f139c7985b8340710cde00b2f762",
    "17091": "81b8a069f9392de8d6496aedc874a246e4410115a44da643c44f19bbcf425539",
    "17093": "e587888f0c3cb6d05cb271360e92c2d2a7205237f1a92ded914b924560e04a48",
    "17097": "b4d5c4990f0fec24ed2a2366b492739f2d0af8a84a55e30b80fc1f478a4a19a3",
    "17111": "d1ba1b09dd6d742e3dca3991aab0f1b25995ccf5f3f51c14ad5c1e44c0042f5a",
    "17197": "8ffe72b6b0c9bb5ced1799fed7e38509ad7b2a12939924801cc249edab5c3579",
}


def trace(points):
    # About one meter resolution. Retain bends over ~3 m, encode each vertex
    # relative to its predecessor. The first origin is Chicago's vicinity.
    if len(points) > 2:
        points = LineString(points).simplify(.000025, preserve_topology=False).coords
    x, y = -8800000, 4200000
    line = []
    for lon, lat in points:
        a, b = round(lon*100000), round(lat*100000)
        if not line or x != a or y != b:
            line.extend((a-x, b-y))
        x, y = a, b
    return line


def address(record, side):
    z = record["ZIP" + side]
    a, b = (record[side + k + "HN"].strip().upper() for k in ["FROM", "TO"])
    parity = {"O": 1, "E": 2, "B": 0}.get(record["PARITY" + side])
    if parity is None or not re.fullmatch("6[01][0-9]{3}", z) or record["OFFSET" + side] != "N":
        return
    # Support regular house numbers and the suburban grid (e.g. 27W698).
    pattern = r"([0-9]{1,3}[NSEW])?([0-9]{1,6})"
    left, right = re.fullmatch(pattern, a), re.fullmatch(pattern, b)
    if not left or not right or left[1] != right[1]:
        return
    lo, hi = int(left[2]), int(right[2])
    if parity and (lo % 2 != parity % 2 or hi % 2 != parity % 2):
        return
    return z, [a if left[1] else lo, b if left[1] else hi, parity]


def build(cache):
    cache.mkdir(exist_ok=True, parents=True)
    streets = defaultdict(lambda: defaultdict(list))
    count = 0
    for county, check in CHECKS.items():
        path = cache / f"tl_2025_{county}_addrfeat.zip"
        if not path.exists():
            with urlopen(BASE + path.name, timeout=90) as response:
                path.write_bytes(response.read())
        if hashlib.sha256(path.read_bytes()).hexdigest() != check:
            raise ValueError(f"Review changes to {path.name}")
        with shapefile.Reader(str(path)) as stream:
            for entry in stream.iterShapeRecords():
                name = entry.record.FULLNAME.strip()
                if not name or len(entry.shape.parts) != 1 or len(entry.shape.points) < 2:
                    continue
                edges = [v for v in (address(entry.record, s) for s in "LR") if v]
                if not edges:
                    continue
                line = trace(entry.shape.points)
                if len(line) < 4:
                    continue
                for zipcode, span in edges:
                    streets[zipcode][name].append(span + line)
                    count += 1
        print(count, "ranges through", county, flush=True)

    target = ROOT / "public/data/streets-2025"
    target.mkdir(exist_ok=True)
    partitions = 32
    sizes, versions = [], []
    for i in range(partitions):
        shard = {z: item for z, item in streets.items() if int(z) % partitions == i}
        raw = json.dumps(shard, sort_keys=True, separators=(",", ":")).encode()
        sizes.append((len(shard), len(raw)))
        versions.append(hashlib.sha256(raw).hexdigest())
        (target / f"{i}.gz").write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    manifest = {"ranges": count, "zips": len(streets), "versions": versions}
    (ROOT / "src/lib/explore/streets-version.json").write_text(json.dumps(manifest, indent=2)+"\n")
    print("ZIPs", len(streets), "largest shard raw", max(s[1] for s in sizes))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, required=True)
    build(parser.parse_args().cache)
