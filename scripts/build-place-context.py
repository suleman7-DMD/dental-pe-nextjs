"""Build public map labels and cross-ZIP context. No practice data or credentials.

Python 3.13, numpy 2.5, shapely 2.2, pyshp 3.2. Use --cache to reuse public downloads.
The office count for each circle is intentionally calculated at runtime.
"""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import urllib.request
from zipfile import ZipFile

import numpy as np
import shapely
import shapefile
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
GAZ = 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip'
URBAN = 'https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_ua20_corrected_500k.zip'
COMMUNITIES = 'https://data.cityofchicago.org/resource/igwz-8jzy.geojson'
# Miles per degree at Chicago. Keep in sync with geography.ts.
X, Y, RADIUS = 51.47, 69.05, 4


def source(cache, filename, url):
    path = cache / filename
    if not path.exists():
        with urllib.request.urlopen(url, timeout=90) as response:
            path.write_bytes(response.read())
    print(filename, hashlib.sha256(path.read_bytes()).hexdigest())
    return path


def properties(cache):
    with ZipFile(source(cache, 'gaz.zip', GAZ)) as archive:
        with io.TextIOWrapper(archive.open(archive.namelist()[0]), encoding='utf-8-sig') as f:
            land = {row['GEOID']: float(row['ALAND_SQMI']) for row in csv.DictReader(f, delimiter='\t')}
    city = json.loads(source(cache, 'community.geojson', COMMUNITIES).read_text())['features']
    assert len(city) == 77 and len(land) > 30000
    return land, {f['properties']['community'].title().replace("Ohare", "O'Hare"): shape(f['geometry']) for f in city}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, default=ROOT / '.next-geo')
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    land, communities = properties(cache)
    areas = json.loads((ROOT / 'public/data/chicago-zctas-2020.geojson').read_text())['features']
    data = json.loads((ROOT / 'public/data/catchments/demand.json').read_text())
    region = shape(json.loads((ROOT / 'public/data/catchments/region.geojson').read_text())['geometry'])
    # Start with all populated 2020 blocks. Allocate 2020–24 ACS tract counts
    # as in the interactive drive-area study. Use whole tracts for weights.
    x, y, index, population, _, _ = np.array(data['anchors']).T
    index = index.astype(int)
    tracts = data['tracts']
    denominators = np.array([t['blockPopulation'] for t in tracts])
    assert not any(t['population'] and not t['blockPopulation'] for t in tracts)
    weights = population / np.maximum(1, denominators[index])
    residents = np.array([t['population'] for t in tracts])[index] * weights
    margins = np.array([t['populationMoe'] or 0 for t in tracts])
    def mask(geom):
        shapely.prepare(geom)
        return shapely.contains_xy(geom, x, y)
    # Approximate the population outside Census urban areas from the
    # existing 2020 block points. Cartographic boundaries are simplified.
    urban = np.zeros(len(x), dtype=bool)
    with shapefile.Reader(str(source(cache, 'urban.zip', URBAN))) as boundaries:
        for area in boundaries.iterShapes(bbox=(x.min(), y.min(), x.max(), y.max())):
            urban |= mask(shape(area.__geo_interface__))
    assert population[urban].sum() > .8 * population.sum()
    labels = {name: mask(geom) for name, geom in communities.items()}
    # Count outside-scope residents as well. Covered population can be
    # recomputed as new ZIPs enter/leave the current directory selection.
    zips = np.zeros(len(x), dtype=int)
    for f in areas:
        zips[mask(shape(f['geometry']))] = int(f['properties']['zip'])
    result = {}
    for f in areas:
        code = f['properties']['zip']
        local = (zips == int(code)) & (population > 0)
        if not local.any():
            continue
        # Use a reference within the ZIP, close to its population centroid.
        lon, lat = np.average([x[local], y[local]], axis=1, weights=population[local])
        point = np.where(local, ((x-lon)*X)**2 + ((y-lat)*Y)**2, np.inf).argmin()
        lon, lat = round(float(x[point]), 5), round(float(y[point]), 5)
        result[code] = row = {'land': land[code], 'anchor': [lon, lat]}
        row['ruralPct'] = round(float(100 * population[local & ~urban].sum() / population[local].sum()), 1)
        # Locator names only. A Census ZIP is not a community area.
        totals = sorted(((population[local & m].sum(), name) for name, m in labels.items()), reverse=True)
        shared = [name for count, name in totals[:2] if count >= .22 * population[local].sum()]
        if shared:
            row['communities'] = shared
        # Suppress geographic comparisons when a radius extends beyond
        # the modeled counties. Never fill missing population with zeros.
        circle = shapely.affinity.scale(shapely.Point(lon, lat).buffer(1), RADIUS/X, RADIUS/Y)
        if not region.covers(circle):
            continue
        inside = ((x-lon)*X)**2 + ((y-lat)*Y)**2 <= RADIUS**2
        by_zip = np.bincount(zips[inside], weights=residents[inside])
        by_tract = np.bincount(index[inside], weights=weights[inside], minlength=len(tracts))
        row['circle'] = {
            'population': round(float(by_zip.sum())),
            'margin': round(float(np.sqrt(np.sum((by_tract*margins)**2)))),
            'byZip': {str(k): round(float(by_zip[k])) for k in by_zip.nonzero()[0] if k > 0},
        }
    assert len(result) > 230
    dest = ROOT / 'src/lib/opportunities/places.json'
    dest.write_text('{\n' + ',\n'.join(f'  "{code}": {json.dumps(row)}' for code, row in result.items()) + '\n}\n')
    print(len(result), 'labels and anchors,', sum('circle' in row for row in result.values()), 'circles')


if __name__ == '__main__':
    main()
