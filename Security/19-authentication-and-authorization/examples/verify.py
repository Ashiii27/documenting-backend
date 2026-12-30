"""Check a token made by tokens.mjs. Run: node tokens.mjs | head -1 | python3 verify.py"""
import base64
import hashlib
import hmac
import json
import sys
import time

SECRET = b"for-learning-only-never-commit-a-real-one"


def decode(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


def verify(token: str) -> dict:
    head, body, signature = token.split(".")
    if json.loads(decode(head)).get("alg") != "HS256":
        raise ValueError("wrong algorithm")
    expected = hmac.new(SECRET, f"{head}.{body}".encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(decode(signature), expected):
        raise ValueError("bad signature")
    claims = json.loads(decode(body))
    if claims["exp"] <= time.time():
        raise ValueError("expired")
    return claims


print("python accepts it:", verify(sys.stdin.readline().strip()))
