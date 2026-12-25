import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import config from '../config.js';

export async function loadCommands() {
  const commandRoots = [
    path.join(config.rootDir, 'commands'),
    path.join(config.rootDir, 'plugins')
  ];
  const commands = new Map();

  for (const commandRoot of commandRoots) {
    const files = await listJavaScriptFiles(commandRoot);
    for (const file of files) {
      const module = await import(pathToFileURL(file).href);
      const command = module.default;
      if (!command?.name || typeof command.execute !== 'function') {
        throw new Error(`Invalid command module: ${path.relative(commandRoot, file)}`);
      }
      command.cooldownMs ??= 1_000;
      for (const name of [command.name, ...(command.aliases || [])]) {
        const key = name.toLowerCase();
        if (commands.has(key)) throw new Error(`Duplicate command or alias: ${key}`);
        commands.set(key, command);
      }
    }
  }
  return commands;
}

export async function readRandomImage(imagePath) {
  const directory = path.dirname(imagePath);
  const filename = path.basename(imagePath);
  const stem = path.basename(filename, path.extname(filename)).toLowerCase();
  const supportedExtensions = new Set(['.jpg', '.jpeg', '.png']);
  let entries;

  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }

  const numberedPrefix = `${stem}-`.toLowerCase();
  const images = entries
    .filter((entry) => {
      if (!entry.isFile()) return false;
      const extension = path.extname(entry.name).toLowerCase();
      if (!supportedExtensions.has(extension)) return false;
      const candidateStem = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
      if (candidateStem === stem) return true;
      return candidateStem.startsWith(numberedPrefix)
        && /^\d+$/.test(candidateStem.slice(numberedPrefix.length));
    })
    .map((entry) => path.join(directory, entry.name))
    .sort();

  if (!images.length) return null;
  return fs.readFile(images[Math.floor(Math.random() * images.length)]);
}

async function listJavaScriptFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listJavaScriptFiles(fullPath));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(fullPath);
  }
  return files.sort();
}

export function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(seconds));
  const days = Math.floor(value / 86_400);
  const hours = Math.floor((value % 86_400) / 3_600);
  const minutes = Math.floor((value % 3_600) / 60);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours || days) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(' ');
}

export function getCommandGroups(commands) {
  const groups = new Map();
  for (const command of commands) {
    const category = command.category || 'General';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(command);
  }
  return groups;
}
