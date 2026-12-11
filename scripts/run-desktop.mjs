#!/usr/bin/env node
/**
 * Executa a versão desktop (Python/Pygame) do TELECINESE, preservada em
 * apps/arqui-build. A versão web é a que aparece na navegação integrada.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(repoRoot, 'apps', 'arqui-build');

const candidates = [
  path.join(repoRoot, '.venv', 'Scripts', 'python.exe'),
  path.join(repoRoot, '.venv', 'bin', 'python'),
  path.join(appDir, '.venv', 'Scripts', 'python.exe'),
  path.join(appDir, '.venv', 'bin', 'python'),
  'python',
  'python3',
];

function canRun(candidate) {
  if (candidate.startsWith('python') && candidate.includes('/')) return existsSync(candidate);
  if (!candidate.startsWith('python')) return existsSync(candidate);
  const probe = spawnSync(candidate, ['-c', 'import pygame, cv2, mediapipe, numpy'], { stdio: 'ignore' });
  return probe.status === 0;
}

const python = candidates.find(canRun);

if (!python) {
  console.error('');
  console.error('A versão desktop do ArquiBuild precisa de: pygame, opencv-python, mediapipe e numpy.');
  console.error('Com Python 3.10–3.12, instale com:');
  console.error('  python -m pip install pygame opencv-python mediapipe numpy');
  console.error('');
  console.error('A versão web (npm run dev) não precisa dessas dependências.');
  process.exit(1);
}

const child = spawn(python, ['main.py'], {
  cwd: path.join(appDir, 'src'),
  stdio: 'inherit',
});

child.on('exit', (code) => process.exit(code ?? 0));
