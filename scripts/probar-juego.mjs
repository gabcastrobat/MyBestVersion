// Pruebas de las reglas del juego y de los cálculos de comida (JS puro).
//   node scripts/probar-juego.mjs
import assert from "node:assert/strict";
import {
  calcularMetas,
  dentroDeMeta,
  esBajaEnCarbos,
  estadoAyuno,
  limpiarItem,
  metabolismoBasal,
  sumarItems,
} from "../src/comida/calculos.js";
import { consejoDelDia, mensajeCuyComida } from "../src/comida/cuy.js";
import { armarDatosSemana } from "../src/resumen/semana.js";
import { jefeActual, jefeAnterior, PREMIO_JEFE, vidaJefe } from "../src/juego/jefe.js";
import {
  bonoRacha,
  cambiarDescanso,
  canjear,
  cerrarDias,
  danar,
  habitosFallados,
  otorgar,
  personajeInicial,
  POCION,
  premiosDelDia,
  tocaElDia,
  revertir,
  xpParaSubir,
} from "../src/juego/reglas.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

const AHORA = new Date(2026, 10, 30, 12, 0, 0); // 30-nov-2026, hora local
const idCreado = (fecha) => `${new Date(fecha).getTime()}-abc123`;

// ─── Juego ───────────────────────────────────────────────────────────────────

prueba("XP por nivel sigue la fórmula de Habitica", () => {
  assert.equal(xpParaSubir(1), 150);
  assert.equal(xpParaSubir(2), 160);
  assert.equal(xpParaSubir(10), 260); // 25 + 100 + 139,75 = 264,75 → 260
});

prueba("Bono de racha llega máximo a +50 %", () => {
  assert.equal(bonoRacha(0), 1);
  assert.equal(bonoRacha(30), 1.5);
  assert.equal(bonoRacha(300), 1.5);
});

prueba("Otorgar da XP y oro, y no premia dos veces la misma clave", () => {
  const p0 = personajeInicial(AHORA);
  const a = otorgar(p0, "habito:1:2026-11-30", { tipo: "habito_completo", texto: "Leer", contador: "habitos" }, AHORA);
  assert.equal(a.personaje.xp, 10);
  assert.equal(a.personaje.oro, 5 + 5); // +5 del hábito, +5 del logro "Primer paso"
  assert.equal(a.efecto.logros[0].id, "primer_paso");
  assert.equal(a.personaje.racha, 1);
  assert.equal(p0.xp, 0, "no muta el original");
  const b = otorgar(a.personaje, "habito:1:2026-11-30", { tipo: "habito_completo", texto: "Leer" }, AHORA);
  assert.equal(b.personaje, a.personaje);
  assert.equal(b.efecto.xp, 0);
});

prueba("Revertir quita exactamente lo que se dio", () => {
  const p0 = { ...personajeInicial(AHORA), logros: { primer_paso: "x" } };
  const a = otorgar(p0, "tarea:9:2026-11-30", { tipo: "tarea_Alta", texto: "Parcial", contador: "tareas" }, AHORA);
  const b = revertir(a.personaje, "tarea:9:2026-11-30", "Parcial", AHORA);
  assert.equal(b.personaje.xp, 0);
  assert.equal(b.personaje.oro, 0);
  assert.equal(b.personaje.contadores.tareas, 0);
  assert.equal(b.personaje.otorgados["tarea:9:2026-11-30"], undefined);
});

prueba("Subir de nivel llena la vida; desmarcar puede bajarlo", () => {
  let p = { ...personajeInicial(AHORA), xp: 145, hp: 20, logros: { primer_paso: "x" } };
  const a = otorgar(p, "h:1:2026-11-30", { tipo: "habito_completo", texto: "x" }, AHORA);
  assert.equal(a.personaje.nivel, 2);
  assert.equal(a.personaje.xp, 5);
  assert.equal(a.personaje.hp, a.personaje.hpMax);
  assert.equal(a.efecto.subioNivel, 1);
  const b = revertir(a.personaje, "h:1:2026-11-30", "x", AHORA);
  assert.equal(b.personaje.nivel, 1);
  assert.equal(b.personaje.xp, 145);
});

