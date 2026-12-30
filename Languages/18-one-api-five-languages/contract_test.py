#!/usr/bin/env python3
"""Checks that a books API follows the contract, whatever language it is written in.

Start a server, then: python3 contract_test.py http://localhost:3000
Start from a fresh server each time, because the tests expect an empty list.
"""
import json
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:3000"
failures = 0


def call(method, path, body=None, raw=None):
    """Return (status, headers, parsed body). A 4xx or 5xx is a result, not an exception."""
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        res = urllib.request.urlopen(req, timeout=60)  # a first request can be slow
    except urllib.error.HTTPError as err:
        res = err
    except OSError as err:
        sys.exit(f"No answer to {method} {BASE}{path}: {err}\nIs the server running?")
    with res:
        text = res.read().decode()
        try:
            parsed = json.loads(text) if text else None
        except json.JSONDecodeError:
            parsed = f"not JSON: {text[:60]}"
        return res.status, res.headers, parsed


def check(name, ok, got=""):
    global failures
    failures += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"\n        got: {got}"))


def error_code(body):
    error = body.get("error") if isinstance(body, dict) else None
    return error.get("code") if isinstance(error, dict) else None


def bad_fields(body):
    if not error_code(body):
        return set()
    return {d.get("field") for d in body["error"].get("details") or []}


def main():
    dune = {"title": "Dune", "author": "Frank Herbert", "pages": 412}

    status, _, body = call("GET", "/health")
    check("GET /health says ok", (status, body) == (200, {"status": "ok"}), (status, body))

    status, _, body = call("GET", "/books")
    check("an empty list is [] and not null", (status, body) == (200, {"data": [], "total": 0}), (status, body))

    status, headers, body = call("POST", "/books", dune)
    book_id = body.get("id") if isinstance(body, dict) else None
    check("creating returns 201 and the book", status == 201 and body == {"id": book_id, **dune} and isinstance(book_id, int), (status, body))
    check("creating returns a Location header", headers.get("Location") == f"/books/{book_id}", headers.get("Location"))

    status, _, body = call("GET", f"/books/{book_id}")
    check("the new book can be fetched", (status, body) == (200, {"id": book_id, **dune}), (status, body))

    status, _, body = call("POST", "/books", dune)
    check("a repeated title is 409", (status, error_code(body)) == (409, "conflict"), (status, body))

    status, _, body = call("POST", "/books", {"title": "  ", "pages": 0})
    check("every bad field is reported at once", status == 422 and bad_fields(body) == {"title", "author", "pages"}, (status, body))

    status, _, body = call("POST", "/books", {**dune, "title": "A", "pages": "300"})
    check('text is not accepted as a number ("300")', status == 422 and bad_fields(body) == {"pages"}, (status, body))

    status, _, body = call("POST", "/books", {**dune, "title": "B", "pages": 1.5})
    check("a fraction is not accepted as a whole number", status == 422 and bad_fields(body) == {"pages"}, (status, body))

    status, _, body = call("POST", "/books", raw=b'{"title": "Dune",')
    check("broken JSON is 400", (status, error_code(body)) == (400, "bad_request"), (status, body))

    status, _, body = call("POST", "/books", raw=b"null")
    check("a body of null does not crash the server", status in (400, 422) and error_code(body) is not None, (status, body))

    status, _, body = call("GET", "/books/999999")
    check("a missing book is 404", (status, error_code(body)) == (404, "not_found"), (status, body))

    status, _, body = call("GET", "/books/abc")
    check("an id that is not a number is 400", (status, error_code(body)) == (400, "bad_request"), (status, body))

    status, _, body = call("GET", "/nowhere")
    check("an unknown URL is a 404 in JSON", (status, error_code(body)) == (404, "not_found"), (status, body))

    for title in ("Emma", "Ulysses", "Beloved"):
        call("POST", "/books", {"title": title, "author": "x", "pages": 1})
    status, _, body = call("GET", "/books?limit=2&offset=1")
    titles = [b["title"] for b in body["data"]] if status == 200 else None
    check("limit and offset page through in order", titles == ["Emma", "Ulysses"] and body["total"] == 4, (status, body))

    status, _, body = call("GET", "/books?limit=100000")
    check("a huge limit is refused", (status, error_code(body)) == (400, "bad_request"), (status, body))

    status, _, body = call("DELETE", f"/books/{book_id}")
    check("deleting returns 204 with no body", (status, body) == (204, None), (status, body))
    status, _, body = call("DELETE", f"/books/{book_id}")
    check("deleting again is 404", status == 404, (status, body))

    # 40 people create the same book at the same moment. Exactly one may win.
    with ThreadPoolExecutor(40) as pool:
        twin = {"title": "Same title", "author": "x", "pages": 1}
        results = [r[0] for r in pool.map(lambda _: call("POST", "/books", twin), range(40))]
        check("40 identical creates at once: one 201, the rest 409", sorted(results) == [201] + [409] * 39, sorted(results))

        many = [{"title": f"Book {n}", "author": "x", "pages": 1} for n in range(40)]
        ids = [r[2].get("id") for r in pool.map(lambda b: call("POST", "/books", b), many)]
        check("40 different creates at once: 40 different ids", None not in ids and len(set(ids)) == 40, sorted(map(str, ids)))

    print(f"\n{'All checks passed' if not failures else f'{failures} failed'} against {BASE}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
