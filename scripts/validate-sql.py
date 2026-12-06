from pathlib import Path
from pglast import parse_sql

roots = [Path("supabase/migrations"), Path("supabase/tests")]
files = sorted(path for root in roots if root.exists() for path in root.glob("*.sql"))
if not files:
    raise SystemExit("No Supabase SQL files found")

errors = []
for path in files:
    try:
        parse_sql(path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append((path, exc))

if errors:
    for path, exc in errors:
        print(f"SQL parse error in {path}: {exc}")
    raise SystemExit(1)

print(f"PostgreSQL syntax check passed for {len(files)} SQL files.")
