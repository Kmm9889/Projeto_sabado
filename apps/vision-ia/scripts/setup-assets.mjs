import { copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wasmSource = path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const wasmTarget = path.join(root, "public", "mediapipe", "wasm");
const modelDir = path.join(root, "public", "models");
const modelPath = path.join(modelDir, "efficientdet_lite0.tflite");
const modelUrl =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/latest/efficientdet_lite0.tflite";

async function copyWasm() {
  if (!existsSync(wasmSource)) {
    console.warn(
      "[setup] Pasta do MediaPipe ainda não existe. Execute novamente depois de instalar as dependências.",
    );
    return;
  }

  await mkdir(wasmTarget, { recursive: true });
  const files = await readdir(wasmSource);
  await Promise.all(
    files.map((file) => copyFile(path.join(wasmSource, file), path.join(wasmTarget, file))),
  );
  console.log(`[setup] ${files.length} arquivos WASM copiados para public/mediapipe/wasm`);
}

async function downloadModel() {
  await mkdir(modelDir, { recursive: true });

  if (existsSync(modelPath)) {
    const info = await stat(modelPath);
    if (info.size > 1_000_000) {
      console.log("[setup] Modelo de detecção já está presente.");
      return;
    }
  }

  console.log("[setup] Baixando modelo EfficientDet-Lite0 (float16)…");
  const response = await fetch(modelUrl);
  if (!response.ok) {
    throw new Error(`Falha ao baixar o modelo: HTTP ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength < 1_000_000) {
    throw new Error("O arquivo baixado do modelo parece inválido.");
  }
  await writeFile(modelPath, buffer);
  console.log(`[setup] Modelo salvo (${(buffer.byteLength / 1024 / 1024).toFixed(1)} MB).`);
}

try {
  await copyWasm();
  await downloadModel();
  console.log("[setup] Recursos de visão computacional prontos.");
} catch (error) {
  console.error(
    "[setup] Não foi possível preparar os recursos de detecção:",
    error instanceof Error ? error.message : error,
  );
  console.error(
    "[setup] Rode `npm run setup` novamente com acesso à internet antes de iniciar o site.",
  );
}
