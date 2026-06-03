#!/usr/bin/env node

import { program } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import path from 'path';
import { generateReadme } from './generator.js';
import { scanRepo } from './scanner.js';

program
  .name('readme-gen')
  .description('Auto-generate a complete README.md by scanning your repo')
  .version('1.0.0')
  .argument('[directory]', 'Target repo directory', '.')
  .option('-o, --output <file>', 'Output file path', 'README.md')
  .option('--dry-run', 'Print to stdout instead of writing file')
  .option('--no-badges', 'Skip badge generation')
  .option('--ai', 'Enhance with Claude AI (requires ANTHROPIC_API_KEY)')
  .action(async (directory, options) => {
    const targetDir = path.resolve(directory);

    console.log(chalk.bold('\n📄 readme-gen\n'));
    console.log(chalk.dim(`Scanning: ${targetDir}\n`));

    // Step 1: Scan
    const scanSpinner = ora('Scanning repo structure...').start();
    let repoData;
    try {
      repoData = await scanRepo(targetDir);
      scanSpinner.succeed(chalk.green('Repo scanned'));
    } catch (err) {
      scanSpinner.fail(chalk.red('Scan failed: ' + err.message));
      process.exit(1);
    }

    // Step 2: Generate
    const genSpinner = ora('Generating README...').start();
    let content;
    try {
      content = await generateReadme(repoData, {
        badges: options.badges,
        useAI: options.ai,
        apiKey: process.env.ANTHROPIC_API_KEY,
      });
      genSpinner.succeed(chalk.green('README generated'));
    } catch (err) {
      genSpinner.fail(chalk.red('Generation failed: ' + err.message));
      process.exit(1);
    }

    // Step 3: Output
    if (options.dryRun) {
      console.log('\n' + chalk.dim('─'.repeat(60)) + '\n');
      console.log(content);
      console.log('\n' + chalk.dim('─'.repeat(60)));
      console.log(chalk.dim('\n[dry-run] Nothing was written.'));
    } else {
      const { writeFile } = await import('fs/promises');
      const outputPath = path.resolve(directory, options.output);
      await writeFile(outputPath, content, 'utf-8');
      console.log(chalk.bold.green(`\n✅ Written to: ${options.output}\n`));
    }
  });

program.parse();
