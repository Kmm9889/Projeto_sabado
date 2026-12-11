#!/usr/bin/env node
/**
 * Orquestrador da aplicação integrada do Instituto Café Solidário.
 *
 * Sobe em um único comando:
 *   1. Instituto IA  — portal + backend JARVIS (Node/Express)  -> http://localhost:3000
 *   2. ArquiDesign   — frontend React/Vite (HANDVERSE)          -> http://localhost:5173
 *   3. ArquiBuild    — frontend Vite/Three (TELECINESE web)     -> http://localhost:5174
 *   4. API Python do ArquiDesign (opcional, FastAPI)            -> http://localhost:8000
 *
 * Uso:
 *   npm run dev
 *   npm run dev -- --only=portal
 *   npm run dev -- --setup
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const npmCommand = isWindows ? 'npm.cmd' : 'npm';

const argv = process.argv.slice(2);
const only = argv.find((arg) => arg.startsWith('--only='))?.split('=')[1] ?? null;
const setupOnly = argv.includes('--setup');
const shouldOpenBrowser = !argv.includes('--no-open') && !setupOnly;

const COLORS = {
  portal: '\x1b[36m',
  design: '\x1b[35m',
  build: '\x1b[33m',
  vision: '\x1b[36m',
  shared: '\x1b[34m',
  python: '\x1b[32m',
  system: '\x1b[90m',
  reset: '\x1b[0m',
};

const PROJECTS = {
  portal: {
    label: 'Instituto IA',
    dir: 'apps/instituto-ia/backend',
    url: 'http://localhost:3000',
  },
  design: {
    label: 'ArquiDesign',
    dir: 'apps/arqui-design',
    url: 'http://localhost:5173',
  },
  build: {
    label: 'ArquiBuild',
    dir: 'apps/arqui-build/web',
    url: 'http://localhost:5174',
  },
  vision: {
    label: 'Vision IA',
    dir: 'apps/vision-ia',
    url: 'http://localhost:5175',
  },
};

const children = [];
let shuttingDown = false;

function log(kind, message) {
  const color = COLORS[kind] ?? COLORS.system;
  console.log(`${color}[${kind}]${COLORS.reset} ${message}`);
}

function pipeOutput(child, kind) {
  const color = COLORS[kind] ?? COLORS.system;

  for (const stream of [child.stdout, child.stderr]) {
    if (!stream) continue;
    const reader = readline.createInterface({ input: stream });
    reader.on('line', (line) => {
      if (line.trim()) console.log(`${color}[${kind}]${COLORS.reset} ${line}`);
    });
  }

  child.on('error', (error) => log(kind, `falhou: ${error.message}`));
  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    log(kind, `processo encerrado (código ${code ?? 'null'}${signal ? `, sinal ${signal}` : ''}).`);
  });
}

function startProcess(kind, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: options.cwd ?? repoRoot,
    env: { ...process.env, ...options.env },
    windowsHide: false,
    shell: options.shell ?? false,
  });

  pipeOutput(child, kind);
  children.push({ child, kind });
  return child;
}

function runSync(kind, command, args, cwd) {
  log(kind, `> ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: isWindows,
  });
  return result.status === 0;
}

function ensureNodeDependencies(key) {
  const project = PROJECTS[key];
  if (!project) return true;

  const cwd = path.join(repoRoot, project.dir);
  if (!existsSync(path.join(cwd, 'package.json'))) {
    log('system', `package.json não encontrado em ${project.dir}.`);
    return false;
  }

  if (existsSync(path.join(cwd, 'node_modules'))) return true;

  log('system', `instalando dependências de ${project.label} (primeira execução)...`);
  return runSync(`setup:${key}`, npmCommand, ['install', '--no-audit', '--no-fund'], cwd);
}

function canListen(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '127.0.0.1');
  });
}

async function assertPortFree(label, port) {
  if (await canListen(port)) return true;
  log('system', `a porta ${port} (${label}) já está em uso. Encerre o outro processo antes de rodar o projeto.`);
  return false;
}

function findViteBin(projectKey) {
  const project = PROJECTS[projectKey];
  return path.join(repoRoot, project.dir, 'node_modules', 'vite', 'bin', 'vite.js');
}

function findPython() {
  const candidates = [
    path.join(repoRoot, '.venv', 'Scripts', 'python.exe'),
    path.join(repoRoot, 'apps', 'arqui-design', 'backend', '.venv', 'Scripts', 'python.exe'),
    isWindows ? 'python' : 'python3',
    'python',
  ];

  for (const candidate of candidates) {
    if (candidate !== 'python' && candidate !== 'python3' && !existsSync(candidate)) continue;
    const probe = spawnSync(candidate, ['-c', 'import fastapi, uvicorn, numpy'], {
      stdio: 'ignore',
      shell: false,
    });
    if (probe.status === 0) return candidate;
  }

  return null;
}

async function waitForHttp(url, timeoutMs = 30_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_500) });
      if (response.ok) return true;
    } catch {
      /* servidor ainda não subiu */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