prueba("Muerte suave: conserva el nivel, pierde mitad del oro y la XP del nivel", () => {
  const p = { ...personajeInicial(AHORA), nivel: 4, xp: 80, oro: 51, hp: 3 };
  const r = danar(p, 5, "x", AHORA);
  assert.equal(r.efecto.murio, true);
  assert.equal(r.personaje.nivel, 4);
  assert.equal(r.personaje.xp, 0);
  // 51 - ceil(25,5)=25 → 25, y +10 por el logro Fénix
  assert.equal(r.personaje.oro, 25 + 10);
  assert.equal(r.personaje.hp, r.personaje.hpMax);
  assert.equal(r.personaje.contadores.muertes, 1);
});

prueba("Hábitos fallados: solo diarios, activos y que ya existían ese día", () => {
  const habitos = [
    { id: idCreado("2026-11-01"), nombre: "Leer", estado: "activo", metaSemanal: 7, dias: {} },
    { id: idCreado("2026-11-01"), nombre: "Gym", estado: "activo", metaSemanal: 3, dias: {} },
    { id: idCreado("2026-11-01"), nombre: "Agua", estado: "activo", metaSemanal: 7, dias: { "2026-11-29": "minimo" } },
    { id: idCreado("2026-11-29T15:00"), nombre: "Nuevo", estado: "activo", metaSemanal: 7, dias: {} },
    { id: idCreado("2026-11-01"), nombre: "Viejo", estado: "automatico", metaSemanal: 7, dias: {} },
  ];
  assert.deepEqual(habitosFallados(habitos, "2026-11-29").map((h) => h.nombre), ["Leer"]);
});

prueba("Días fijos: solo fallan los días que tocan", () => {
  const lunesYMiercoles = {
    id: idCreado(new Date(2026, 9, 1)),
    nombre: "Gym",
    estado: "activo",
    metaSemanal: 2,
    diasProgramados: [1, 3],
    dias: {},
  };
  assert.equal(tocaElDia(lunesYMiercoles, "2026-11-30"), true); // lunes
  assert.equal(tocaElDia(lunesYMiercoles, "2026-12-01"), false); // martes
  assert.equal(habitosFallados([lunesYMiercoles], "2026-11-30").length, 1);
  assert.equal(habitosFallados([lunesYMiercoles], "2026-12-01").length, 0);
  // Sin días fijos y meta < 7: nunca falla un día suelto
  const flexible = { ...lunesYMiercoles, diasProgramados: null, metaSemanal: 3 };
  assert.equal(habitosFallados([flexible], "2026-11-30").length, 0);
});

prueba("Cierre: quita vida por cada día pendiente (máx. 7) y solo una vez", () => {
  const habitos = [
    { id: idCreado("2026-10-01"), nombre: "Leer", estado: "activo", metaSemanal: 7, ancla: true, dias: {} },
    { id: idCreado("2026-10-01"), nombre: "Agua", estado: "activo", metaSemanal: 7, dias: {} },
  ];
  const p = { ...personajeInicial(AHORA), ultimoCierre: "2026-11-27" };
  const r = cerrarDias(p, habitos, {}, AHORA);
  // días 28 y 29 → (7 + 5) × 2 = 24
  assert.equal(r.dias.length, 2);
  assert.equal(r.personaje.hp, 50 - 24);
  assert.equal(r.personaje.ultimoCierre, "2026-11-29");
  const otra = cerrarDias(r.personaje, habitos, {}, AHORA);
  assert.equal(otra.personaje.hp, r.personaje.hp);

  const lejos = cerrarDias({ ...personajeInicial(AHORA), ultimoCierre: "2026-09-01" }, [], {}, AHORA);
  assert.equal(lejos.dias.length, 7);
});

prueba("Cierre cuenta el día perfecto y da el logro", () => {
  const habitos = [
    { id: idCreado("2026-10-01"), nombre: "Leer", estado: "activo", metaSemanal: 7, dias: { "2026-11-29": "completo" } },
  ];
  const p = { ...personajeInicial(AHORA), ultimoCierre: "2026-11-28" };
  const r = cerrarDias(p, habitos, {}, AHORA);
  assert.equal(r.personaje.contadores.diasPerfectos, 1);
  assert.ok(r.personaje.logros.perfecto_1);
});

