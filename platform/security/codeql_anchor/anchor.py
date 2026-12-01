"""CodeQL python anchor for venture-only pull requests (platform/security/codeql_scope.py).

A directory, not a file: CodeQL's python autobuild lists every `paths:` entry
with os.listdir, so a file entry crashed it with NotADirectoryError
(PR #20938, 2026-12-01). This module only gives the scoped database some code.
"""
ANCHOR = True
