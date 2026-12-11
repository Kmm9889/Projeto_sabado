#!/usr/bin/env node
/**
 * Configura o ambiente Python do ArquiDesign (backend FastAPI opcional).
 *
 * Cria um .venv na raiz e instala as dependências necessárias para o servidor
 * subir. O onnxruntime é opcional: sem os modelos .onnx o backend responde
 * normalmente, apenas sem detecção de mãos no servidor (o navegador usa
 * MediaPipe e continua funcionando).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const venvDir = path.join(repoRoot, '.venv');
const venvPython = path.join(venvDir, isWindows ? 'Scripts' : 'bin', isWindows ? 'python.exe' : 'python');

function run(command, args, cwd = repoRoot) {
  console.log(`> ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: false });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function findSystemPython() {
  for (const candidate of isWindows ? ['python', 'py'] : ['python3', 'python']) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (probe.status === 0) return candidate;
  }
  return null;
}

if (!existsSync(venvPython)) {
  const systemPython = findSystemPython();
  if (!systemPython) {
    console.error('Python não encontrado. Instale o Python 3.10+ e tente novamente.');
    process.exit(1);
  }
  run(systemPython, ['-m', 'venv', venvDir]);
}

run(venvPython, ['-m', 'pip', 'install', '--upgrade', 'pip']);
run(venvPython, [
  '-m',
  'pip',
  'install',
  'fastapi==0.115.0',
  'uvicorn[standard]==0.30.1',
  'pydantic-settings==2.4.0',
  'python-multipart==0.0.9',
  'websockets==12.0',
  'numpy',
  'opencv-python-headless',
]);

console.log('');
console.log('Ambiente Python pronto. O backend do ArquiDesign será iniciado automaticamente por "npm run dev".');
