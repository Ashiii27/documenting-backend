"""Calls every broken endpoint and prints what Python reports.

Run server.mjs first, then: python3 client.py
"""
import json
import urllib.error
import urllib.request

BASE = "http://localhost:4310"
CASES = {
    "ok": f"{BASE}/ok",
    "error": f"{BASE}/error",
    "html-error": f"{BASE}/html-error",
    "slow": f"{BASE}/slow",
    "empty": f"{BASE}/empty",
    "reset": f"{BASE}/reset",
    "cut-off": f"{BASE}/cut-off",
    "refused": "http://localhost:4399/",
    "dns": "http://api.invalid/",
}

for name, url in CASES.items():
    try:
        with urllib.request.urlopen(url, timeout=1) as res:
            print(f"{name:<11}", res.status, json.load(res))
    except urllib.error.HTTPError as err:  # any 4xx or 5xx lands here
        print(f"{name:<11}", "HTTPError", err.code, err.headers.get_content_type())
    except urllib.error.URLError as err:  # never got a response
        print(f"{name:<11}", "URLError |", repr(err.reason))
    except Exception as err:
        print(f"{name:<11}", type(err).__name__, "|", err)
