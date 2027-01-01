// Ambient focus sounds, generated in the browser with the Web Audio API.
// No audio files are needed: each sound is rendered once into a looping
// buffer and cached per AudioContext.

export type AmbienceId = "rain" | "white" | "waves" | "forest";

// Loop lengths in seconds. Slow shapes (wave swells, wind) repeat a whole
// number of times inside the loop, so the loop point is seamless.
const LOOP_SECONDS: Record<AmbienceId, number> = {
  white: 4,
  rain: 8,
  waves: 24,
  forest: 20,
};

// Target loudness (RMS) so switching sounds doesn't jump in volume.
const TARGET_RMS: Record<AmbienceId, number> = {
  white: 0.03,
  rain: 0.04,
  waves: 0.05,
  forest: 0.035,
};

function whiteNoise(length: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) out[i] = Math.random() * 2 - 1;
  return out;
}

// Pink noise (Paul Kellet's filter): softer, more natural hiss.
function pinkNoise(length: number): Float32Array {
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return out;
}

// Brown noise: deep rumble, the base of ocean surf and wind.
function brownNoise(length: number): Float32Array {
  const out = new Float32Array(length);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    out[i] = last * 3.5;
  }
  return out;
}

function renderRain(length: number, rate: number): Float32Array {
  // Steady pink-noise hiss with many short, bright droplets on top.
  const out = pinkNoise(length);
  for (let i = 0; i < length; i += 1) out[i] *= 0.6;
  const drops = Math.floor((length / rate) * 45);
  for (let d = 0; d < drops; d += 1) {
    const start = Math.floor(Math.random() * length);
    const dur = Math.floor(rate * (0.004 + Math.random() * 0.012));
    const amp = 0.15 + Math.random() * 0.45;
    for (let j = 0; j < dur; j += 1) {
      const env = Math.exp((-6 * j) / dur);
      // Wrap around so drops near the end continue at the start of the loop.
      out[(start + j) % length] += (Math.random() * 2 - 1) * amp * env;
    }
  }
  return out;
}

function renderWaves(length: number, rate: number): Float32Array {
  // Brown-noise surf that swells and recedes; three waves per 24 s loop,
  // with a faint hiss of foam on each crest.
  const out = brownNoise(length);
  const foam = whiteNoise(length);
  const waves = 3;
  for (let i = 0; i < length; i += 1) {
    const phase = (i / length) * waves; // 0..3
    const p = phase % 1;
    // Fast rise, slow fall.
    const swell = p < 0.35 ? Math.sin((p / 0.35) * (Math.PI / 2)) : Math.cos(((p - 0.35) / 0.65) * (Math.PI / 2));
    const level = 0.12 + 0.88 * swell * swell;
    out[i] = out[i] * level + foam[i] * 0.05 * swell * swell * swell;
  }
  // Smooth the foam a little (one-pole low-pass).
  let prev = 0;
  for (let i = 0; i < length; i += 1) {
    prev = prev + 0.35 * (out[i] - prev);
    out[i] = prev;
  }
  void rate;
  return out;
}

function renderForest(length: number, rate: number): Float32Array {
  // A soft wind bed that drifts up and down, plus bird calls.
  const out = brownNoise(length);
  const gusts = 2;
  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    out[i] *= 0.35 + 0.25 * Math.sin(2 * Math.PI * gusts * t) ** 2;
  }

  const calls = Math.max(6, Math.floor((length / rate) * 0.9));
  for (let c = 0; c < calls; c += 1) {
    const base = 2200 + Math.random() * 2200; // Hz
    const chirps = 1 + Math.floor(Math.random() * 4);
    const rising = Math.random() < 0.5;
    let start = Math.floor(Math.random() * length);
    const amp = 0.08 + Math.random() * 0.12;
    for (let k = 0; k < chirps; k += 1) {
      const dur = Math.floor(rate * (0.05 + Math.random() * 0.07));
      const sweep = base * (0.25 + Math.random() * 0.3) * (rising ? 1 : -1);
      let phase = 0;
      for (let j = 0; j < dur; j += 1) {
        const x = j / dur;
        const freq = base + sweep * x + 180 * Math.sin(2 * Math.PI * 30 * (j / rate));
        phase += (2 * Math.PI * freq) / rate;
        const env = Math.sin(Math.PI * x) ** 2;
        out[(start + j) % length] += Math.sin(phase) * amp * env;
      }
      start += dur + Math.floor(rate * (0.03 + Math.random() * 0.06));
    }
  }
  return out;
}

function normalise(data: Float32Array, targetRms: number) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
  const rms = Math.sqrt(sum / data.length) || 1;
  const scale = targetRms / rms;
  for (let i = 0; i < data.length; i += 1) {
    // Soft-clip so the occasional loud droplet or chirp never distorts.
    data[i] = Math.tanh(data[i] * scale * 1.2) / 1.2;
  }
}

export function renderAmbience(id: AmbienceId, rate: number): Float32Array {
  const length = Math.floor(LOOP_SECONDS[id] * rate);
  // Render a little extra and crossfade it into the start, so the loop point
  // has no click.
  const fade = Math.floor(rate * 0.25);
  const total = length + fade;
  let raw: Float32Array;
  switch (id) {
    case "rain":
      raw = renderRain(total, rate);
      break;
    case "waves":
      raw = renderWaves(total, rate);
      break;
    case "forest":
      raw = renderForest(total, rate);
      break;
    default:
      raw = whiteNoise(total);
  }
  const data = raw.slice(0, length);
  for (let i = 0; i < fade; i += 1) {
    const x = i / fade;
    data[i] = data[i] * x + raw[length + i] * (1 - x);
  }
  normalise(data, TARGET_RMS[id]);
  return data;
}

const cache = new WeakMap<BaseAudioContext, Map<AmbienceId, AudioBuffer>>();

export function getAmbienceBuffer(ctx: BaseAudioContext, id: AmbienceId): AudioBuffer {
  let byId = cache.get(ctx);
  if (!byId) {
    byId = new Map();
    cache.set(ctx, byId);
  }
  let buffer = byId.get(id);
  if (!buffer) {
    const data = renderAmbience(id, ctx.sampleRate);
    buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    byId.set(id, buffer);
  }
  return buffer;
}
