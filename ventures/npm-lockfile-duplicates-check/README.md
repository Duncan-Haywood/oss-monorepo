# npm Lockfile Duplicates Check

A free tool that reads an npm `package-lock.json` and lists every package installed
at more than one version, the package each copy is nested under (`(root)` means hoisted to
the top of `node_modules`, not necessarily required by your own `package.json`), and the likely fix. **Same-major**
copies (2.0.0 and 2.1.3) come first because `npm dedupe` can usually collapse them;
**cross-major** copies (3.9.0 and 4.3.4) follow with an `overrides` suggestion.

**Live tool:** https://marisstella.app/npm-lockfile-duplicates-check/

[`index.html`](index.html) runs it in a browser: paste the lockfile, read the table.
Nothing is uploaded and the page makes no network requests.
[`duplicate-packages-npm-guide.html`](duplicate-packages-npm-guide.html) is a checklist.

## CLI / CI gate

```
node dupes-check.mjs                          # ./package-lock.json
node dupes-check.mjs --max 25                 # exit 1 if more than 25 packages are duplicated
node dupes-check.mjs --max-same-major 0       # exit 1 if npm dedupe would still remove something
node dupes-check.mjs --ignore react --no-dev --json
```

Exit 2 means the file could not be read or parsed, or a `--max` value is not a whole number. Node 18+, no dependencies; the
only file it reads is the lockfile you name.

## Limits

A lockfile records versions, not sizes, so this counts copies and does not measure
bytes. The "via" column is where a copy sits in the tree: a nested copy names the dependant
that needed a different version, but a hoisted copy shows `(root)` whichever packages use it
(`npm explain <name>` lists them). "Same-major" follows caret ranges, so 0.1.x and 0.2.x
count as different majors. Optional platform-specific packages (for example one binary per
OS) are counted whether or not your machine installs them. Some duplicates are harmless. Review the list; it is not a finding that
anything is broken. No warranty.

## Tests

```
node --test
```

FSL-1.1-MIT licensed. Support is optional: <https://github.com/sponsors/Duncan-Haywood>.
