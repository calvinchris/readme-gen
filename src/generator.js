/**
 * generator.js — Builds the README.md content from scanned repo data.
 * Two modes:
 *   1. Rule-based (default): templates + heuristics, no API needed
 *   2. AI-enhanced (--ai flag): uses Claude to write better descriptions/usage
 */

// ─── Badges ──────────────────────────────────────────────────────────────────

function buildBadges(data) {
  const badges = [];
  const repoSlug = extractGitHubSlug(data.repository);

  if (repoSlug) {
    badges.push(`[![CI](https://github.com/${repoSlug}/actions/workflows/ci.yml/badge.svg)](https://github.com/${repoSlug}/actions)`);
    badges.push(`[![License](https://img.shields.io/github/license/${repoSlug})](LICENSE)`);
    badges.push(`[![Issues](https://img.shields.io/github/issues/${repoSlug})](https://github.com/${repoSlug}/issues)`);
  }

  if (data.isNode && data.name) {
    badges.push(`[![npm version](https://img.shields.io/npm/v/${data.name})](https://www.npmjs.com/package/${data.name})`);
    badges.push(`[![npm downloads](https://img.shields.io/npm/dm/${data.name})](https://www.npmjs.com/package/${data.name})`);
  }

  if (data.license) {
    badges.push(`![License](https://img.shields.io/badge/license-${encodeURIComponent(data.license)}-blue)`);
  }

  return badges.join(' ') + (badges.length ? '\n' : '');
}

function extractGitHubSlug(repo) {
  if (!repo) return null;
  const match = repo.match(/github\.com[/:]([^/]+\/[^/.]+)/);
  return match ? match[1] : null;
}

// ─── File Tree Renderer ───────────────────────────────────────────────────────

function renderFileTree(nodes, prefix = '', maxItems = 8) {
  const lines = [];
  const visible = nodes.slice(0, maxItems);

  visible.forEach((node, i) => {
    const isLast = i === visible.length - 1 && nodes.length <= maxItems;
    const connector = isLast ? '└── ' : '├── ';
    const icon = node.type === 'dir' ? '📁 ' : '';
    lines.push(`${prefix}${connector}${icon}${node.name}`);

    if (node.type === 'dir' && node.children?.length) {
      const childPrefix = prefix + (isLast ? '    ' : '│   ');
      lines.push(...renderFileTree(node.children, childPrefix, 5));
    }
  });

  if (nodes.length > maxItems) {
    lines.push(`${prefix}└── ... (${nodes.length - maxItems} more)`);
  }

  return lines;
}

// ─── Section Builders ────────────────────────────────────────────────────────

function buildInstallSection(data) {
  const pm = data.packageManager;
  const installCmd = pm === 'yarn' ? `yarn` : pm === 'pnpm' ? `pnpm install` : pm === 'bun' ? `bun install` : `npm install`;

  const lines = ['## 🚀 Getting Started', ''];

  // Prerequisites
  const prereqs = [];
  if (data.isNode) prereqs.push('- Node.js >= 18');
  if (data.isPython) prereqs.push('- Python >= 3.9');
  if (data.stack.includes('Docker')) prereqs.push('- Docker & Docker Compose');

  if (prereqs.length) {
    lines.push('### Prerequisites', '', ...prereqs, '');
  }

  lines.push('### Installation', '', '```bash');
  lines.push(`# Clone the repo`);
  lines.push(`git clone ${data.repository || 'https://github.com/your-username/' + data.name}`);
  lines.push(`cd ${data.name}`, '');
  lines.push(`# Install dependencies`);
  lines.push(installCmd);
  lines.push('```', '');

  // .env setup
  if (data.envVars.length) {
    lines.push('### Environment Variables', '', '```bash');
    lines.push('cp .env.example .env');
    lines.push('```', '');
    lines.push('Update `.env` with your values:', '');
    lines.push('| Variable | Description | Example |');
    lines.push('|----------|-------------|---------|');
    data.envVars.forEach(({ key, example }) => {
      lines.push(`| \`${key}\` | TODO: describe this | \`${example}\` |`);
    });
    lines.push('');
  }

  return lines.join('\n');
}

function buildUsageSection(data) {
  const pm = data.packageManager;
  const run = pm === 'yarn' ? 'yarn' : pm === 'pnpm' ? 'pnpm' : pm === 'bun' ? 'bun' : 'npm run';
  const lines = ['## 💻 Usage', ''];

  if (Object.keys(data.scripts).length) {
    lines.push('```bash');
    for (const [key, cmd] of Object.entries(data.scripts)) {
      const label = {
        dev: '# Start development server',
        start: '# Start production server',
        build: '# Build for production',
        test: '# Run tests',
        lint: '# Lint code',
        preview: '# Preview production build',
      }[key] || `# ${key}`;
      lines.push(label);
      lines.push(key === 'start' && !data.scripts.dev ? `node .` : `${run} ${key}`);
      lines.push('');
    }
    lines.push('```');
  } else {
    lines.push('```bash', `node .`, '```');
  }

  lines.push('');
  return lines.join('\n');
}

