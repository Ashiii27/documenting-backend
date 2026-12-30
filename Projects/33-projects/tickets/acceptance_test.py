"""Does your ticket shop really work? Checks any implementation, in any language, through HTTP.

    python3 acceptance_test.py http://localhost:3000

Needs only Python. Your server must be running, and every run makes its own users and events.
"""
import json
import sys
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = uuid.uuid4().hex[:8]
results = []


def call(method, path, body=None, token=None, **headers):
    data = None if body is None else body if isinstance(body, bytes) else json.dumps(body).encode()
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("Content-Type", "application/json")
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    for name, value in headers.items():
        request.add_header(name.replace("_", "-"), value)
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            status, raw = response.status, response.read()
    except urllib.error.HTTPError as err:
        status, raw = err.code, err.read()
    try:
        return status, json.loads(raw) if raw else None
    except ValueError:
        return status, raw


def check(name, ok, got=""):
    results.append(bool(ok))
    print(("  ok    " if ok else "  FAIL  ") + name + ("" if ok else f"   got: {str(got)[:200]}"))


def user(name):
    account = {"email": f"{name}-{RUN}@example.com", "password": "correct horse battery"}
    call("POST", "/users", account)
    status, body = call("POST", "/sessions", account)
    if status != 201 or not isinstance(body, dict) or "token" not in body:
        sys.exit(f"Can't log in, so nothing else can be tested. POST /sessions gave {status}: {body}")
    return body["token"]


def buy(event, token, quantity=1, key=None):
    return call("POST", f"/events/{event}/orders", {"quantity": quantity}, token, Idempotency_Key=key or str(uuid.uuid4()))


try:
    call("GET", "/health")
except (urllib.error.URLError, OSError) as err:
    sys.exit(f"Nothing answers at {BASE} ({err}). Is your server running?")

print("Level 1: it works")
status, body = call("GET", "/health")
check("GET /health answers 200", status == 200, status)
ada, mallory = user("ada"), user("mallory")
status, event = call("POST", "/events", {"name": "Jazz night", "seats": 5, "cents": 2500}, ada)
check("an event can be created", status == 201 and event.get("seatsLeft") == 5, (status, event))
if status != 201:
    sys.exit("The other checks need an event. Fix this one first.")
status, seen = call("GET", f"/events/{event['id']}")
check("anyone can look at it, without logging in", status == 200 and seen.get("name") == "Jazz night", (status, seen))
status, order = buy(event["id"], ada, 2)
check("buying 2 tickets costs 5000 cents", status == 201 and order.get("cents") == 5000, (status, order))
check("3 seats are left", call("GET", f"/events/{event['id']}")[1].get("seatsLeft") == 3)
order_id = order.get("id") if isinstance(order, dict) else "none"

print("Level 2: it refuses")
check("no token: 401", call("POST", "/events", {"name": "x", "seats": 1, "cents": 1})[0] == 401)
check("a made-up token: 401", call("GET", f"/orders/{order_id}", token="a.b.c")[0] == 401)
wrong = call("POST", "/sessions", {"email": f"ada-{RUN}@example.com", "password": "wrong password"})
unknown = call("POST", "/sessions", {"email": f"nobody-{RUN}@example.com", "password": "wrong password"})
check("wrong password and unknown email look the same", wrong[0] == 401 and wrong == unknown, (wrong, unknown))
check("the same email twice: 409", call("POST", "/users", {"email": f"ADA-{RUN}@example.com", "password": "correct horse battery"})[0] == 409)
check("broken JSON: 400", call("POST", "/events", b"{oops", ada)[0] == 400)
for bad in ({"seats": 0}, {"seats": -5}, {"seats": 1.5}, {"seats": "5"}, {"cents": -1}, {"name": "  "}, {"name": None}):
    status, body = call("POST", "/events", {"name": "Jazz", "seats": 5, "cents": 100} | bad, ada)
    field = next(iter(bad))
    check(f"an event with {json.dumps(bad)}: 422, and the answer names the field", status == 422 and field in json.dumps(body), (status, body))
check("0 tickets: 422", buy(event["id"], ada, 0)[0] == 422)
check("more tickets than seats: 409", buy(event["id"], ada, 4)[0] == 409)
check("an event that doesn't exist: 404", buy("does-not-exist", ada)[0] == 404)

print("Level 3: it keeps things apart")
check("Ada can read her order", call("GET", f"/orders/{order_id}", token=ada)[0] == 200)
check("Mallory can't, and isn't told that it exists: 404", call("GET", f"/orders/{order_id}", token=mallory)[0] == 404)
check("Mallory can't cancel it either", call("DELETE", f"/orders/{order_id}", token=mallory)[0] == 404)
status, body = call("POST", "/users", {"email": f"eve-{RUN}@example.com", "password": "correct horse battery", "role": "admin"})
check("no answer ever contains the password or its hash", "password" not in json.dumps(body).lower() and "hash" not in json.dumps(body).lower(), body)

print("Level 4: it survives real life")
_, big = call("POST", "/events", {"name": "The last tickets", "seats": 10, "cents": 1000}, ada)
with ThreadPoolExecutor(50) as pool:
    answers = [status for status, _ in pool.map(lambda _: buy(big["id"], ada), range(50))]
check("50 people want 10 seats: exactly 10 get one", answers.count(201) == 10 and answers.count(409) == 40, {s: answers.count(s) for s in set(answers)})
check("and 0 seats are left, not fewer", call("GET", f"/events/{big['id']}")[1].get("seatsLeft") == 0)

_, more = call("POST", "/events", {"name": "Twice", "seats": 10, "cents": 1000}, ada)
key = str(uuid.uuid4())
first, second = buy(more["id"], ada, 1, key), buy(more["id"], ada, 1, key)
check("the same Idempotency-Key gives the same order", first[0] == 201 and first == second, (first, second))
check("and takes only one seat", call("GET", f"/events/{more['id']}")[1].get("seatsLeft") == 9)
check("the same key for a different order: 422", buy(more["id"], ada, 3, key)[0] == 422)
check("someone else's identical key is a separate order", buy(more["id"], mallory, 1, key)[1].get("id") != first[1].get("id"))
key = str(uuid.uuid4())
with ThreadPoolExecutor(10) as pool:
    answers = list(pool.map(lambda _: buy(more["id"], ada, 1, key), range(10)))
made = {body["id"] for status, body in answers if status == 201}
check("ten clicks at once: one order", len(made) == 1 and all(s in (201, 409) for s, _ in answers), [s for s, _ in answers])
check("without a key: 400", call("POST", f"/events/{more['id']}/orders", {"quantity": 1}, ada)[0] == 400)

left = call("GET", f"/events/{more['id']}")[1].get("seatsLeft")
with ThreadPoolExecutor(5) as pool:
    answers = [status for status, _ in pool.map(lambda _: call("DELETE", f"/orders/{first[1]['id']}", token=ada), range(5))]
check("cancelling five times at once gives back one seat", 204 in answers and call("GET", f"/events/{more['id']}")[1].get("seatsLeft") == left + 1, answers)

passed = sum(results)
print(f"\n{passed} of {len(results)} checks passed")
sys.exit(0 if passed == len(results) else 1)