function openBrowser(url) {
  try {
    if (isWindows) {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    /* abrir o navegador é opcional */
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('system', 'encerrando os processos...');

  for (const { child } of children) {
    if (!child || child.killed || child.pid == null) continue;
    if (isWindows) {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }

  setTimeout(() => process.exit(exitCode), 300);
}

async function main() {
  console.log('');
  console.log('  Instituto Café Solidário — aplicação integrada');
  console.log('  ------------------------------------------------');

  if (!ensureNodeDependencies('portal')) return shutdown(1);
  if (!ensureNodeDependencies('design')) return shutdown(1);
  if (!ensureNodeDependencies('build')) return shutdown(1);
  if (!ensureNodeDependencies('vision')) return shutdown(1);

  if (setupOnly) {
    log('system', 'dependências instaladas. Rode "npm run dev" para iniciar tudo.');
    return shutdown(0);
  }

  const targets = only ? [only] : ['portal', 'design', 'build', 'vision'];
  for (const key of targets) {
    if (!PROJECTS[key]) {
      log('system', `projeto desconhecido: ${key}. Use portal, design, build ou vision.`);
      return shutdown(1);
    }
  }

  const ports = [];
  const needsShared = targets.includes('design') || targets.includes('build');
  if (targets.includes('portal')) ports.push(['Instituto IA', 3000]);
  if (needsShared) ports.push(['API compartilhada', 3001]);
  if (targets.includes('design')) ports.push(['ArquiDesign', 5173]);
  if (targets.includes('build')) ports.push(['ArquiBuild', 5174]);
  if (targets.includes('vision')) {
    ports.push(['Vision IA', 5175]);
    ports.push(['Vision IA API', 8787]);
  }

  for (const [label, port] of ports) {
    if (!(await assertPortFree(label, port))) return shutdown(1);
  }

  if (targets.includes('portal')) {
    startProcess('portal', process.execPath, ['server.js'], {
      cwd: path.join(repoRoot, PROJECTS.portal.dir),
      env: { PORT: '3000' },
    });
  }

  // API compartilhada das formas (ArquiDesign -> Supabase -> ArquiBuild).
  // Mantém a chave secreta fora do navegador e serve de fallback local
  // enquanto as credenciais do Supabase não estão no .env.
  if (needsShared) {
    startProcess('shared', process.execPath, ['scripts/shared-api.mjs'], {
      cwd: repoRoot,
      env: { SHARED_API_PORT: '3001' },
    });
  }

  if (targets.includes('design')) {
    const viteBin = findViteBin('design');
    if (!existsSync(viteBin)) {
      log('system', 'Vite do ArquiDesign não encontrado. Rode "npm run setup".');
      return shutdown(1);
    }
    startProcess('design', process.execPath, [viteBin, '--port', '5173', '--strictPort', '--host', '127.0.0.1'], {
      cwd: path.join(repoRoot, PROJECTS.design.dir),
    });
  }

  if (targets.includes('build')) {
    const viteBin = findViteBin('build');
    if (!existsSync(viteBin)) {
      log('system', 'Vite do ArquiBuild não encontrado. Rode "npm run setup".');
      return shutdown(1);
    }
    startProcess('build', process.execPath, [viteBin, '--port', '5174', '--strictPort', '--host', '127.0.0.1'], {
      cwd: path.join(repoRoot, PROJECTS.build.dir),
    });
  }

  if (targets.includes('vision')) {
    const viteBin = findViteBin('vision');
    if (!existsSync(viteBin)) {
      log('system', 'Vite do Vision IA não encontrado. Rode "npm run setup".');
      return shutdown(1);
    }
    // Frontend Vite (porta 5175) com proxy /api -> backend local.
    startProcess('vision', process.execPath, [viteBin, '--port', '5175', '--strictPort', '--host', '127.0.0.1'], {
      cwd: path.join(repoRoot, PROJECTS.vision.dir),
      env: { API_PROXY_TARGET: 'http://127.0.0.1:8787' },
    });
    // Backend Express/IA (porta 8787).
    startProcess('vision-api', process.execPath, ['node_modules/tsx/dist/cli.mjs', 'watch', 'server/index.ts'], {
      cwd: path.join(repoRoot, PROJECTS.vision.dir),
      env: { PORT: '8787', HOST: '127.0.0.1' },
    });
  }

  // A API Python é um fallback opcional do ArquiDesign: o frontend detecta
  // as mãos no navegador via MediaPipe e continua funcionando sem ela.
  if (targets.includes('design')) {
    const python = findPython();
    if (python) {
      startProcess('python', python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'], {
        cwd: path.join(repoRoot, PROJECTS.design.dir, 'backend'),
      });
    } else {
      log('python', 'API Python do ArquiDesign não iniciada (FastAPI/uvicorn/numpy ausentes).');
      log('python', 'O frontend funciona sem ela usando MediaPipe no navegador. Para habilitar: npm run setup:python');
    }
  }

  const portalReady = targets.includes('portal') ? await waitForHttp('http://127.0.0.1:3000/api/health') : true;
  if (targets.includes('portal') && !portalReady) {
    log('portal', 'não respondeu em http://localhost:3000. Verifique os logs acima.');
  }

  if (targets.includes('vision')) {
    const visionReady = await waitForHttp('http://127.0.0.1:5175');
    if (!visionReady) {
      log('vision', 'não respondeu em http://localhost:5175. Verifique os logs acima.');
    }
  }

  if (needsShared) {
    const sharedReady = await waitForHttp('http://127.0.0.1:3001/api/health');
    if (!sharedReady) {
      log('shared', 'não respondeu em http://localhost:3001. Verifique os logs acima.');
    }
  }

  console.log('');
  console.log('  Aplicação pronta');
  console.log('  ------------------------------------------------');
  if (targets.includes('portal')) console.log('  Instituto IA (portal) : http://localhost:3000');
  if (targets.includes('design')) console.log('  ArquiDesign           : http://localhost:5173');
  if (targets.includes('build')) console.log('  ArquiBuild            : http://localhost:5174');
  if (needsShared) console.log('  API compartilhada     : http://localhost:3001 (formas ArquiDesign -> ArquiBuild)');
  if (targets.includes('vision')) console.log('  Vision IA             : http://localhost:5175');
  console.log('');
  console.log('  Pressione Ctrl+C para encerrar tudo.');
  console.log('');

  if (shouldOpenBrowser && targets.includes('portal')) openBrowser('http://localhost:3000');
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('uncaughtException', (error) => {
  log('system', `erro inesperado: ${error.stack || error.message}`);
  shutdown(1);
});

main().catch((error) => {
  log('system', `erro ao iniciar: ${error.stack || error.message}`);
  shutdown(1);
});
