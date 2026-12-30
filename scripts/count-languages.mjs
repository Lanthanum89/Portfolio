// Counts non-blank lines of code per language across all public, non-fork, non-archived
// repos and writes src/data/languages.json. Runs on every deploy and weekly.
//
//   node scripts/count-languages.mjs                 list repos through the GitHub API
//   REPOS=closedown,cgm-glance node scripts/...      count only the named repos
import { execFile } from 'node:child_process';
import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const OWNER = 'Lanthanum89';
const EXCLUDED_REPOS = new Set([OWNER]);
const OUTPUT = new URL('../src/data/languages.json', import.meta.url);
const CONCURRENCY = 6;

const EXTENSIONS = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.cs': 'C#',
  '.kt': 'Kotlin',
  '.gd': 'GDScript',
  '.sql': 'SQL',
  '.ps1': 'PowerShell',
  '.java': 'Java',
  '.lua': 'Lua',
  '.astro': 'Astro',
};

// Third-party or generated code. "addons" is where Godot plugins live.
const SKIPPED =
  /(^|\/)(node_modules|vendor|dist|build|addons|bin|obj|\.venv|venv|site-packages|docs\/assets)\/|\.min\.|\.d\.ts$|\.designer\.cs$|\.g\.cs$/i;

const countLines = (text) => text.split(/\r?\n/).filter((line) => line.trim()).length;

async function listRepos() {
  if (process.env.REPOS) return process.env.REPOS.split(',').filter(Boolean);
  const headers = { accept: 'application/vnd.github+json', 'user-agent': OWNER };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const names = [];
  for (let page = 1; ; page += 1) {
    const url = `https://api.github.com/users/${OWNER}/repos?type=owner&per_page=100&page=${page}`;
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`Listing repos failed: HTTP ${response.status}`);
    const repos = await response.json();
    names.push(
      ...repos
        .filter((repo) => !repo.private && !repo.fork && !repo.archived && repo.size > 0)
        .map((repo) => repo.name)
        .filter((name) => !EXCLUDED_REPOS.has(name))
    );
    if (repos.length < 100) return names;
  }
}

function countFile(extension, text) {
  if (EXTENSIONS[extension]) return [EXTENSIONS[extension], countLines(text)];
  if (extension === '.ipynb') {
    try {
      const code = JSON.parse(text).cells.filter((cell) => cell.cell_type === 'code');
      return ['Python', code.reduce((sum, cell) => sum + countLines([cell.source].flat().join('')), 0)];
    } catch {
      return null;
    }
  }
  if (extension === '.html') {
    const inline = [...text.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)];
    return ['JavaScript', inline.reduce((sum, match) => sum + countLines(match[1]), 0)];
  }
  return null;
}

async function countRepo(name, root) {
  const directory = join(root, name);
  await run('git', ['clone', '-q', '--depth', '1', `https://github.com/${OWNER}/${name}.git`, directory]);
  const { stdout } = await run('git', ['-C', directory, 'ls-files', '-z'], { maxBuffer: 64 * 1024 * 1024 });

  const counts = {};
  for (const file of stdout.split('\0')) {
    if (!file || SKIPPED.test(file)) continue;
    const extension = extname(file).toLowerCase();
    if (!EXTENSIONS[extension] && extension !== '.ipynb' && extension !== '.html') continue;
    const path = join(directory, file);
    if (!(await lstat(path)).isFile()) continue;
    const result = countFile(extension, await readFile(path, 'utf8'));
    if (result && result[1] > 0) counts[result[0]] = (counts[result[0]] ?? 0) + result[1];
  }
  await rm(directory, { recursive: true, force: true });
  return { name, counts };
}

const root = await mkdtemp(join(tmpdir(), 'languages-'));
try {
  const queue = await listRepos();
  const results = [];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) results.push(await countRepo(name, root));
    })
  );

  const languages = new Map();
  let repoCount = 0;
  for (const { name, counts } of results) {
    const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (ranked.length === 0) continue;
    repoCount += 1;
    ranked.forEach(([language, lines], index) => {
      const entry = languages.get(language) ?? { name: language, lines: 0, mainIn: 0, repos: [] };
      entry.lines += lines;
      if (index === 0) entry.mainIn += 1;
      entry.repos.push({ name, lines, main: index === 0 });
      languages.set(language, entry);
    });
  }
  if (repoCount === 0) throw new Error('No code found, keeping the existing data');

  const data = {
    updated: new Date().toISOString().slice(0, 10),
    repoCount,
    languages: [...languages.values()]
      .sort((a, b) => b.lines - a.lines)
      .map((entry) => ({ ...entry, repos: entry.repos.sort((a, b) => b.lines - a.lines) })),
  };
  await writeFile(OUTPUT, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`${repoCount} repos: ${data.languages.map((l) => `${l.name} ${l.lines}/${l.mainIn}`).join(', ')}`);
} finally {
  await rm(root, { recursive: true, force: true });
}
