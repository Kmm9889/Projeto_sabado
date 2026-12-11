export interface CocoLabelInfo {
  displayName: string;
  category: string;
}

const COCO_INFO: Record<string, CocoLabelInfo> = {
  person: { displayName: "Pessoa", category: "Pessoa" },
  bicycle: { displayName: "Bicicleta", category: "Transporte" },
  car: { displayName: "Carro", category: "Transporte" },
  motorcycle: { displayName: "Motocicleta", category: "Transporte" },
  airplane: { displayName: "Avião", category: "Transporte" },
  bus: { displayName: "Ônibus", category: "Transporte" },
  train: { displayName: "Trem", category: "Transporte" },
  truck: { displayName: "Caminhão", category: "Transporte" },
  boat: { displayName: "Barco", category: "Transporte" },
  "traffic light": { displayName: "Semáforo", category: "Via pública" },
  "fire hydrant": { displayName: "Hidrante", category: "Via pública" },
  "stop sign": { displayName: "Placa de pare", category: "Via pública" },
  "parking meter": { displayName: "Parquímetro", category: "Via pública" },
  bench: { displayName: "Banco", category: "Mobiliário urbano" },
  bird: { displayName: "Pássaro", category: "Animal" },
  cat: { displayName: "Gato", category: "Animal" },
  dog: { displayName: "Cachorro", category: "Animal" },
  horse: { displayName: "Cavalo", category: "Animal" },
  sheep: { displayName: "Ovelha", category: "Animal" },
  cow: { displayName: "Vaca", category: "Animal" },
  elephant: { displayName: "Elefante", category: "Animal" },
  bear: { displayName: "Urso", category: "Animal" },
  zebra: { displayName: "Zebra", category: "Animal" },
  giraffe: { displayName: "Girafa", category: "Animal" },
  backpack: { displayName: "Mochila", category: "Acessório" },
  umbrella: { displayName: "Guarda-chuva", category: "Acessório" },
  handbag: { displayName: "Bolsa", category: "Acessório" },
  tie: { displayName: "Gravata", category: "Vestuário" },
  suitcase: { displayName: "Mala", category: "Acessório" },
  frisbee: { displayName: "Frisbee", category: "Esporte e lazer" },
  skis: { displayName: "Esquis", category: "Esporte e lazer" },
  snowboard: { displayName: "Snowboard", category: "Esporte e lazer" },
  "sports ball": { displayName: "Bola esportiva", category: "Esporte e lazer" },
  kite: { displayName: "Pipa", category: "Esporte e lazer" },
  "baseball bat": { displayName: "Taco de beisebol", category: "Esporte e lazer" },
  "baseball glove": { displayName: "Luva de beisebol", category: "Esporte e lazer" },
  skateboard: { displayName: "Skate", category: "Esporte e lazer" },
  surfboard: { displayName: "Prancha de surfe", category: "Esporte e lazer" },
  "tennis racket": { displayName: "Raquete de tênis", category: "Esporte e lazer" },
  bottle: { displayName: "Garrafa", category: "Utensílio" },
  "wine glass": { displayName: "Taça de vinho", category: "Utensílio" },
  cup: { displayName: "Copo", category: "Utensílio" },
  fork: { displayName: "Garfo", category: "Utensílio" },
  knife: { displayName: "Faca", category: "Utensílio" },
  spoon: { displayName: "Colher", category: "Utensílio" },
  bowl: { displayName: "Tigela", category: "Utensílio" },
  banana: { displayName: "Banana", category: "Alimento" },
  apple: { displayName: "Maçã", category: "Alimento" },
  sandwich: { displayName: "Sanduíche", category: "Alimento" },
  orange: { displayName: "Laranja", category: "Alimento" },
  broccoli: { displayName: "Brócolis", category: "Alimento" },
  carrot: { displayName: "Cenoura", category: "Alimento" },
  "hot dog": { displayName: "Cachorro-quente", category: "Alimento" },
  pizza: { displayName: "Pizza", category: "Alimento" },
  donut: { displayName: "Rosquinha", category: "Alimento" },
  cake: { displayName: "Bolo", category: "Alimento" },
  chair: { displayName: "Cadeira", category: "Mobiliário" },
  couch: { displayName: "Sofá", category: "Mobiliário" },
  "potted plant": { displayName: "Planta em vaso", category: "Casa" },
  bed: { displayName: "Cama", category: "Mobiliário" },
  "dining table": { displayName: "Mesa de jantar", category: "Mobiliário" },
  toilet: { displayName: "Vaso sanitário", category: "Casa" },
  tv: { displayName: "Televisor", category: "Eletrônico" },
  laptop: { displayName: "Notebook", category: "Eletrônico" },
  mouse: { displayName: "Mouse", category: "Eletrônico" },
  remote: { displayName: "Controle remoto", category: "Eletrônico" },
  keyboard: { displayName: "Teclado", category: "Eletrônico" },
  "cell phone": { displayName: "Celular", category: "Eletrônico" },
  microwave: { displayName: "Micro-ondas", category: "Eletrodoméstico" },
  oven: { displayName: "Forno", category: "Eletrodoméstico" },
  toaster: { displayName: "Torradeira", category: "Eletrodoméstico" },
  sink: { displayName: "Pia", category: "Casa" },
  refrigerator: { displayName: "Geladeira", category: "Eletrodoméstico" },
  book: { displayName: "Livro", category: "Cultura" },
  clock: { displayName: "Relógio", category: "Casa" },
  vase: { displayName: "Vaso", category: "Casa" },
  scissors: { displayName: "Tesoura", category: "Ferramenta" },
  "teddy bear": { displayName: "Ursinho de pelúcia", category: "Brinquedo" },
  "hair drier": { displayName: "Secador de cabelo", category: "Higiene" },
  toothbrush: { displayName: "Escova de dentes", category: "Higiene" },
};

