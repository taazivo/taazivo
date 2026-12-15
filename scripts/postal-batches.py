"""Generate SQL batches for a linked Supabase CLI import from the bundled CSV."""
import csv
import gzip
import sys
from pathlib import Path

target = Path(sys.argv[1])
target.mkdir(exist_ok=True)
with gzip.open('data/india-post.csv.gz', 'rt', encoding='utf8') as source:
    rows = list(csv.reader(source))[1:]
assert len(rows) == 165617 and len({row[0] for row in rows}) == 19586
for start in range(0, len(rows), 10000):
    values = []
    for row in rows[start:start + 10000]:
        values.append('(' + ','.join("'" + field.replace("'", "''") + "'" for field in row) + ')')
    (target / f'postal-{start:06d}.sql').write_text(
        'insert into public.taazivo_postal_areas(pin,office,district,state) values\n'
        + ',\n'.join(values) + '\non conflict do nothing;\n', encoding='utf8')
