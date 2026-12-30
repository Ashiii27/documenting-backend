"""Three kinds of trouble, and what each of them should become.

    python errors.py
"""

import json


class NotFoundError(Exception):
    status = 404


def database_find(order_id: int) -> dict | None:
    if order_id == 13:
        raise ConnectionError("connect ECONNREFUSED 10.0.0.5:5432")
    return {"id": 1, "customer": "Ada"} if order_id == 1 else None


def find_order(order_id: int) -> dict:
    try:
        order = database_find(order_id)
    except ConnectionError as error:
        raise RuntimeError(f"could not load order {order_id}") from error  # keep the reason!
    if order is None:
        raise NotFoundError(f"order {order_id} does not exist")
    return order


def handle(order_id: int) -> dict:
    try:
        return {"status": 200, "body": find_order(order_id)}
    except NotFoundError as error:
        return {"status": error.status, "body": {"error": str(error)}}
    except Exception as error:
        print("  log:    ", error, "<-", error.__cause__)  # for us
        return {"status": 500, "body": {"error": "something went wrong"}}  # for the visitor


for order_id in (1, 2, 13):
    answer = handle(order_id)
    print(f"order {order_id}:", json.dumps(answer, separators=(",", ":")))
