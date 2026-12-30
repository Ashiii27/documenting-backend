"""A gRPC server in Python. Run: python3 server.py [port]"""
import sys
import time
from concurrent import futures

import grpc

# Reads the .proto file while starting. Real projects generate code in their build and commit or cache it.
messages, services = grpc.protos_and_services("shop.proto")
PRICES = {"tea": 350, "cake": 495}


class Shop(services.ShopServicer):
    def GetPrice(self, request, context):
        if request.product == "slow":
            time.sleep(2)
        if request.product not in PRICES:
            context.abort(grpc.StatusCode.NOT_FOUND, f"no product called '{request.product}'")
        return messages.Price(product=request.product, cents=PRICES[request.product])

    def FollowOrder(self, request, context):
        for status in ("packed", "on its way", "delivered"):
            yield messages.OrderUpdate(status=status)
            time.sleep(0.2)


server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
services.add_ShopServicer_to_server(Shop(), server)
port = server.add_insecure_port(f"127.0.0.1:{sys.argv[1] if len(sys.argv) > 1 else 50051}")
server.start()
print(f"listening on 127.0.0.1:{port}", flush=True)
server.wait_for_termination()
