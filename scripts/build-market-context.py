"""Geographic crosswalk, public municipal time series and three-mile map samples.
Uses the exact Census block order in demand.json. No office or personal data.
Python 3.13 with numpy, shapely and pyshp. See docs/market-atlas.md.
"""
import argparse
import csv
import hashlib
import gzip
import json
import math
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import shapefile
import shapely
from shapely.geometry import shape, mapping

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public/data"
X, Y, RADIUS = 51.47, 69.05, 3
CENSUS = "https://www2.census.gov/"
LODES = "https://lehd.ces.census.gov/data/lodes/LODES8/il/"
FILES = {
    "il_xwalk.csv.gz": (LODES, "fcd79befc830164f8fadbee6a9a6dadaca1e93f22af4938cb65cc04c65b67580"),
    "il_wac_S000_JT01_2024.csv.gz": (LODES + "wac/", "fe4a00826a3181e8b202ed36591332ae8869288d4adb40c39140a3e217e66e78"),
    "il_rac_S000_JT01_2024.csv.gz": (LODES + "rac/", "3739e7823bc2d0ce9a9e1131847814dee69c9ff173669525414d126ffc79f2f8"),
    "sub-est2025_17.csv": ("programs-surveys/popest/datasets/2020-2025/cities/totals/",
                           "90ca4d83e83190f1d0d2de252722ae2954bec9ad9d1b166d53bf001c4753fbce"),
    "tl_2025_us_county.zip": ("geo/tiger/TIGER2025/COUNTY/",
                              "9c6e9d9076abce2670d1de255de3710c35ecca00a7005d88e012dec52d95f763"),
    "tl_2025_17_place.zip": ("geo/tiger/TIGER2025/PLACE/",
                             "5c2ce6d7ca6a5045ea46563898c168a6e6b259d7ad116c6f27148ce3a40822b3"),
    "mw2025a.txt": ("econ/bps/Place/Midwest%20Region/",
                    "e4d21352c78155af560517e0d7e0c92687cc5f8a5c92cb845af97e042df48681"),
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def acquire(cache):
    cache.mkdir(exist_ok=True, parents=True)
    for filename, (base, expected) in FILES.items():
        path = cache / filename
        if not path.is_file():
            with urlopen((base if base.startswith("https://") else CENSUS + base) + filename, timeout=90) as response:
                path.write_bytes(response.read())
        # LODES publishes SHA-256 for the uncompressed CSV.
        actual = hashlib.sha256(gzip.open(path).read()).hexdigest() if filename.endswith(".gz") else digest(path)
        if actual != expected:
            raise ValueError(f"{filename} changed. Review vintage and schema before updating.")


def municipal_data(cache):
    # Census places cross county lines. Sum neither county parts nor township totals.
    with (cache / "sub-est2025_17.csv").open(encoding="latin1") as f:
        pops = {r["PLACE"]: [int(r[f"POPESTIMATE{year}"]) for year in range(2020, 2026)]
                for r in csv.DictReader(f) if r["STATE"] == "17" and r["SUMLEV"] == "162"}
    with (cache / "mw2025a.txt").open(encoding="latin1") as f:
        reader = csv.reader(f)
        first, second = next(reader), next(reader)
        units = [18, 21, 24, 27]
        assert first[5] == "FIPS Place" and second[15] == "Months Rep"
        assert all(second[i] == "Units" for i in units)
        records = defaultdict(list)
        for r in reader:
            if len(r) < 2 or r[1] != "17":
                continue
            assert r[0] == "2025"
            records[r[5].strip()].append(r)
    offices = {}
    # Retain only a unique permit jurisdiction with full-year reporting and
    # agreement between published and reported unit counts. No imputed zeros.
    for code, rows in records.items():
        if code not in pops or len(rows) != 1:
            continue
        r = rows[0]
        if r[15].strip() == "12" and all(r[i] == r[i+12] and r[i].isdigit() for i in units):
            offices[code] = sum(int(r[i]) for i in units)
    geoms, places = [], []
    with shapefile.Reader(str(cache / "tl_2025_17_place.zip")) as sf:
        for row in sorted(sf.iterShapeRecords(), key=lambda r: r.record.PLACEFP):
            place = row.record.PLACEFP
            if place not in pops or not shapely.box(-89.75, 40.75, -87.43, 42.53).intersects(shapely.box(*row.shape.bbox)):
                continue
            geoms.append(shapely.make_valid(shape(row.shape.__geo_interface__)))
            places.append({"code": place, "name": row.record.NAME, "population": pops[place],
                           "units": offices.get(place)})
    return places, geoms


def locate(geometries, points):
    # Index zero is deliberately unknown, including unincorporated land.
    selected = np.zeros(len(points), dtype=int)
    i, j = shapely.STRtree(geometries).query(points, predicate="intersects")
    np.maximum.at(selected, i, j + 1)
    return selected


def read(name):
    return json.loads((DATA / name).read_bytes())


def workplaces(cache, data, counties):
    # Only use the official LODES xwalk to locate the employment blocks.
    # Reuse coordinate storage with demand.json when the microdegrees match.
    # Commercial blocks absent from the residential file need their own points.
    positions = {(x, y, data["tracts"][t]["id"]): i for i, (x, y, t, *_) in enumerate(data["anchors"])}
    assert len(positions) == len(data["anchors"])
    keys, extra = {}, []
    with gzip.open(cache / "il_xwalk.csv.gz", "rt") as stream:
        for r in csv.DictReader(stream):
            if r["cty"] not in counties:
                continue
            block = r["tabblk2020"]
            point = round(float(r["blklondd"]), 6), round(float(r["blklatdd"]), 6)
            i = positions.get((*point, block[:11]))
            if i is None:
                i = len(positions) + len(extra)
                extra.append(point)
            keys[block] = i
    counts = np.zeros((len(positions) + len(extra), 5), dtype=np.int64)
    for kind, code, cols in [("wac", "w_geocode", {0:"C000", 2:"CNS07", 3:"CNS15", 4:"CNS16"}),
                             ("rac", "h_geocode", {1:"C000"})]:
        seen = set()
        with gzip.open(cache / f"il_{kind}_S000_JT01_2024.csv.gz", "rt") as stream:
            for r in csv.DictReader(stream):
                block = r[code]
                if block[:5] not in counties:
                    continue
                assert block not in seen and block in keys
                seen.add(block)
                for j, col in cols.items():
                    counts[keys[block], j] += int(r[col])
    assert len(keys) == 153850 and tuple(counts.sum(axis=0)[:2]) == (4055538, 3899423)
    assert (counts >= 0).all() and (counts[:, 2:].sum(axis=1) <= counts[:, 0]).all()
    return extra, counts


def market_grid(data, anchors, codes, places, zones, covered, extra, jobs):
    # Same half-mile lattice as the regional four-mile competition surface.
    # Demographic samples stand on their own, even when office coverage changes.
    grid = read("explore-grid-v1.json")
    w, h = grid["width"], grid["height"]
    k = np.arange(w * h)
    lon = (grid["left"][0] + (k % w + .5) * grid["step"]) * 360 - 180
    lat = np.degrees(np.arctan(np.sinh((1 - 2 * (grid["left"][1] + (k // w + .5) * grid["step"])) * math.pi)))
    points = shapely.points(lon, lat)
    sampled = locate(zones, points)
    towns = locate(places, points)
    valid = shapely.contains(covered, points) & (sampled > 0)
    # Exact boundary distance in local miles. This also rejects small holes.
    from shapely.affinity import scale
    edge = scale(covered, X, Y, origin=(0, 0)).boundary
    valid &= shapely.distance(edge, shapely.points(lon * X, lat * Y)) >= RADIUS
    tree = shapely.STRtree(shapely.points(anchors[:, 0] * X, anchors[:, 1] * Y))
    other = np.asarray(extra) * [X, Y]
    job_tree = shapely.STRtree(shapely.points(other))
    tracts = data["tracts"]
    def column(key):
        return np.array([t[key] for t in tracts], dtype=float)
    pop, moe, kids, stock, built = map(column, ["population", "populationMoe", "under18", "housingUnits", "built2020"])
    base = np.maximum(1, column("blockPopulation"))
    homes = np.maximum(1, column("blockHousing"))
    bins = np.array([t["incomeBins"] for t in tracts], dtype=float)
    assert all(np.isfinite(v).all() for v in [pop, moe, kids, stock, built, bins])
    edges = np.array([0, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 100, 125, 150, 200, 200]) * 1000
    samples = []
    for n in np.where(valid)[0]:
        center = shapely.Point(lon[n]*X, lat[n]*Y)
        ids = tree.query(center, predicate="dwithin", distance=RADIUS)
        if not len(ids):
            continue
        t, inv = np.unique(anchors[ids, 2].astype(int), return_inverse=True)
        pw = np.bincount(inv, weights=anchors[ids, 3]) / base[t]
        hw = np.bincount(inv, weights=anchors[ids, 4]) / homes[t]
        residents = float(pop[t] @ pw)
        spread = float(np.linalg.norm(moe[t] * pw))
        if residents < 5000 or spread > .2 * residents:
            continue
        blocks = anchors[ids, 2].astype(int)
        weight = anchors[ids, 3] * pop[blocks] / base[blocks]
        if weight[codes[ids, 0] > 0].sum() < residents * .95:
            continue
        pooled = hw @ bins[t]
        if pooled.sum() <= 0 or stock[t] @ hw <= 0:
            continue
        prefix = np.cumsum(pooled)
        midpoint = prefix[-1] / 2
        b = int(np.searchsorted(prefix, midpoint))
        median = edges[b] + (edges[b+1]-edges[b]) * (1 - (prefix[b]-midpoint) / pooled[b])
        # Do not present an airport, lake or undeveloped field as a residential hub.
        local = weight[((anchors[ids, 0]-lon[n])*X)**2 + ((anchors[ids, 1]-lat[n])*Y)**2 <= .75**2].sum()
        more = len(anchors) + job_tree.query(center, predicate="dwithin", distance=RADIUS)
        work, resident = jobs[np.concatenate((ids, more)), :2].sum(axis=0)
        samples.append([int(n), int(sampled[n]), int(towns[n]), round(residents), round(spread),
                        round(median), round(1000 * (kids[t] @ pw) / residents),
                        round(1000 * (built[t] @ hw) / (stock[t] @ hw)), round(local), int(work), int(resident)])
    assert len(samples) > 1000
    return {key: grid[key] for key in ["width", "height", "step", "left"]} | {"samples": samples, "miles": RADIUS}


def main(cache):
    acquire(cache)
    data = read("catchments/demand.json")
    assert digest(DATA / "catchments/demand.json") == read("catchments/metadata.json")["sha256"]
    anchors = np.array(data["anchors"])
    points = shapely.points(anchors[:, :2])
    zones = read("chicago-zctas-2020.geojson")["features"]
    zips = [f["properties"]["zip"] for f in zones]
    geometry = [shapely.make_valid(shape(f["geometry"])) for f in zones]
    places, geoms = municipal_data(cache)
    codes = np.column_stack([locate(geometry, points), locate(geoms, points)])
    # Full TIGER counties contain river corridors cut out of cartographic land
    # polygons. No water exceptions or extrapolation across state boundaries.
    counties = {t["id"][:5] for t in data["tracts"]}
    assert counties == {"17" + code for code in read("catchments/metadata.json")["counties"]}
    with shapefile.Reader(str(cache / "tl_2025_us_county.zip")) as sf:
        shapes = [shape(sf.shape(row.oid).__geo_interface__) for row in sf.iterRecords() if row.GEOID in counties]
    assert len(shapes) == len(counties)
    covered = shapely.union_all(shapes).simplify(.00004)
    assert covered.is_valid
    extra, jobs = workplaces(cache, data, counties)
    grid = market_grid(data, anchors, codes, geoms, geometry, covered, extra, jobs)
    # The older land-use export omits several nearby ZIPs. Include the full
    # Explore footprint and a tenth-mile allowance at ZCTA/street edges for
    # routing only. This buffer is never used for a population estimate.
    from shapely.affinity import scale
    previous = shape(read("land-use/scope.geojson")["features"][0]["geometry"])
    region = shapely.union_all([*geometry, shapely.make_valid(previous)])
    envelope = scale(region, X, Y, origin=(0, 0)).buffer(.1, quad_segs=3).simplify(.01)
    roads = shapely.set_precision(scale(envelope, 1/X, 1/Y, origin=(0, 0)), .000001)
    assert roads.is_valid and roads.covers(region)
    (ROOT / "src/lib/maps/road-region.json").write_text(json.dumps(mapping(roads), separators=(",", ":")) + "\n")
    # Pair codes are packed for transfer. They refer to the exact anchor order.
    payload = dict(version=1, workforce=dict(extra=extra, counts=jobs.flatten().tolist(), year=2024), zips=zips, places=places, grid=grid, boundary=mapping(covered),
                   blocks=(codes[:, 0] * (len(places)+1) + codes[:, 1]).tolist())
    path = DATA / "market-context-v1.json"
    path.write_text(json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n")
    meta = {"demand": digest(DATA / "catchments/demand.json"), "context": digest(path),
            "blocks": len(anchors), "vintage": data["vintage"]}
    (ROOT / "src/lib/explore/market-version.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(f"{len(anchors)} blocks, {len(places)} places, {sum(p['units'] is not None for p in places)} with reported units, {len(grid['samples'])} samples")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / ".next-geo")
    main(parser.parse_args().cache)
