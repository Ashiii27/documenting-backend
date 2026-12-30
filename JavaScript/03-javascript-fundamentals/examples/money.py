"""Money without rounding surprises: whole cents, never 19.99.

    python money.py
"""

import re


def to_cents(text: str) -> int:
    """ "19.99" -> 1999. Works on the text, so nothing gets rounded on the way."""
    match = re.fullmatch(r"([0-9]{1,12})(?:\.([0-9]{1,2}))?", text)
    if not match:
        raise ValueError(f'not an amount: "{text}"')
    return int(match[1]) * 100 + int((match[2] or "").ljust(2, "0"))


def show(cents: int) -> str:
    return f"{cents // 100}.{cents % 100:02}"


def split(cents: int, people: int) -> list[int]:
    """Share an amount between some people. Nobody loses a cent, and nobody finds one."""
    each, left = divmod(cents, people)
    return [each + (1 if i < left else 0) for i in range(people)]


if __name__ == "__main__":
    print("0.1 + 0.2       =", 0.1 + 0.2)
    print("19.99 * 100     =", 19.99 * 100)
    print("to_cents(19.99) =", to_cents("19.99"))
    print("10.00 for 3     =", " + ".join(map(show, split(to_cents("10.00"), 3))))
    for bad in ["19,99", "-5", "1e3", ""]:
        try:
            to_cents(bad)
        except ValueError as error:
            print(error)
