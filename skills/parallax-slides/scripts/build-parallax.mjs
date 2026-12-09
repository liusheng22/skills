#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const templates = new URL('../templates/', import.meta.url);
const modules = ['world-v5.js', 'spatial-v5.js', 'audio-v5.js', 'runtime-v5.js'];

async function build() {
  const [authorPath, destPath] = process.argv.slice(2);
  if (!authorPath || !destPath || process.argv.length !== 4) {
    throw new Error('Usage: node scripts/build-parallax.mjs <author.html> <output.html>');
  }
  const authorFile = resolve(authorPath);
  const destination = resolve(destPath);
  if (authorFile === destination) throw new Error('The author file and output path must differ.');
  const [starter, author, ...sources] = await Promise.all([
    readFile(new URL('starter-v5.html', templates), 'utf8'),
    readFile(authorFile, 'utf8'),
    ...modules.map(file => readFile(new URL(file, templates), 'utf8'))
  ]);
  const tag = author.match(/<script\b(?=[^>]*\bid=["']parallax-contract["'])(?=[^>]*\btype=["']application\/json["'])[^>]*>([\s\S]*?)<\/script>/i);
  if (!tag) throw new Error('Missing parallax-contract JSON script in the author fragment.');
  const contract = JSON.parse(tag[1]);
  if (contract.version !== 5 || !Number.isFinite(contract.duration) || contract.duration <= 0) {
    throw new Error('Expected version 5 and a positive duration in the author contract.');
  }
  const output = starter
    .replace('<!-- parallax:engine -->', () => sources.map(source =>
      '<script>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n'))
    .replace('<!-- parallax:author -->', () => author);
  if (modules.some(file => destination === fileURLToPath(new URL(file, templates))) ||
      destination === fileURLToPath(new URL('starter-v5.html', templates))) {
    throw new Error('The output path belongs to the engine source files.');
  }
  await writeFile(destination, output);
  process.stdout.write(destination + '\n');
}

build().catch(error => {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
});
