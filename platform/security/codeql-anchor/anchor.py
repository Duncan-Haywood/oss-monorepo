"""Anchor for the CodeQL venture fast lane (platform/security/codeql_scope.py).

A venture-only pull request's python analysis is limited to the touched
venture folders plus this folder, so the scoped database always holds some
Python even when the venture has none (CodeQL fails a language it finds
nothing to extract for). The anchor is a folder, not a file: the Python
extractor reads each `paths:` entry as a directory and failed with
NotADirectoryError on `platform/security/codeql_scope.py` (PR #20943,
2026-12-01). Keep it tiny and dependency-free.
"""

CODEQL_ANCHOR = True
