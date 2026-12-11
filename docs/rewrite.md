# The 4.31 rewrite: what changed, what didn't, and why

This page exists because "we rewrote it" is not an answer a user can act on. It states
why the rewrite happened, what you will notice, what stays identical, and how to check
the central claim yourself.

## Why it happened

Oriel began as a fork of
[simon42-dashboard-strategy](https://github.com/TheRealSimon42/simon42-dashboard-strategy),
which is licensed **CC BY-NC-SA 4.0** — ShareAlike and NonCommercial. That licence
travels with the code: a fork keeps it, and a derivative work cannot be relicensed
without the original authors' agreement.

Oriel's repository declared MIT, which was not true while it contained that inherited
code. HACS declined the default listing on exactly that basis: the inherited code was
still CC BY-NC-SA, whatever the LICENSE file said.

There were only two honest ways out. Revert to CC BY-NC-SA and lose the MIT claim, or
replace the inherited implementation with code written independently of it. This project
took the second route, so the MIT licence describes something real.

Nothing here is a judgement about upstream. simon42 remains the focused, opinionated
auto-dashboard; Oriel is the configurable one, and the auto-generation idea is upstream's.

## What changed

**The implementation.** Every file the two repositories had at identical paths was
rewritten from scratch — 47 code files across types, utilities, the registry, section
builders, view strategies, cards, the editor, and both translation files. Work happened
in a clean room: the rewrite was derived from this repository's own call sites, its
tests, Home Assistant's public API and documentation, and a recorded behavioural
oracle — never from upstream's source.

**Translations were re-authored.** Every English and German string was written fresh.
Keys are unchanged; wording is not. Two visible consequences: the dashboard title is now
"Oriel dashboard", and section keys derived from headings changed once, so previously
learned section heights reset a single time.

**The Home Assistant floor is 2026.12.** The rewrite targets the current strategy API and
drops compatibility branches for older releases rather than porting them. Older versions
may work by accident; they are not supported and not tested.

**Legacy configuration was removed.** The migration registry (`migrations.ts`) and the
deprecated key aliases are gone. A config written for 4.30 that used a legacy spelling
may need one edit; the current spellings are in the editor and in
[README](../README.md#configuration).

## What did not change

**The feature set.** Every feature that existed before the rewrite still exists: the
auto-generated overview, room views, the domain views (lights, covers, security,
batteries, climate, camera, humidity, maintenance), the summaries block, the editor with
all its tabs, the extension API, the HACS-plugin detection, and the custom cards.

**The configuration surface, except what is listed above.** Keys, defaults and behaviour
of the documented options are the same.

**The rendered output.** For a config expressed in the current schema, the generated
dashboard is byte-identical to what 4.30 produced. That is not an impression — it is
asserted on every test run against a corpus recorded from 4.30 before any rewrite began:
3 dashboards × 12 artefacts, compared byte for byte.

**The licence text.** MIT, unchanged.

## How to check the central claim

```bash
node tools/cleanroom-overlap.mjs
```

It fetches upstream's file tree, compares every file this repository shares a path with,
and prints the line-level similarity per file. It exits non-zero if any file outside a
short, reasoned allowlist exceeds 0.20. The allowlist is limited to content that cannot
be expressed differently: the MIT licence text, the generated lockfile, `package.json`
and `.prettierrc` (whose key names belong to npm and Prettier), Actions YAML, and the
issue-dialog config. Prose is never exempt.

Prose is worth stating twice: the issue templates, README, `info.md` and `CLAUDE.md` were
rewritten like code, because text a person writes is authored expression even when it
describes standardised software.

[docs/attestation.md](attestation.md) documents the method and its limits: similarity is
evidence, not a verdict. Two files can be similar because both follow Home Assistant's
API; two can be dissimilar while one contains a copied function. That is why the rewrite
was reviewed commit by commit as well as measured.

## What "byte-identical" does not cover

Two things are outside the corpus because they cannot be expressed in generated config:

- **Card rendering in a browser.** The corpus compares configuration, not pixels. The
  browser suite against a disposable Home Assistant covers rendering, and it passed
  unchanged after the rewrite.
- **Regeneration timing.** Whether a dashboard refreshes when a label changes is not
  visible in `generate()` output, so the corpus cannot see it. Audit items of this class
  were fixed separately and are listed in [docs/audit-2026-12.md](audit-2026-12.md).

## Where the rest lives

- [docs/cleanroom-plan.md](cleanroom-plan.md) — the slice plan, the decisions taken, and
  the clean-slate ruling.
- [docs/rewrite-decisions.md](rewrite-decisions.md) — the parity-versus-delta rule, and
  the one deliberate behaviour change (D1, the translation re-authoring) with its costs.
- [docs/attestation.md](attestation.md) — how the overlap number is produced.
- [docs/audit-2026-12.md](audit-2026-12.md) — the review of what should improve next,
  measured against Home Assistant 2026.12.