prueba("Modo descanso: revisa los días pero no quita vida", () => {
  const habitos = [
    { id: idCreado("2026-10-01"), nombre: "Leer", estado: "activo", metaSemanal: 7, dias: {} },
  ];
  const base = { ...personajeInicial(AHORA), ultimoCierre: "2026-11-27" };
  const { personaje: enDescanso } = cambiarDescanso(base, true, AHORA);
  assert.equal(enDescanso.descanso, true);
  assert.equal(enDescanso.historial[0].texto, "Modo descanso activado");
  // Activarlo dos veces no hace nada
  assert.equal(cambiarDescanso(enDescanso, true, AHORA).personaje, enDescanso);

  const r = cerrarDias(enDescanso, habitos, {}, AHORA);
  assert.equal(r.personaje.hp, 50);
  assert.equal(r.personaje.ultimoCierre, "2026-11-29");
  assert.deepEqual(r.dias.map((d) => [d.dano, d.descanso]), [[0, true], [0, true]]);

  // Sin descanso, los mismos días sí quitan vida
  assert.equal(cerrarDias(base, habitos, {}, AHORA).personaje.hp, 40);
});

prueba("Un entreno terminado da XP, oro y cuenta", () => {
  const p = personajeInicial(AHORA);
  const r = otorgar(p, "entreno:s1:2026-11-30", { tipo: "entreno", texto: "Entreno: Pierna", contador: "entrenos" }, AHORA);
  assert.equal(r.efecto.xp, 15);
  assert.equal(r.efecto.oro, 8);
  assert.equal(r.personaje.contadores.entrenos, 1);
  // La misma sesión no se premia dos veces
  assert.equal(otorgar(r.personaje, "entreno:s1:2026-11-30", { tipo: "entreno", texto: "x" }, AHORA).efecto.xp, 0);
});

prueba("Tope diario: más de 10 tareas el mismo día ya no dan XP", () => {
  let p = personajeInicial(AHORA);
  for (let i = 0; i < 10; i++) {
    p = otorgar(p, `tarea:t${i}:2026-11-30`, { tipo: "tarea_Alta", texto: "x" }, AHORA).personaje;
  }
  const xpAntes = p.xp + p.nivel * 1000;
  const r = otorgar(p, "tarea:t10:2026-11-30", { tipo: "tarea_Alta", texto: "x" }, AHORA);
  assert.equal(r.personaje, p);
  assert.equal(r.efecto.xp, 0);
  assert.match(r.efecto.tope, /tope de 10 tareas/);
  assert.equal(r.personaje.xp + r.personaje.nivel * 1000, xpAntes);
  // Otro día vuelve a dar
  const otroDia = otorgar(p, "tarea:t11:2026-12-01", { tipo: "tarea_Alta", texto: "x" }, AHORA);
  assert.equal(otroDia.personaje.otorgados["tarea:t11:2026-12-01"].xp, 15);
  // Desmarcar una libera el cupo
  const sinUna = revertir(p, "tarea:t0:2026-11-30", "x", AHORA).personaje;
  assert.equal(premiosDelDia(sinUna, "tarea", "2026-11-30"), 9);
  assert.equal(otorgar(sinUna, "tarea:t12:2026-11-30", { tipo: "tarea_Alta", texto: "x" }, AHORA).efecto.xp, 15);
});

prueba("Bitácora: una con premio por día; victorias dan XP", () => {
  let p = personajeInicial(AHORA);
  const a = otorgar(p, "bitacora:b1:2026-11-30", { tipo: "bitacora", texto: "x", contador: "bitacoras" }, AHORA);
  assert.equal(a.efecto.xp, 8);
  assert.equal(a.personaje.contadores.bitacoras, 1);
  const b = otorgar(a.personaje, "bitacora:b2:2026-11-30", { tipo: "bitacora", texto: "x" }, AHORA);
  assert.equal(b.efecto.xp, 0);
  assert.ok(b.efecto.tope);
  const v = otorgar(p, "victoria:v1:2026-11-30", { tipo: "victoria", texto: "x", contador: "victorias" }, AHORA);
  assert.equal(v.efecto.xp, 8);
});

prueba("Tienda: canjea si alcanza el oro; la poción cura sin pasarse", () => {
  const p = { ...personajeInicial(AHORA), oro: 30, hp: 40, logros: { primer_canje: "x" } };
  assert.throws(() => canjear(p, "r-antojo", AHORA), /Te faltan 10/);
  const a = canjear(p, "r-serie", AHORA);
  assert.equal(a.personaje.oro, 10);
  const b = canjear({ ...p, oro: 25 }, POCION.id, AHORA);
  assert.equal(b.personaje.hp, 50);
  assert.equal(b.efecto.hp, 10);
  assert.throws(() => canjear({ ...p, hp: 50 }, POCION.id, AHORA), /llena/);
});