export const COCO_CLASS_COUNT = Object.keys(COCO_INFO).length;

function toTitleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) => (word.length > 2 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

export function describeCocoLabel(label: string): CocoLabelInfo {
  const normalized = label.trim().toLowerCase();
  const info = COCO_INFO[normalized];
  if (info) {
    return info;
  }

  return {
    displayName: normalized ? toTitleCase(normalized) : "Objeto",
    category: "Outro",
  };
}

export const CONFIDENCE_THRESHOLD_MIN = 0.2;
export const CONFIDENCE_THRESHOLD_MAX = 0.72;
export const CONFIDENCE_THRESHOLD_DEFAULT = 0.38;

// Ajustes por classe para reduzir confusões comuns do EfficientDet-Lite0 (COCO).
// "person" tende a dominar em cenários internos; eletrônicos pequenos também confundem.
// COCO não inclui fone de ouvido/headset: quando o modelo erra, costuma cair em "remote"/"cell phone".
const LABEL_THRESHOLD_FACTOR: Record<string, number> = {
  person: 1.1,
  remote: 1.15,
  "cell phone": 1.05,
  mouse: 1.05,
  keyboard: 1.0,
  book: 0.98,
  cup: 0.96,
  bottle: 0.96,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function confidenceThresholdFor(label: string, baseThreshold: number): number {
  const normalized = label.trim().toLowerCase();
  if (normalized === "pessoa") return confidenceThresholdFor("person", baseThreshold);

  const factor = LABEL_THRESHOLD_FACTOR[normalized] ?? 1;
  const base = clamp(baseThreshold, CONFIDENCE_THRESHOLD_MIN, CONFIDENCE_THRESHOLD_MAX);

  if (normalized === "person") {
    // Pessoa precisa de confiança maior (falso positivo comum), mas sem "travar" no máximo.
    const personThreshold = Math.max(0.46, base * 0.9 + 0.12) * factor;
    return clamp(personThreshold, 0.45, 0.78);
  }

  // Curva suave: mesmo no máximo do slider, objetos reais (não-pessoa) ainda podem aparecer.
  const effective = (0.16 + (base - CONFIDENCE_THRESHOLD_MIN) * 0.72) * factor;
  return clamp(effective, 0.18, 0.68);
}
