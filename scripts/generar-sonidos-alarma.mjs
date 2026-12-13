// Genera los sonidos de alarma (assets/sounds/*.wav) sintetizándolos desde cero.
// Así son 100 % nuestros (sin licencias) y se pueden retocar cambiando números.
//
//   node scripts/generar-sonidos-alarma.mjs
//
// Ojo: Android solo acepta nombres de recurso en minúscula, números y "_".
// Después de cambiar o agregar un sonido hay que hacer un build nativo nuevo
// (EAS), porque se copian a res/raw: un update OTA no los lleva.

import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RATE = 22050;
const SALIDA = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "sounds");

// ───────────── Utilidades de síntesis ─────────────

const TAU = Math.PI * 2;
const nota = (n) => 440 * 2 ** ((n - 69) / 12); // número MIDI → Hz

function lienzo(segundos) {
  return new Float32Array(Math.ceil(segundos * RATE));
}

// Suma un tono al lienzo. `forma(fase)` da la onda; `env(t, dur)` el volumen.
function tono(buf, { inicio, dur, freq, vol = 0.5, forma = Math.sin, env = envCampana, glide }) {
  const i0 = Math.floor(inicio * RATE);
  const n = Math.floor(dur * RATE);
  let fase = 0;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const t = i / RATE;
    const f = glide ? freq + (glide - freq) * (t / dur) : freq;
    fase += (TAU * f) / RATE;
    buf[i0 + i] += forma(fase) * env(t, dur) * vol;
  }
}

// Ataque corto y caída exponencial (campanas, marimba)
function envCampana(t, dur, caida = 4) {
  const ataque = Math.min(1, t / 0.005);
  const final = Math.min(1, (dur - t) / 0.02); // evita "clics" al cortar
  return ataque * Math.exp(-caida * t) * final;
}

// Volumen plano con bordes suaves (pitidos)
function envPlano(t, dur) {
  return Math.min(1, t / 0.008, (dur - t) / 0.008);
}

// Onda cuadrada "suavizada" (menos áspera que una cuadrada pura)
const cuadrada = (f) => Math.tanh(Math.sin(f) * 4) * 0.8;

function normalizar(buf, pico = 0.89) {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] / max) * pico;
  return buf;
}

function wav(buf) {
  const datos = Buffer.alloc(buf.length * 2);
  buf.forEach((v, i) => datos.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + datos.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); // tamaño del bloque fmt
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28); // bytes por segundo
  h.writeUInt16LE(2, 32); // bytes por muestra
  h.writeUInt16LE(16, 34); // bits
  h.write("data", 36);
  h.writeUInt32LE(datos.length, 40);
  return Buffer.concat([h, datos]);
}

// ───────────── Los sonidos ─────────────

// Despertador digital de toda la vida: bip-bip-bip-bip, pausa, otra vez
function clasica() {
  const buf = lienzo(6);
  for (let rafaga = 0; rafaga < 4; rafaga++) {
    for (let b = 0; b < 4; b++) {
      tono(buf, { inicio: rafaga * 1.5 + b * 0.16, dur: 0.09, freq: 2093, vol: 0.5, forma: cuadrada, env: envPlano });
    }
  }
  return buf;
}

// Arpegio que sube, suave al principio y cada vez más brillante
function amanecer() {
  const buf = lienzo(7);
  const escala = [60, 64, 67, 72, 76, 79, 84]; // do mayor subiendo
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const vol = 0.3 + vuelta * 0.2;
    escala.forEach((n, i) => {
      const inicio = vuelta * 2.2 + i * 0.22;
      tono(buf, { inicio, dur: 1.2, freq: nota(n), vol, env: (t, d) => envCampana(t, d, 3) });
      tono(buf, { inicio, dur: 0.6, freq: nota(n) * 2, vol: vol * 0.25 });
    });
  }
  return buf;
}

// Campanas: parciales no armónicos (lo que hace que suene a metal)
function campanas() {
  const buf = lienzo(7);
  const golpe = (inicio, f, vol) => {
    [[1, 1, 1.5], [2.76, 0.45, 2.5], [5.4, 0.25, 4], [8.93, 0.12, 6]].forEach(([mult, v, caida]) => {
      tono(buf, { inicio, dur: 2.5, freq: f * mult, vol: vol * v, env: (t, d) => envCampana(t, d, caida) });
    });
  };
  const melodia = [76, 72, 74, 67, 67, 74, 76, 72];
  melodia.forEach((n, i) => golpe(i * 0.6, nota(n), 0.5));
  golpe(5, nota(72), 0.6);
  golpe(5, nota(60), 0.4);
  return buf;
}

// Fanfarria de videojuego viejo, en onda cuadrada
function retro() {
  const buf = lienzo(6);
  const frase = [
    [72, 0.12], [76, 0.12], [79, 0.12], [84, 0.36],
    [79, 0.12], [84, 0.6],
  ];
  for (let rep = 0; rep < 3; rep++) {
    let t = rep * 2;
    for (const [n, d] of frase) {
      tono(buf, { inicio: t, dur: d * 0.9, freq: nota(n), vol: 0.35, forma: cuadrada, env: envPlano });
      tono(buf, { inicio: t, dur: d * 0.9, freq: nota(n - 12), vol: 0.15, forma: cuadrada, env: envPlano });
      t += d;
    }
  }
  return buf;
}

// Sube y baja sin parar: imposible seguir durmiendo
function sirena() {
  const buf = lienzo(6);
  for (let i = 0; i < 8; i++) {
    const sube = i % 2 === 0;
    tono(buf, {
      inicio: i * 0.75,
      dur: 0.75,
      freq: sube ? 700 : 1400,
      glide: sube ? 1400 : 700,
      vol: 0.5,
      forma: (f) => Math.sin(f) + Math.sin(f * 2) * 0.3,
      env: envPlano,
    });
  }
  return buf;
}

// Melodía de marimba, tranquila y alegre
function marimba() {
  const buf = lienzo(7);
  const melodia = [72, 76, 79, 76, 81, 79, 76, 72, 74, 77, 81, 77, 79, 76, 72];
  melodia.forEach((n, i) => {
    const inicio = i * 0.42;
    tono(buf, { inicio, dur: 0.8, freq: nota(n), vol: 0.5, env: (t, d) => envCampana(t, d, 6) });
    tono(buf, { inicio, dur: 0.15, freq: nota(n) * 4, vol: 0.15, env: (t, d) => envCampana(t, d, 25) });
  });
  return buf;
}

const SONIDOS = {
  alarma_clasica: clasica,
  alarma_amanecer: amanecer,
  alarma_campanas: campanas,
  alarma_retro: retro,
  alarma_sirena: sirena,
  alarma_marimba: marimba,
};

mkdirSync(SALIDA, { recursive: true });
for (const [nombre, generar] of Object.entries(SONIDOS)) {
  const archivo = join(SALIDA, `${nombre}.wav`);
  const bytes = wav(normalizar(generar()));
  writeFileSync(archivo, bytes);
  console.log(`✔ ${nombre}.wav (${Math.round(bytes.length / 1024)} KB)`);
}