// ─── Comida ──────────────────────────────────────────────────────────────────

prueba("Mifflin-St Jeor con un caso conocido", () => {
  // 10·70 + 6,25·175 − 5·25 + 5 = 1673,75
  assert.equal(metabolismoBasal({ sexo: "hombre", edad: 25, alturaCm: 175, pesoKg: 70 }), 1673.75);
});

prueba("Metas: aplica actividad, objetivo, reparto y piso de 1200 kcal", () => {
  const m = calcularMetas(
    { sexo: "hombre", edad: 25, alturaCm: 175, pesoKg: 70, actividad: "moderada", objetivo: "mantener" },
    "alto_proteina",
  );
  assert.equal(m.calorias, 2590); // 1673,75 × 1,55 ≈ 2594 → 2590
  assert.equal(m.proteina, Math.round((2590 * 0.35) / 4));
  assert.equal(m.aguaMl, 2500);
  const minimo = calcularMetas(
    { sexo: "mujer", edad: 60, alturaCm: 150, pesoKg: 45, actividad: "sedentaria", objetivo: "bajar" },
  );
  assert.equal(minimo.calorias, 1200);
});

prueba("Sumar, limpiar y clasificar alimentos", () => {
  const items = [
    { nombre: "Huevos", calorias: 140, proteina: 12, carbohidratos: 1, grasa: 10 },
    { nombre: "Aguacate", calorias: "160", proteina: 2, carbohidratos: 9, grasa: 15 },
  ];
  assert.equal(sumarItems(items).calorias, 300);
  assert.equal(esBajaEnCarbos(items), true);
  assert.equal(esBajaEnCarbos([{ nombre: "Arroz", calorias: 200, carbohidratos: 45 }]), false);
  const l = limpiarItem({ nombre: "  ", calorias: -5, proteina: "3.456" });
  assert.equal(l.nombre, "Alimento");
  assert.equal(l.calorias, 0);
  assert.equal(l.proteina, 3.5);
  assert.equal(dentroDeMeta({ calorias: 1950 }, { calorias: 2000 }), true);
  assert.equal(dentroDeMeta({ calorias: 2400 }, { calorias: 2000 }), false);
});

prueba("Ayuno: progreso y cumplido", () => {
  const inicio = new Date(AHORA.getTime() - 15 * 3600_000).toISOString();
  const e = estadoAyuno({ inicio, metaHoras: 16 }, AHORA);
  assert.equal(e.cumplido, false);
  assert.ok(Math.abs(e.progreso - 15 / 16) < 1e-9);
  assert.equal(estadoAyuno({ inicio, metaHoras: 14 }, AHORA).cumplido, true);
});

prueba("El cuy nunca regaña y el consejo cambia por día", () => {
  const metas = { calorias: 2000, aguaMl: 2000 };
  const pasado = mensajeCuyComida({ dia: { comidas: [{}], aguaMl: 2000 }, totales: { calorias: 2600 }, metas, hora: 20 });
  assert.match(pasado.texto, /está bien|seguir/);
  assert.notEqual(consejoDelDia("2026-11-30"), consejoDelDia("2026-12-01"));
});

prueba("Enfoque: da XP hasta 6 bloques al día", () => {
  let p = personajeInicial(AHORA);
  for (let i = 0; i < 6; i++) {
    const r = otorgar(p, `enfoque:e${i}:2026-11-30`, { tipo: "enfoque", texto: "x", contador: "enfoques" }, AHORA);
    assert.equal(r.personaje.otorgados[`enfoque:e${i}:2026-11-30`].xp, 8);
    p = r.personaje;
  }
  assert.equal(p.contadores.enfoques, 6);
  const septimo = otorgar(p, "enfoque:e6:2026-11-30", { tipo: "enfoque", texto: "x" }, AHORA);
  assert.match(septimo.efecto.tope, /6 sesiones de enfoque/);
});

