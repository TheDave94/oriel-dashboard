#!/usr/bin/env node
// ====================================================================
// Clean-room overlap attestation
// ====================================================================
// Mechanical measurement only: how much does each local tracked file
// that also exists at the identical path upstream still resemble the
// upstream file at that path?
//
// Method (per overlapping path):
//   - byte-identical? compare the upstream tree entry's git blob sha
//     against the sha1 of `blob <len>\0` + local bytes. Identical
//     files need no upstream content fetch at all, and their line-set
//     similarity is 1 by construction.
//   - otherwise fetch the upstream blob mechanically (gh api, in
//     memory only), normalise both sides to a SET of sha1 hashes of
//     trimmed lines longer than 25 chars, and report the Jaccard
//     index |A ∩ B| / |A ∪ B| of the two sets.
//
// Nothing here prints, writes, or otherwise exposes file content —
// local or upstream. Paths, sizes, hashes, counts and similarities
// only. Fetching a blob into this process's memory and hashing its
// lines is the whole point of the attestation; the content itself
// never reaches stdout, stderr, or disk.
//
// Exit codes: 0 = no non-allowlisted file above the threshold,
// 1 = at least one non-allowlisted file above it, 2 = the run itself
// could not be completed (bad args, gh failure, unreadable tree) —
// a 2 is never a pass.
// ====================================================================

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const UPSTREAM_REPO = 'TheRealSimon42/simon42-dashboard-strategy';
const UPSTREAM_REF = 'main';
const THRESHOLD = 0.2;
const MIN_LINE_CHARS = 25; // lines must be longer than this, after trimming

// Files exempt from the exit-1 rule, even when their similarity is
// above the threshold. They still appear in the report — exemption
// silences the gate, not the measurement. One entry per exemption,
// with the reason it is not Oriel-authored code:
//   LICENSE          — the MIT licence text itself; shared verbatim by
//                      design (both repos are MIT), not authored code.
//   .editorconfig    — editor whitespace settings; boilerplate, and
//                      near-identical by necessity across repos.
//   .github/**       — GitHub templates and workflow boilerplate
//                      (issue/PR templates, dependabot, stale-bot);
//                      platform scaffolding, not dashboard code.
//   package-lock.json — npm-generated lockfile; its content is derived
//                      from package.json by npm, not authored prose.
const ALLOWLIST = [
  { pattern: 'LICENSE', reason: 'MIT licence text shared verbatim by design, not authored code' },
  { pattern: '.editorconfig', reason: 'editor whitespace boilerplate' },
  { pattern: '.github/**', reason: 'GitHub templates/workflows platform boilerplate, not dashboard code' },
  { pattern: 'package-lock.json', reason: 'npm-generated lockfile derived from package.json' },
];

const USAGE = `Usage: node tools/cleanroom-overlap.mjs [--tree <file>] [--allow <pattern>] [--json]

  --tree <file>   load the upstream tree JSON from <file> instead of fetching
                  it with gh (gh-api response shape, or a bare array of
                  entries). Entries may carry content/contentBase64 to run
                  fully offline; without it, blobs are still fetched via gh.
  --allow <pat>   add an exemption pattern (repeatable; additive to the
                  built-in allowlist above). Patterns are exact paths or
                  end in /** for a directory prefix.
  --json          machine-readable JSON report instead of text.
  -h, --help      this help.

Threshold: similarity > ${THRESHOLD} fails (exit 1) unless the path is
allowlisted. Exit 0 = pass, 2 = the run itself failed.`;

function parseArgs(argv) {
  const opts = { treeFile: null, extraAllow: [], json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') {
      opts.json = true;
    } else if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--tree') {
      const value = argv[++i];
      if (!value) throw new Error('--tree requires a file path argument');
      opts.treeFile = value;
    } else if (arg.startsWith('--tree=')) {
      opts.treeFile = arg.slice('--tree='.length);
    } else if (arg === '--allow') {
      const value = argv[++i];
      if (!value) throw new Error('--allow requires a pattern argument');
      opts.extraAllow.push(value);
    } else if (arg.startsWith('--allow=')) {
      opts.extraAllow.push(arg.slice('--allow='.length));
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return opts;
}

// Allowlist matching, deliberately small: exact path, or a trailing
// /** meaning "anything under this directory prefix".
function matchesPattern(filePath, pattern) {
  if (pattern.endsWith('/**')) {
    return filePath.startsWith(pattern.slice(0, -3) + '/');
  }
  return filePath === pattern;
}

