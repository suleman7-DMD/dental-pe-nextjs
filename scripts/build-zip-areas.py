"""Regenerate the public geography for the ZIP comparison and map.

Run with Python 3.11+, pyshp 3.2, shapely 2.2 and requests 2.32.
Pass --zips <directory-run>/zips.json to change the footprint. All input
files are public aggregate Census products. No individual records or keys.
"""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re
from zipfile import ZipFile

import requests
import shapefile
import shapely
from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[1]
VALUES = ROOT / 'src/lib/directory/zip-areas.json'
BOUNDARIES = ROOT / 'public/data/chicago-zctas-2020.geojson'
CENSUS = 'https://www2.census.gov/'
ACS = CENSUS + 'programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-'
INPUTS = {
    'b01003.dat': (ACS + 'b01003.dat', '38d1a992bb058d184009b10b9b34987279aee575e4323165cfb5706c69b6ca90'),
    'b19013.dat': (ACS + 'b19013.dat', 'b25a176b0e6c339b6f3a2a0d3d8446bf06f5f080b4395993ec9a8313efb1c229'),
    'zcta20.zip': (CENSUS + 'geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip',
                   'c69a4ede8aebebfc7ed3a98a9075c6aaa1b75d514a129bc5c662fd806d2f3d17'),
    'zbp23.zip': (CENSUS + 'programs-surveys/cbp/datasets/2023/zbp23detail.zip',
                  'bbed2edd444e8b35c36a100e4dd846ce18e7c36660d6ba8f1f14743a67596809'),
}


def retrieve(cache):
    cache.mkdir(exist_ok=True, parents=True)
    for name, (url, expected) in INPUTS.items():
        path = cache / name
        source = path if path.exists() else path.with_suffix('.tmp')
        if source != path:
            with requests.get(url, stream=True, timeout=(15, 150)) as response, source.open('wb') as f:
                response.raise_for_status()
                for block in response.iter_content(256 * 1024):
                    f.write(block)
        with source.open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != expected:
                raise ValueError(f'Review updated Census source before replacing {name}')
        if source != path:
            source.replace(path)


def add_acs(rows, key, table, handle):
    data = csv.reader(handle, delimiter='|')
    if next(data) != ['GEO_ID', table + '_E001', table + '_M001']:
        raise ValueError('Unexpected summary file layout')
    for area, value, margin in data:
        if not area.startswith('860Z200US') or not (row := rows.get(area[9:])):
            continue
        if key in row:
            raise ValueError('Duplicate ZCTA')
        # ACS top-coded medians represent an open interval. Do not publish the code as a dollar figure.
        if key == 'income' and value == '250001' and margin == '-333333333':
            row['incomeAbove'] = 250000
        elif value.isdecimal() and margin.isdecimal() and int(value) > 0:
            row[key] = int(value)
            row[key + 'Margin'] = int(margin)


def add_businesses(rows, handle):
    for record in csv.DictReader(handle):
        if record['naics'] != '621210' or record['zip'] not in rows:
            continue
        row = rows[record['zip']]
        count = int(record['est'])
        if count <= 0 or record['stabbr'] != 'IL' or 'dentalEstablishments' in row:
            raise ValueError('Unexpected ZIP Business Patterns entry')
        # Includes specialists. Missing and suppressed cells must never be converted to zero.
        row['dentalEstablishments'] = count


def boundaries(rows, path):
    # ACS 2020–24 uses 2020 ZIP Code Tabulation Areas. These are illustrative statistical areas.
    selected = {}
    with shapefile.Reader(str(path)) as reader:
        for row in reader.iterRecords():
            z = row['ZCTA5CE20']
            if z not in rows:
                continue
            if z in selected:
                raise ValueError('Duplicate ZCTA boundary')
            selected[z] = shape(reader.shape(row.oid).__geo_interface__)
    keys = sorted(selected)
    if set(keys) != {z for z, r in rows.items() if 'population' in r}:
        raise ValueError('Census geography and population do not align')
    polys = shapely.set_precision([selected[z] for z in keys], 0.00001)
    if not shapely.coverage_is_valid(polys):
        raise ValueError('Overlapping ZIP polygons')
    # Simplify shared edges together to avoid seams.
    polys = shapely.coverage_simplify(polys, 0.00012)
    if not shapely.coverage_is_valid(polys):
        raise ValueError('Simplified ZIP polygons overlap')
    features = []
    for z, polygon in zip(keys, polys):
        if polygon.is_empty or not polygon.is_valid or polygon.geom_type not in ('Polygon', 'MultiPolygon'):
            raise ValueError(f'Invalid ZIP geometry for {z}')
        main = max(shapely.get_parts(polygon), key=lambda part: part.area)
        rows[z]['bounds'] = [round(n, 5) for n in polygon.bounds]
        rows[z]['center'] = [round(n, 5) for n in main.representative_point().coords[0]]
        features.append(dict(type='Feature', id=int(z), properties=dict(zip=z),
                             geometry=mapping(polygon)))
    return dict(type='FeatureCollection', features=features)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=ROOT / '.next/census')
    parser.add_argument('--zips', type=Path, default=VALUES)
    args = parser.parse_args()
    keys = set(json.loads(args.zips.read_text()))
    if len(keys) < 269 or any(not re.fullmatch('6[0-9]{4}', z) for z in keys):
        raise ValueError('Expected a Chicagoland directory ZIP dictionary')
    retrieve(args.cache)
    rows = {z: dict(zip=z) for z in sorted(keys)}
    for key, table in [('population', 'B01003'), ('income', 'B19013')]:
        with (args.cache / (table.lower() + '.dat')).open('r', encoding='utf-8-sig') as f:
            add_acs(rows, key, table, f)
    with ZipFile(args.cache / 'zbp23.zip') as z:
        with io.TextIOWrapper(z.open(z.namelist()[0]), encoding='latin1') as f:
            add_businesses(rows, f)
    collection = boundaries(rows, args.cache / 'zcta20.zip')
    if (len(collection['features']) < 240 or sum('income' in r for r in rows.values()) < 230
            or sum('dentalEstablishments' in r for r in rows.values()) < 190):
        raise ValueError('Incomplete Census extract')
    for row in rows.values():
        del row['zip']
    VALUES.write_text('{\n' + ',\n'.join(f'  "{z}": {json.dumps(r)}' for z, r in rows.items()) + '\n}\n')
    BOUNDARIES.write_text(json.dumps(collection, separators=(',', ':'), allow_nan=False) + '\n')
    print(f'{len(rows)} ZIPs, {len(collection["features"])} matched ZCTAs, {BOUNDARIES.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
