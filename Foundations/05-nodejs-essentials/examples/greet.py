#!/usr/bin/env python3
"""A small command with options.     python3 greet.py --name Ada --times 2"""
import argparse

parser = argparse.ArgumentParser()
parser.add_argument("-n", "--name", default="world")
parser.add_argument("-t", "--times", type=int, default=1)
args = parser.parse_args()

if args.times < 1:
    parser.error("--times must be a whole number from 1")  # ends with exit code 2
for _ in range(args.times):
    print(f"Hello, {args.name}!")
