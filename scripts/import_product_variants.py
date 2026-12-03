#!/usr/bin/env python3
"""Import purchasable configurations from the legacy CSV attributes.

The original catalog import stored configurations as two text attributes:
  Options:           "Color: Light Gray / Dark Gray / Battery: With 1 Battery / With 2 Battery"
  Versions & Prices: "Light Gray / With 1 Battery - $599.99; Dark Gray / With 1 Battery - $599.99"

This script parses them into product_variants rows.

  python3 scripts/import_product_variants.py --dry-run     # report only
  python3 scripts/import_product_variants.py --apply       # write (idempotent)

--apply only touches products that have NO variants yet, backs up the two
source attributes into product_attributes_variant_src_backup, then removes
them from product_attributes so they stop showing as spec rows.
"""
import json
import re
import subprocess
import sys

MYSQL = ["docker", "exec", "-i", "kavten_mysql", "sh", "-c",
         'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N -B --default-character-set=utf8mb4 kavten_sales']


def query(sql):
    out = subprocess.run(MYSQL, input=sql.encode(), capture_output=True, check=True).stdout.decode()
    rows = []
    for line in out.splitlines():
        rows.append([c.replace("\\n", "\n").replace("\\t", "\t").replace("\\\\", "\\") for c in line.split("\t")])
    return rows


def sql_str(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


AXIS_RE = re.compile(r"(?:^|(?<= / ))([A-Za-z][A-Za-z0-9 &()'\-]{0,40}?):\s+")


def parse_axes(text):
    text = text.strip()
    marks = list(AXIS_RE.finditer(text))
    if not marks or marks[0].start() != 0:
        return None
    axes = []
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        chunk = text[m.end():end].strip()
        if chunk.endswith(" /"):
            chunk = chunk[:-2].strip()
        values = [v.strip() for v in chunk.split(" / ") if v.strip()]
        axes.append((m.group(1).strip(), values))
    return axes


PRICE_RE = re.compile(r"^(.*\S)\s+-\s+\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*$")


def parse_versions(text):
    out = []
    for part in re.split(r";\s+", text.strip().rstrip(";")):
        m = PRICE_RE.match(part.strip())
        if not m:
            return None
        out.append((m.group(1).strip(), float(m.group(2).replace(",", ""))))
    return out


def split_label(label, axes):
    """Assign each piece of a combined label to an axis value."""
    if len(axes) == 1:
        return [(axes[0][0], label)]
    rest = label
    opts = []
    for idx, (name, values) in enumerate(axes):
        last = idx == len(axes) - 1
        match = None
        for v in sorted(values, key=len, reverse=True):
            if last and rest.lower() == v.lower():
                match = v
                break
            if not last and rest.lower().startswith(v.lower() + " / "):
                match = v
                break
        if match is None:
            return None
        opts.append((name, match))
        rest = rest[len(match) + 3:] if not last else ""
    return opts


def main():
    apply = "--apply" in sys.argv
    rows = query("""
        SELECT p.id, p.sku, p.price,
               MAX(CASE WHEN a.attribute_name='Options' THEN a.attribute_value END),
               MAX(CASE WHEN a.attribute_name='Versions & Prices' THEN a.attribute_value END),
               (SELECT COUNT(*) FROM product_variants v WHERE v.product_id=p.id)
        FROM products p JOIN product_attributes a ON a.product_id=p.id
        WHERE a.attribute_name IN ('Options','Versions & Prices')
        GROUP BY p.id, p.sku, p.price ORDER BY p.id;""")
    ok, skipped, problems, price_fix, total_variants = [], 0, [], [], 0
    for pid, sku, price, options, versions, existing in rows:
        price = float(price or 0)
        if int(existing) > 0:
            skipped += 1
            continue
        if not versions or versions == "NULL":
            problems.append((pid, sku, "no 'Versions & Prices'"))
            continue
        vers = parse_versions(versions)
        if not vers:
            problems.append((pid, sku, "cannot parse prices: " + versions[:90]))
            continue
        axes = parse_axes(options) if options and options != "NULL" else None
        if not axes:
            axes = [("Option", [v[0] for v in vers])]
        variants, bad = [], None
        seen = set()
        for label, vprice in vers:
            opts = split_label(label, axes)
            if opts is None:
                # Single fallback axis keeps the configuration purchasable.
                opts = [("Option", label)]
                if len(axes) > 1:
                    bad = "label not matching option axes: " + label
            key = label.lower()
            if key in seen:
                bad = "duplicate label: " + label
                break
            seen.add(key)
            if vprice <= 0:
                bad = "non-positive price: " + label
                break
            variants.append((label, opts, vprice))
        if bad and not variants:
            problems.append((pid, sku, bad))
            continue
        if bad:
            problems.append((pid, sku, "imported with fallback axis — " + bad))
        default_idx = next((i for i, v in enumerate(variants) if abs(v[2] - price) < 0.005), None)
        if default_idx is None:
            default_idx = min(range(len(variants)), key=lambda i: variants[i][2])
            price_fix.append((pid, sku, price, variants[default_idx][2]))
        ok.append((pid, sku, variants, default_idx))
        total_variants += len(variants)

    print(f"products with config attributes: {len(rows)}")
    print(f"  already have variants (skipped): {skipped}")
    print(f"  parsed OK: {len(ok)} products / {total_variants} configurations")
    print(f"  base price not matching any configuration (will be set to default config): {len(price_fix)}")
    for p in price_fix[:15]:
        print("     ", p)
    print(f"  problems: {len(problems)}")
    for p in problems[:40]:
        print("     ", p)
    multi = [o for o in ok if len(json.loads(json.dumps([x[0] for x in o[2][0][1]]))) > 1]
    print(f"  multi-axis products: {len(multi)}")
    for pid, sku, variants, d in ok[:3] + multi[:2]:
        print(f"   e.g. #{pid} {sku}: " + "; ".join(f"{l} = {dict(o)} ${p}" for l, o, p in variants[:4]))

    if not apply:
        print("\nDry run only. Re-run with --apply to write.")
        return

    sql = ["SET NAMES utf8mb4;", "START TRANSACTION;",
           "CREATE TABLE IF NOT EXISTS product_attributes_variant_src_backup LIKE product_attributes;"]
    ids = [str(o[0]) for o in ok]
    if ids:
        sql.append("INSERT IGNORE INTO product_attributes_variant_src_backup SELECT * FROM product_attributes "
                   f"WHERE attribute_name IN ('Options','Versions & Prices') AND product_id IN ({','.join(ids)});")
    for pid, sku, variants, d in ok:
        for i, (label, opts, vprice) in enumerate(variants):
            oj = json.dumps([{"name": n, "value": v} for n, v in opts], ensure_ascii=False)
            sql.append("INSERT INTO product_variants (product_id,name,options,price,is_default,is_active,sort_order,created_at,updated_at) "
                       f"VALUES ({pid},{sql_str(label)},{sql_str(oj)},{vprice:.2f},{1 if i == d else 0},1,{i},NOW(),NOW());")
        sql.append(f"UPDATE products SET price={variants[d][2]:.2f} WHERE id={pid} AND ABS(price-{variants[d][2]:.2f})>=0.005;")
    if ids:
        sql.append("DELETE FROM product_attributes WHERE attribute_name IN ('Options','Versions & Prices') "
                   f"AND product_id IN ({','.join(ids)});")
    sql.append("COMMIT;")
    subprocess.run(MYSQL, input="\n".join(sql).encode(), check=True)
    print(f"\nApplied: {len(ok)} products, {total_variants} configurations.")


if __name__ == "__main__":
    main()
