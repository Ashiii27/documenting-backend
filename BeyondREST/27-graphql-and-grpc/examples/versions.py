"""How big is a message, and what happens when old and new programs talk? Run: python3 versions.py"""
import json

import grpc

v = grpc.protos("versions.proto")

data = {"name": "tea", "cents": 350, "currency": "EUR"}
message = v.NewGood(**data).SerializeToString()
print(f"JSON      {len(json.dumps(data, separators=(',', ':'))):>3} bytes  {json.dumps(data, separators=(',', ':'))}")
print(f"protobuf  {len(message):>3} bytes  {message.hex(' ')}")

show = lambda m: str(m).strip().replace("\n", ", ")
old = v.Old.FromString(message)
print("\na field was added:        the old program reads ", show(old))
print("                          and it passes the rest on:", show(v.NewGood.FromString(old.SerializeToString())))
bad = v.NewBad(name="tea", stock=7, cents=350).SerializeToString()
print("the numbers were changed: the old program reads ", show(v.Old.FromString(bad)), " ← stock, read as a price")
print("\na price of 0 looks like:  ", repr(show(v.Old(name="tea", cents=0))), " ← the same as no price at all")
