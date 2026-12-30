"""From a list of orders to a small report: filter, group, add up, sort.

    python report.py
"""

from collections import defaultdict

orders = [
    {"customer": "Ada", "paid": True, "items": [{"name": "Assam", "cents": 450, "quantity": 2}]},
    {"customer": "Bob", "paid": True, "items": [{"name": "Sencha", "cents": 690, "quantity": 1}, {"name": "Cup", "cents": 1200, "quantity": 2}]},
    {"customer": "Ada", "paid": False, "items": [{"name": "Cup", "cents": 1200, "quantity": 9}]},
    {"customer": "Ada", "paid": True, "items": [{"name": "Sencha", "cents": 690, "quantity": 3}]},
]


def total(order) -> int:
    return sum(item["cents"] * item["quantity"] for item in order["items"])


per_customer = defaultdict(list)
for order in orders:
    if order["paid"]:
        per_customer[order["customer"]].append(order)

report = [(customer, len(group), sum(map(total, group))) for customer, group in per_customer.items()]
for customer, count, cents in sorted(report, key=lambda row: row[2], reverse=True):
    print(f"{customer}  {count} orders  {cents / 100:.2f}")
