"""Preview taxonomy SQL or verify the historical baseline without rewriting it."""

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / "scripts/taxonomy"
BASELINES = {
    "cms": ROOT / "supabase/migrations/20261204212229_master_content_taxonomy_cms.sql",
    "nrcs": ROOT / "supabase/nrcs/migrations/20261204212232_master_content_taxonomy_nrcs.sql",
}
SEED = re.compile(r"select public\.taxonomy_seed\(\$catalog\$(.*?)\$catalog\$::jsonb\);", re.DOTALL)
SAFE_DELETE_TABLES = (
    "taxonomy_edges", "taxonomy_aliases", "taxonomy_group_terms",
    "taxonomy_availability", "taxonomy_organization_types",
)


def render(mode, catalog, *, historical=False):
    nrcs = mode == "nrcs"
    edit = "public.nrcs_has_role('admin')" if nrcs else "public.is_admin()"
    read = "public.nrcs_has_role('contributor')" if nrcs else "true"
    common = (TEMPLATES / "registry.sql").read_text(encoding="utf-8")
    common = (common.replace("__EDIT__", edit.replace("'", "''"))
              .replace("__READ__", read.replace("'", "''"))
              .replace("__ENTITY_READ__", read if nrcs else edit)
              .replace("__PREFIX__", "nrcs_" if nrcs else ""))
    receiver = (TEMPLATES / f"{mode}.sql").read_text(encoding="utf-8")
    if historical and not nrcs:
        # The separate safe-delete migration postdates the CMS baseline.
        for table in SAFE_DELETE_TABLES:
            receiver = receiver.replace(f"delete from {table} where true;", f"delete from {table};", 1)
    seed = json.dumps(catalog, ensure_ascii=False)
    if "$catalog$" in seed:
        raise ValueError("Catalog contains the SQL dollar-quote delimiter")
    return (
        "begin;\nset local lock_timeout='5s';\nset local statement_timeout='60s';\n"
        + common + f"\nselect public.taxonomy_seed($catalog${seed}$catalog$::jsonb);\n"
        + receiver + "\nnotify pgrst,'reload schema';\ncommit;\n"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--check", action="store_true", help="Verify original migrations without writing files")
    action.add_argument("--output-dir", type=Path, help="Write current SQL previews to a new directory")
    args = parser.parse_args()

    if args.check:
        for mode, path in BASELINES.items():
            baseline = path.read_text(encoding="utf-8")
            match = SEED.search(baseline)
            if not match or render(mode, json.loads(match[1]), historical=True) != baseline:
                parser.exit(1, f"{mode}: historical SQL differs from {path.name}\n")
            print(f"{mode}: historical SQL matches {path.name}")
        return

    output = args.output_dir.resolve()
    if any(output.is_relative_to(path.parent.resolve()) for path in BASELINES.values()):
        parser.error("Choose an output directory outside the migration directories")
    catalog = json.loads((ROOT / "lib/content-taxonomy-v1.json").read_text(encoding="utf-8"))
    previews = {mode: render(mode, catalog) for mode in BASELINES}
    output.mkdir(parents=True, exist_ok=False)
    for mode, sql in previews.items():
        path = output / f"taxonomy_{mode}.preview.sql"
        with path.open("x", encoding="utf-8", newline="\n") as file:
            file.write(sql)
        print(path)


if __name__ == "__main__":
    main()