function buildStackSection(data) {
  if (!data.stack.length && !data.dependencies.length) return '';

  const lines = ['## 🛠️ Tech Stack', ''];

  if (data.stack.length) {
    data.stack.forEach(s => lines.push(`- **${s}**`));
  }

  // Key dependencies
  const notablePackages = [
    'react', 'vue', 'svelte', 'angular', 'express', 'fastify', 'hono',
    'prisma', 'drizzle-orm', 'mongoose', 'typeorm',
    'trpc', 'graphql', 'apollo-server',
    'zod', 'typescript', 'vitest', 'jest', 'playwright',
  ];

  const notable = data.dependencies
    .filter(d => notablePackages.includes(d))
    .slice(0, 8);

  if (notable.length) {
    notable.forEach(d => {
      if (!data.stack.some(s => s.toLowerCase().includes(d.toLowerCase()))) {
        lines.push(`- **${d.charAt(0).toUpperCase() + d.slice(1)}**`);
      }
    });
  }

  lines.push('');
  return lines.join('\n');
}

function buildStructureSection(data) {
  const lines = ['## 📁 Project Structure', '', '```', `${data.name}/`];
  lines.push(...renderFileTree(data.fileTree));
  lines.push('```', '');
  return lines.join('\n');
}

function buildContributingSection() {
  return `## 🤝 Contributing

Contributions are welcome! Here's how:

1. Fork the project
2. Create your feature branch (\`git checkout -b feature/amazing-feature\`)
3. Commit your changes (\`git commit -m 'Add amazing feature'\`)
4. Push to the branch (\`git push origin feature/amazing-feature\`)
5. Open a Pull Request

Please make sure to update tests as appropriate.

`;
}

function buildLicenseSection(data) {
  return `## 📄 License

Distributed under the ${data.license} License. See \`LICENSE\` for more information.

`;
}

// ─── AI Enhancement ──────────────────────────────────────────────────────────

async function enhanceWithAI(data, apiKey) {
  const prompt = `You are a technical writer. Given this repo data, write:
1. A compelling one-paragraph project description (2-3 sentences, developer-focused)
2. A concrete usage/quickstart code example showing the most important feature

Repo name: ${data.name}
Description hint: ${data.description || 'none'}
Tech stack: ${data.stack.join(', ') || 'unknown'}
Main dependencies: ${data.dependencies.slice(0, 10).join(', ')}
Available scripts: ${Object.keys(data.scripts).join(', ')}
File structure root: ${data.fileTree.map(f => f.name).join(', ')}

Reply ONLY as JSON: { "description": "...", "usage": "..." }`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 600,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) throw new Error(`AI API error: ${res.status}`);
  const json = await res.json();
  const text = json.content[0].text.replace(/```json|```/g, '').trim();
  return JSON.parse(text);
}

// ─── Main Export ─────────────────────────────────────────────────────────────

export async function generateReadme(data, options = {}) {
  let aiData = null;

  if (options.useAI && options.apiKey) {
    try {
      aiData = await enhanceWithAI(data, options.apiKey);
    } catch (e) {
      console.warn('⚠️  AI enhancement failed, falling back to template mode:', e.message);
    }
  }

  const description = aiData?.description || data.description || '> TODO: Add a description for this project.';

  const sections = [
    // Header
    `# ${data.name}\n`,
    options.badges !== false ? buildBadges(data) : '',
    `${description}\n`,

    // Features placeholder
    `## ✨ Features\n`,
    `- 🚀 Feature one — TODO\n`,
    `- 🎯 Feature two — TODO\n`,
    `- ⚡ Feature three — TODO\n`,
    '',

    // Getting started
    buildInstallSection(data),

    // Usage
    aiData?.usage
      ? `## 💻 Usage\n\n\`\`\`js\n${aiData.usage}\n\`\`\`\n\n`
      : buildUsageSection(data),

    // Stack
    buildStackSection(data),

    // Structure
    buildStructureSection(data),

    // Contributing
    buildContributingSection(),

    // License
    buildLicenseSection(data),

    // Footer
    `---\n\nMade with ❤️ by [${data.author || 'Your Name'}](${data.homepage || '#'}) · Generated by [readme-gen](https://github.com/your-username/readme-gen)\n`,
  ];

  return sections.join('');
}
