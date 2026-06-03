import fs from 'fs/promises';
import path from 'path';

const IGNORE = new Set([
  'node_modules', '.git', '.next', 'dist', 'build', 'coverage',
  '.cache', '.turbo', '__pycache__', '.venv', 'venv', '.DS_Store',
]);

const KNOWN_STACKS = {
  'next.config.js': 'Next.js',
  'next.config.ts': 'Next.js',
  'nuxt.config.js': 'Nuxt.js',
  'vite.config.js': 'Vite',
  'vite.config.ts': 'Vite',
  'svelte.config.js': 'SvelteKit',
  'astro.config.mjs': 'Astro',
  'remix.config.js': 'Remix',
  'tailwind.config.js': 'Tailwind CSS',
  'tailwind.config.ts': 'Tailwind CSS',
  'prisma/schema.prisma': 'Prisma',
  'docker-compose.yml': 'Docker',
  'Dockerfile': 'Docker',
  '.github/workflows': 'GitHub Actions',
  'requirements.txt': 'Python',
  'setup.py': 'Python',
  'pyproject.toml': 'Python',
  'Cargo.toml': 'Rust',
  'go.mod': 'Go',
  'pom.xml': 'Java/Maven',
  'build.gradle': 'Java/Gradle',
};

async function exists(filePath) {
  try { await fs.access(filePath); return true; }
  catch { return false; }
}

async function readJSON(filePath) {
  try { return JSON.parse(await fs.readFile(filePath, 'utf-8')); }
  catch { return null; }
}

async function getFileTree(dir, depth = 0, maxDepth = 3) {
  if (depth > maxDepth) return [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const result = [];

  for (const entry of entries) {
    if (IGNORE.has(entry.name) || entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = entry.name;

    if (entry.isDirectory()) {
      const children = await getFileTree(fullPath, depth + 1, maxDepth);
      result.push({ name: relPath, type: 'dir', children });
    } else {
      result.push({ name: relPath, type: 'file' });
    }
  }

  return result.sort((a, b) => {
    if (a.type === b.type) return a.name.localeCompare(b.name);
    return a.type === 'dir' ? -1 : 1;
  });
}

async function detectStack(dir) {
  const detected = new Set();
  for (const [file, stack] of Object.entries(KNOWN_STACKS)) {
    if (await exists(path.join(dir, file))) detected.add(stack);
  }
  return [...detected];
}

async function getScripts(pkg) {
  if (!pkg?.scripts) return {};
  const important = ['dev', 'start', 'build', 'test', 'lint', 'preview'];
  const filtered = {};
  for (const key of important) {
    if (pkg.scripts[key]) filtered[key] = pkg.scripts[key];
  }
  return filtered;
}

async function getEnvVars(dir) {
  const examplePath = path.join(dir, '.env.example');
  const envExamplePath = path.join(dir, 'env.example');

  for (const p of [examplePath, envExamplePath]) {
    if (await exists(p)) {
      const content = await fs.readFile(p, 'utf-8');
      return content
        .split('\n')
        .filter(line => line.trim() && !line.startsWith('#'))
        .map(line => {
          const [key, ...rest] = line.split('=');
          return { key: key.trim(), example: rest.join('=').trim() || '' };
        });
    }
  }
  return [];
}

export async function scanRepo(dir) {
  const pkg = await readJSON(path.join(dir, 'package.json'));
  const pyproject = await readJSON(path.join(dir, 'pyproject.toml'));
  const fileTree = await getFileTree(dir);
  const stack = await detectStack(dir);
  const envVars = await getEnvVars(dir);
  const scripts = await getScripts(pkg);

  // Try to read existing description from README if present
  let existingReadme = null;
  if (await exists(path.join(dir, 'README.md'))) {
    existingReadme = await fs.readFile(path.join(dir, 'README.md'), 'utf-8');
  }

  // Detect package manager
  let packageManager = 'npm';
  if (await exists(path.join(dir, 'yarn.lock'))) packageManager = 'yarn';
  else if (await exists(path.join(dir, 'pnpm-lock.yaml'))) packageManager = 'pnpm';
  else if (await exists(path.join(dir, 'bun.lockb'))) packageManager = 'bun';

  // Count files by type
  const fileStats = countFileTypes(fileTree);

  return {
    name: pkg?.name || path.basename(dir),
    description: pkg?.description || '',
    version: pkg?.version || '1.0.0',
    license: pkg?.license || 'MIT',
    author: pkg?.author || '',
    homepage: pkg?.homepage || '',
    repository: pkg?.repository?.url || pkg?.repository || '',
    keywords: pkg?.keywords || [],
    scripts,
    dependencies: Object.keys(pkg?.dependencies || {}),
    devDependencies: Object.keys(pkg?.devDependencies || {}),
    stack,
    packageManager,
    envVars,
    fileTree,
    fileStats,
    existingReadme,
    isNode: !!pkg,
    isPython: !!(pyproject || (await exists(path.join(dir, 'requirements.txt')))),
  };
}

function countFileTypes(tree) {
  const counts = {};
  function walk(nodes) {
    for (const node of nodes) {
      if (node.type === 'file') {
        const ext = path.extname(node.name).toLowerCase() || 'no-ext';
        counts[ext] = (counts[ext] || 0) + 1;
      } else if (node.children) {
        walk(node.children);
      }
    }
  }
  walk(tree);
  return counts;
}