prueba("Resumen semanal: números de 7 días, sin texto de bitácoras", () => {
  const habito = {
    id: idCreado("2026-11-01"),
    nombre: "Leer",
    estado: "activo",
    metaSemanal: 7,
    dias: { "2026-11-30": "completo", "2026-11-28": "completo", "2026-11-20": "completo" },
  };
  const datos = armarDatosSemana(
    {
      habitos: [habito],
      actividades: [
        { tipo: "tarea", nombre: "Pagar arriendo", fecha: "2026-11-29" },
        { tipo: "tarea", nombre: "Vieja", fecha: "2026-11-10" },
      ],
      comida: { metas: { calorias: 2000, aguaMl: 2000 }, dias: { "2026-11-30": { comidas: [{ items: [{ calorias: 500 }] }], aguaMl: 2000 } } },
      gastos: [
        { monto: 10000, categoria: "Comida", fecha: new Date(2026, 10, 30, 10).toISOString() },
        { monto: 5000, categoria: "Ocio", fecha: new Date(2026, 10, 20, 10).toISOString() },
      ],
      bitacoras: [{ fecha: "2026-11-29", animo: "bien", texto: "SECRETO" }],
      enfoques: [{ fecha: "2026-11-30", minutos: 25 }],
      personaje: personajeInicial(AHORA),
    },
    "2026-11-30",
  );
  assert.equal(datos.desde, "2026-11-24");
  assert.deepEqual(datos.habitos[0], { nombre: "Leer", hechos: 2, meta: 7, ancla: false });
  assert.equal(datos.tareas.completadas, 1);
  assert.equal(datos.gastos.total, 10000);
  assert.equal(datos.gastos.semanaAnterior, 5000);
  assert.equal(datos.comida.diasMetaAgua, 1);
  assert.equal(datos.comida.promedioKcal, 500);
  assert.equal(datos.enfoque.minutos, 25);
  assert.deepEqual(datos.bitacoras, { escritas: 1, animos: { bien: 1 } });
  assert.ok(!JSON.stringify(datos).includes("SECRETO"));
});

// ─── Jefe semanal ────────────────────────────────────────────────────────────

prueba("Jefe: la XP le pega y desmarcar le devuelve la vida", () => {
  const p0 = personajeInicial(AHORA);
  assert.equal(jefeActual(p0, AHORA).hp, vidaJefe(1));
  const { personaje: p1, efecto } = otorgar(
    p0,
    "tarea:t1:2026-11-30",
    { tipo: "tarea_Alta", texto: "Tarea" },
    AHORA,
  );
  assert.equal(efecto.jefe.dano, 15);
  assert.equal(p1.jefe.hp, vidaJefe(1) - 15);
  const { personaje: p2, efecto: e2 } = revertir(p1, "tarea:t1:2026-11-30", "Tarea", AHORA);
  assert.equal(p2.jefe.hp, vidaJefe(1));
  assert.equal(e2.jefe.dano, -15);
});

prueba("Jefe: vencerlo da premio una vez y se queda vencido", () => {
  let p = personajeInicial(AHORA);
  p = { ...p, jefe: { ...jefeActual(p, AHORA), hp: 10 } };
  const { personaje: p1, efecto } = otorgar(
    p,
    "habito:h1:2026-11-30",
    { tipo: "habito_completo", texto: "Leer", contador: "habitos" },
    AHORA,
  );
  assert.equal(efecto.jefe.vencido, true);
  assert.equal(efecto.xp, 10 + PREMIO_JEFE.xp);
  assert.equal(p1.contadores.jefes, 1);
  assert.ok(p1.logros.jefes_1);
  // Desmarcar no "revive" al jefe ni quita el premio del jefe
  const { personaje: p2 } = revertir(p1, "habito:h1:2026-11-30", "Leer", AHORA);
  assert.ok(p2.jefe.vencidoEn);
  assert.equal(p2.contadores.jefes, 1);
});

prueba("Jefe: el lunes llega uno nuevo y se recuerda el anterior", () => {
  let p = personajeInicial(AHORA);
  ({ personaje: p } = otorgar(p, "tarea:t1:2026-11-30", { tipo: "tarea_Baja", texto: "x" }, AHORA));
  const lunes = new Date(2026, 11, 7, 9, 0, 0);
  const nuevo = jefeActual(p, lunes);
  assert.equal(nuevo.semana, "2026-12-07");
  assert.equal(nuevo.hp, nuevo.hpMax);
  assert.notEqual(nuevo.id, p.jefe.id);
  assert.deepEqual(jefeAnterior(p, lunes), { nombre: p.jefe.nombre, vencido: false, semana: "2026-11-30" });
  ({ personaje: p } = otorgar(p, "tarea:t2:2026-12-07", { tipo: "tarea_Baja", texto: "y" }, lunes));
  assert.equal(p.jefe.semana, "2026-12-07");
  assert.equal(p.jefeAnterior.semana, "2026-11-30");
});

console.log(`\n${ok} pruebas OK`);
