"""Small choices about column types that cause big bugs later."""
import os

import psycopg

with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as db:

    def show(label, sql):
        try:
            rows = db.execute(sql).fetchall()
            print(f"{label:<44}", *[" | ".join(map(str, row)) for row in rows], sep="  ")
        except psycopg.Error as err:
            print(f"{label:<44}  ERROR {err.sqlstate}: {err.diag.message_primary}")

    print("Money")
    show("0.1 + 0.2 as float", "SELECT 0.1::float8 + 0.2::float8")
    show("0.1 + 0.2 as numeric", "SELECT 0.1::numeric + 0.2::numeric")
    show("ten thousand payments of 0.10, float", "SELECT sum(0.1::float8) * 1 FROM generate_series(1, 10000)")
    show("100 split three ways, in cents", "SELECT 100 / 3, 100 / 3 * 3")

    print("Time")
    db.execute("DROP TABLE IF EXISTS moments")
    db.execute("CREATE TABLE moments (bare timestamp, zoned timestamptz)")
    db.execute("SET timezone = 'Asia/Kolkata'")
    db.execute("INSERT INTO moments VALUES ('2026-03-01 09:00', '2026-03-01 09:00')")
    show("read in India", "SELECT bare::text, zoned::text FROM moments")
    db.execute("SET timezone = 'America/New_York'")
    show("the same row, read in New York", "SELECT bare::text, zoned::text FROM moments")
    show("one day later, across a clock change", "SELECT ('2026-03-07 12:00'::timestamptz + interval '1 day')::text, ('2026-03-07 12:00'::timestamptz + interval '24 hours')::text")

    print("NULL")
    show("NULL = NULL", "SELECT NULL = NULL")
    show("NULL IS NOT DISTINCT FROM NULL", "SELECT NULL IS NOT DISTINCT FROM NULL")
    show("3 NOT IN (1, 2)", "SELECT 3 NOT IN (1, 2)")
    show("3 NOT IN (1, 2, NULL)", "SELECT 3 NOT IN (1, 2, NULL)")
    db.execute("DROP TABLE IF EXISTS contacts")
    db.execute("CREATE TABLE contacts (id int, phone text UNIQUE)")
    db.execute("INSERT INTO contacts VALUES (1, NULL), (2, NULL)")
    show("rows with a NULL in a UNIQUE column", "SELECT count(*) FROM contacts")

    print("Numbers and text")
    show("int overflow", "SELECT 2147483647 + 1")
    show("7 / 2", "SELECT 7 / 2, 7 / 2.0")
    show("'10' < '9' as text", "SELECT '10' < '9'")
    show("length of a family emoji, characters | bytes", "SELECT length('👨‍👩‍👧'), octet_length('👨‍👩‍👧')")
    show("é written two ways", r"SELECT U&'\00E9' = U&'e\0301', U&'\00E9' = normalize(U&'e\0301', NFC)")
