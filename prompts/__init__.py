"""Lets `python3 -m unittest prompts.test_<name>` run from the repository root.

The scripts and tests here import each other by bare name (`import promptctl`),
which works when `prompts/` is the working directory or the discover start
(`python3 -m unittest discover -s prompts`). Run as the dotted module
`prompts.test_redteam` from the root, Python imports this package first, so
putting its own folder on sys.path makes those bare imports resolve the same
way (8 test modules failed with ModuleNotFoundError before; friction reported
by five sessions, 2026-11-26 to 29).
"""
import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)
