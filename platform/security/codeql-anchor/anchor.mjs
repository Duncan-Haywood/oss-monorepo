// Anchor for the CodeQL venture fast lane (platform/security/codeql_scope.py).
// A venture-only pull request's javascript-typescript analysis is limited to
// the touched venture folders plus this folder, so the scoped database always
// holds some code even when the venture has none (CodeQL fails a language it
// finds nothing to extract for). Keep it tiny and dependency-free.
export const codeqlAnchor = true;