function allowingEntry(filePath, extraAllow) {
  for (const entry of ALLOWLIST) {
    if (matchesPattern(filePath, entry.pattern)) return entry;
  }
  if (extraAllow.includes(filePath)) return { pattern: filePath, reason: 'added via --allow' };
  for (const pattern of extraAllow) {
    if (matchesPattern(filePath, pattern)) return { pattern, reason: 'added via --allow' };
  }
  return null;
}

function ghApiJson(apiPath) {
  let out;
  try {
    out = execFileSync('gh', ['api', apiPath], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e) {
    const detail = e.stderr ? String(e.stderr).trim() : e.message;
    throw new Error(`gh api ${apiPath} failed: ${detail}`);
  }
  try {
    return JSON.parse(out);
  } catch {
    throw new Error(`gh api ${apiPath} returned non-JSON output`);
  }
}

// Normalise a tree payload (gh response object or bare entry array)
// into a Map of path -> { sha, size, content?, encoding?, contentBase64? }.
// Directory entries are dropped; only blobs are files.
function treeMapFrom(payload, sourceLabel) {
  const entries = Array.isArray(payload) ? payload : payload?.tree;
  if (!Array.isArray(entries)) {
    throw new Error(`${sourceLabel}: expected a gh tree response ({tree:[...]}) or a bare entry array`);
  }
  if (!Array.isArray(payload) && payload.truncated) {
    throw new Error(`${sourceLabel}: upstream tree was truncated by the API; refusing to attest on a partial listing`);
  }
  const map = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.path !== 'string') continue;
    if (entry.type !== undefined && entry.type !== 'blob') continue;
    map.set(entry.path, entry);
  }
  return map;
}

function fetchUpstreamTree() {
  const payload = ghApiJson(`repos/${UPSTREAM_REPO}/git/trees/${UPSTREAM_REF}?recursive=1`);
  return { map: treeMapFrom(payload, 'gh api tree'), source: 'gh api' };
}

function loadUpstreamTreeFile(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    throw new Error(`cannot read --tree file ${file}: ${e.message}`);
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`--tree file ${file} is not valid JSON`);
  }
  return { map: treeMapFrom(payload, `--tree ${file}`), source: `--tree ${file}` };
}

// Upstream bytes for one overlapping, non-identical path. Prefers
// content already carried by a --tree entry (content as text, or
// contentBase64); otherwise fetches the blob by sha via gh. The
// bytes live only in this process's memory.
function upstreamBytes(entry) {
  if (typeof entry.contentBase64 === 'string') {
    return Buffer.from(entry.contentBase64, 'base64');
  }
  if (typeof entry.content === 'string') {
    return entry.encoding === 'base64'
      ? Buffer.from(entry.content, 'base64')
      : Buffer.from(entry.content, 'utf8');
  }
  if (!entry.sha) {
    throw new Error(`upstream entry ${entry.path} has neither content nor a blob sha to fetch`);
  }
  const blob = ghApiJson(`repos/${UPSTREAM_REPO}/git/blobs/${entry.sha}`);
  if (typeof blob.content !== 'string') {
    throw new Error(`gh api blob fetch for ${entry.path} returned no content`);
  }
  const bytes = Buffer.from(blob.content.replace(/\s+/g, ''), 'base64');
  if (typeof blob.size === 'number' && blob.size !== bytes.length) {
    throw new Error(`blob size mismatch for ${entry.path}: tree/api size ${blob.size}, decoded ${bytes.length}`);
  }
  return bytes;
}

// The git blob sha of a buffer: sha1("blob <len>\0" + bytes). This is
// exactly the sha the upstream tree carries for a blob.
function gitBlobSha(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

// Set of sha1 hashes of trimmed lines longer than MIN_LINE_CHARS.
// Binary content (contains a NUL byte) has no meaningful lines and
// yields an empty set.
function lineHashSet(bytes) {
  const hashes = new Set();
  if (bytes.includes(0)) return hashes;
  for (const rawLine of bytes.toString('utf8').split('\n')) {
    const line = rawLine.trim();
    if (line.length > MIN_LINE_CHARS) {
      hashes.add(createHash('sha1').update(line).digest('hex'));
    }
  }
  return hashes;
}

function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  let intersection = 0;
  for (const h of smaller) if (larger.has(h)) intersection++;
  return intersection / (a.size + b.size - intersection);
}

function listTrackedFiles(root) {
  let out;
  try {
    out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  } catch (e) {
    const detail = e.stderr ? String(e.stderr).trim() : e.message;
    throw new Error(`git ls-files failed in ${root}: ${detail}`);
  }
  return out.split('\0').filter(Boolean);
}

