// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";

// El perfil (nombre, teléfono...) se sincroniza; la FOTO no: es un archivo de
// este teléfono y su ruta no sirve en otro. Por eso vive en una clave aparte
// que no está en CLAVES_SINCRONIZADAS.
const KEY = "perfil";
const KEY_FOTO = "perfil_foto";

const VACIO = { nombre: "", email: "", telefono: "" };

export async function getPerfil() {
  const [data, fotoLocal] = await Promise.all([
    AsyncStorage.getItem(KEY),
    AsyncStorage.getItem(KEY_FOTO),
  ]);
  const { foto: fotoVieja, ...perfil } = data ? JSON.parse(data) : VACIO;

  // Versiones anteriores guardaban la foto dentro del perfil sincronizado.
  // Se pasa a la clave local y se quita del perfil (así deja de viajar).
  if (fotoVieja !== undefined) {
    if (fotoVieja && !fotoLocal) await AsyncStorage.setItem(KEY_FOTO, fotoVieja);
    await AsyncStorage.setItem(KEY, JSON.stringify(perfil));
    return { ...VACIO, ...perfil, foto: fotoLocal || fotoVieja || null };
  }
  return { ...VACIO, ...perfil, foto: fotoLocal || null };
}

export async function savePerfil({ foto, ...perfil }) {
  await AsyncStorage.setItem(KEY, JSON.stringify(perfil));
  if (foto) await AsyncStorage.setItem(KEY_FOTO, foto);
  else await AsyncStorage.removeItem(KEY_FOTO);
  return { ...VACIO, ...perfil, foto: foto || null };
}
