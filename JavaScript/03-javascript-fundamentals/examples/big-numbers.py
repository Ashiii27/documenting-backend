"""The same JSON in three languages. Only the id arrives differently.

    python big-numbers.py
"""

import json
from decimal import Decimal

text = '{"id": 1234567890123456789, "price": 19.99}'

print("json.loads:   ", json.loads(text)["id"])
print("price * 100:  ", json.loads(text)["price"] * 100)
print("with Decimal: ", json.loads(text, parse_float=Decimal)["price"] * 100)
