# Clean-room overlap attestation

`tools/cleanroom-overlap.mjs` mechanically measures how much each local
tracked file that also exists at the identical path upstream still
resembles the upstream file at that path. It is a measuring instrument
for the S11 target in `docs/cleanroom-plan.md` §4 ("0 code paths with
content overlap"), not a proof of authorship.

The script is dependency-free (Node builtins only, plus the `git` and
`gh` CLIs). It never prints, writes, or otherwise exposes file content
— local or upstream. It reports paths, sizes, hashes, counts, and
similarities only.

## Reproduce

```sh
# Node 22, authenticated gh, inside a checkout of this repo:
node tools/cleanroom-overlap.mjs          # text report
node tools/cleanroom-overlap.mjs --json   # machine-readable report

# Pin the exact upstream tree snapshot the run measured:
gh api 'repos/TheRealSimon42/simon42-dashboard-strategy/git/trees/main?recursive=1' > /tmp/upstream-tree.json
node tools/cleanroom-overlap.mjs --tree /tmp/upstream-tree.json
```

Exit codes: `0` = pass, `1` = at least one non-allowlisted file above
the threshold, `2` = the run itself failed (bad arguments, `gh`
failure, unreadable or truncated tree). A `2` is never a pass.

`--tree` replaces the tree fetch with a local JSON file (a `gh` tree
response or a bare entry array). It pins the path/sha/size listing, but
similarity for non-identical files still needs upstream blob contents,
which are then fetched mechanically via `gh` — unless the JSON entries
carry `content`/`contentBase64`, in which case the run is fully
offline. Byte-identical detection never fetches a blob (see below).

## Method

1. Fetch the upstream tree once (`git/trees/main?recursive=1`): path,
   blob sha, and size per entry.
2. List local tracked files with `git ls-files -z`. A file is in the
   overlap set only if the identical path exists upstream.
3. Per overlapping path:
   - **Byte-identical**: the sha1 of the git blob header (the word
     "blob", a space, the byte length, a NUL byte) followed by the
     local bytes equals the upstream tree sha. No upstream content
     is fetched; similarity is 1 by construction.
   - **Otherwise**: fetch the upstream blob into memory only, normalise
     both sides to a *set* of sha1 hashes of trimmed lines longer than
     25 characters, and compute the Jaccard index
     `|local ∩ upstream| / |local ∪ upstream|`. Binary content (a NUL
     byte) yields an empty line set.
4. Report overlapping path count, byte-identical count, total local
   bytes in overlap, the share of `src/` bytes whose path overlaps,
   and every file above the 0.20 threshold, descending.

Additional exemptions can be added per run with a repeatable
`--allow` flag taking an exact path or a trailing `/**` prefix (for
example `--allow src/example.ts`); exemptions silence the gate but
never hide a file from the report.

### Built-in allowlist

Kept in one `ALLOWLIST` const in the script, each with its reason:

| Pattern | Why exempt |
|---|---|
| `LICENSE` | MIT licence text shared verbatim by design, not authored code |
| `.editorconfig` | Editor whitespace boilerplate |
| `.github/**` | GitHub templates/workflows platform boilerplate, not dashboard code |
| `package-lock.json` | npm-generated lockfile derived from `package.json` |

## What a pass means — and does not

A pass (exit 0) means: on that run, no non-allowlisted file at an
identical upstream path had a line-hash Jaccard similarity above 0.20.
That is a mechanical, identical-path-only measurement. It does **not**
prove independent authorship: reworded or restructured code, lines of
25 characters or fewer, code moved to a different path, and cross-path
similarity all escape this instrument. It is a tripwire with a stable,
reproducible number — not a legal argument.

A fail (exit 1) names the offending paths in the report table so each
one can be dealt with individually.

## Snapshot measured for this tool

Measured 2026-12-11 against the tracked tree at
`cleanroom/strategy-rewrite` `6c02dbe` (upstream
`TheRealSimon42/simon42-dashboard-strategy@main`, 230 tree entries):

```
Overlapping paths:      68
Byte-identical:         4
Local bytes in overlap: 948,608
src/ bytes in overlap:  634,381 / 1,206,630 (52.57%)
Violations (above threshold, not allowlisted): 14
Result: FAIL
```

The FAIL is the expected state of that tree, not a tool error: the
instrument exists so S11 can drive the violation count to zero and
prove it. Re-running the commands above on a later tree regenerates
the number.
