import { Platform, Share } from "react-native";
import almacen, { clavesSincronizadasLocales } from "./almacen";

// "Exportar mis datos": un JSON con todo lo que se sincroniza (hábitos,
// tareas, bitácoras, comidas, gastos, personaje...). Sirve de respaldo y
// para llevarte tus datos a otro lado.
//
// expo-file-system y expo-sharing son nativos: si el build instalado todavía
// no los trae (hay que recompilar), se usa el menú de compartir de React
// Native con el texto, que alcanza para respaldos pequeños.

function cargar(nombre) {
  try {
    if (nombre === "fs") return require("expo-file-system");
    if (nombre === "sharing") return require("expo-sharing");
  } catch {
    return null;
  }
  return null;
}

// Sobre ~300 KB el texto plano por el menú de compartir de Android puede fallar
const MAX_TEXTO = 300 * 1024;

/** Junta todas las claves sincronizadas en un objeto listo para JSON. */
export async function armarRespaldo() {
  const claves = await clavesSincronizadasLocales();
  const pares = await almacen.multiGet(claves);
  const datos = {};
  for (const [k, v] of pares) {
    if (v == null) continue;
    try {
      datos[k] = JSON.parse(v);
    } catch {
      datos[k] = v;
    }
  }
  return {
    app: "MyBestVersion",
    version: 1,
    exportadoEn: new Date().toISOString(),
    datos,
  };
}

/**
 * Arma el respaldo y abre el menú de compartir (o descarga el archivo en web).
 * Lanza un Error con mensaje legible si no se pudo.
 */
export async function exportarDatos() {
  const respaldo = await armarRespaldo();
  const texto = JSON.stringify(respaldo, null, 2);
  const nombre = `mybestversion-${respaldo.exportadoEn.slice(0, 10)}.json`;

  if (Platform.OS === "web") {
    const blob = new Blob([texto], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const fs = cargar("fs");
  const sharing = cargar("sharing");
  if (fs && sharing && (await sharing.isAvailableAsync().catch(() => false))) {
    const archivo = new fs.File(fs.Paths.cache, nombre);
    if (archivo.exists) archivo.delete();
    archivo.create();
    archivo.write(texto);
    await sharing.shareAsync(archivo.uri, {
      mimeType: "application/json",
      UTI: "public.json",
      dialogTitle: "Exportar mis datos",
    });
    return;
  }

  if (texto.length > MAX_TEXTO) {
    throw new Error(
      "Tus datos son muy grandes para compartirlos como texto. Actualiza la app para exportarlos como archivo.",
    );
  }
  await Share.share({ title: nombre, message: texto });
}