function fmt(n) {
  return n.toLocaleString('en-US');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const root = process.cwd();
  const { map: upstream, source: treeSource } = opts.treeFile
    ? loadUpstreamTreeFile(opts.treeFile)
    : fetchUpstreamTree();

  const tracked = listTrackedFiles(root);

  let srcBytesTotal = 0;
  for (const file of tracked) {
    if (file.startsWith('src/')) {
      srcBytesTotal += statSync(path.join(root, file)).size;
    }
  }

  const records = [];
  let srcBytesInOverlap = 0;

  for (const file of tracked) {
    const entry = upstream.get(file);
    if (!entry) continue;

    const localBytesBuf = readFileSync(path.join(root, file));
    const localBytes = localBytesBuf.length;
    if (file.startsWith('src/')) srcBytesInOverlap += localBytes;

    const byteIdentical = typeof entry.sha === 'string' && gitBlobSha(localBytesBuf) === entry.sha;

    let similarity;
    let upstreamSize;
    if (byteIdentical) {
      // Identical bytes => identical line sets. No blob fetch needed.
      similarity = 1;
      upstreamSize = typeof entry.size === 'number' ? entry.size : localBytes;
    } else {
      const upBuf = upstreamBytes(entry);
      upstreamSize = upBuf.length;
      similarity = jaccard(lineHashSet(localBytesBuf), lineHashSet(upBuf));
    }

    const allowed = allowingEntry(file, opts.extraAllow);
    records.push({
      path: file,
      similarity,
      localBytes,
      upstreamBytes: upstreamSize,
      byteIdentical,
      allowed: allowed ? allowed.pattern : null,
      allowReason: allowed ? allowed.reason : null,
    });
  }

  records.sort(
    (x, y) => y.similarity - x.similarity || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0),
  );

  const above = records.filter((r) => r.similarity > THRESHOLD);
  const violations = above.filter((r) => !r.allowed);
  const pass = violations.length === 0;

  const summary = {
    overlappingPaths: records.length,
    byteIdentical: records.filter((r) => r.byteIdentical).length,
    localBytesInOverlap: records.reduce((sum, r) => sum + r.localBytes, 0),
    srcBytesTotal,
    srcBytesInOverlap,
    srcOverlapPercent: srcBytesTotal > 0 ? (srcBytesInOverlap / srcBytesTotal) * 100 : 0,
  };

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          tool: 'cleanroom-overlap',
          upstream: { repo: UPSTREAM_REPO, ref: UPSTREAM_REF, treeSource, treeEntries: upstream.size },
          threshold: THRESHOLD,
          allowlist: [
            ...ALLOWLIST,
            ...opts.extraAllow.map((pattern) => ({ pattern, reason: 'added via --allow' })),
          ],
          summary,
          files: records.map((r) => ({
            path: r.path,
            similarity: r.similarity,
            localBytes: r.localBytes,
            upstreamBytes: r.upstreamBytes,
            byteIdentical: r.byteIdentical,
            allowed: r.allowed,
          })),
          violations: violations.map((r) => r.path),
          pass,
        },
        null,
        2,
      ),
    );
  } else {
    console.log('Clean-room overlap attestation');
    console.log(`Upstream: ${UPSTREAM_REPO}@${UPSTREAM_REF} (tree via ${treeSource}; ${fmt(upstream.size)} entries)`);
    console.log(`Threshold: similarity > ${THRESHOLD} fails unless allowlisted`);
    console.log('');
    console.log(`Overlapping paths:      ${fmt(summary.overlappingPaths)}`);
    console.log(`Byte-identical:         ${fmt(summary.byteIdentical)}`);
    console.log(`Local bytes in overlap: ${fmt(summary.localBytesInOverlap)}`);
    console.log(
      `src/ bytes in overlap:  ${fmt(summary.srcBytesInOverlap)} / ${fmt(summary.srcBytesTotal)} (${summary.srcOverlapPercent.toFixed(2)}%)`,
    );
    console.log('');
    console.log(`Files above ${THRESHOLD} similarity (descending):`);
    if (above.length === 0) {
      console.log('  (none)');
    } else {
      for (const r of above) {
        const tags = [
          r.byteIdentical ? 'byte-identical' : null,
          r.allowed ? `allowed: ${r.allowed}` : null,
        ]
          .filter(Boolean)
          .join('; ');
        console.log(`  ${r.similarity.toFixed(4)}  ${r.path}${tags ? `  [${tags}]` : ''}`);
      }
    }
    console.log('');
    console.log(`Violations (above threshold, not allowlisted): ${violations.length}`);
    console.log(`Result: ${pass ? 'PASS' : 'FAIL'}`);
  }

  if (!pass) process.exitCode = 1;
}

try {
  main();
} catch (e) {
  console.error(`[cleanroom-overlap] error: ${e.message}`);
  process.exit(2);
}
