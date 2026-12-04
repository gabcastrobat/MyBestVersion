// Sin React Compiler en este archivo: memoiza con hooks, y estos widgets
// no son componentes de React Native (la librería los llama como funciones
// sueltas y un hook ahí revienta con "Invalid hook call").
"use no memo";

import { FlexWidget, TextWidget } from "react-native-android-widget";
import { colors } from "../constants/colors";
import { fraseRacha, textoDias } from "../racha/calculo";

// Diseños de los widgets de la pantalla de inicio (Android).
//
// OJO: esto NO es React Native. Son componentes de react-native-android-widget
// que se convierten en vistas nativas del launcher: solo FlexWidget,
// TextWidget, etc., sin hooks ni estado. Cada vez que algo cambia se vuelven
// a dibujar enteros (ver widgets/actualizar.js).

const C = {
  fondo: colors.card,
  hueco: colors.input,
  texto: colors.text,
  suave: colors.textSecondary,
  fuego: colors.warning,
  ok: colors.success,
  acento: colors.accent,
};

const DIA_LETRA = ["D", "L", "M", "M", "J", "V", "S"];

function letraDe(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  return DIA_LETRA[new Date(a, m - 1, d).getDay()];
}

/** Sin sesión: los datos se borraron al salir, no hay nada que mostrar. */
function SinSesion() {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Abrir MyBestVersion para iniciar sesión"
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: C.fondo,
        borderRadius: 22,
        padding: 14,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <TextWidget text="🔥" style={{ fontSize: 26 }} />
      <TextWidget
        text="Abre la app e inicia sesión"
        style={{ fontSize: 12, color: C.suave, textAlign: "center", marginTop: 6 }}
      />
    </FlexWidget>
  );
}

/** Número grande de la racha + "días". */
function Contador({ racha, tamano = 40 }) {
  return (
    <FlexWidget style={{ flexDirection: "row", alignItems: "flex-end" }}>
      <TextWidget
        text={String(racha.actual)}
        style={{
          fontSize: tamano,
          fontWeight: "700",
          // Naranja si hoy ya sumaste (la racha "arde"); blanco si falta
          color: racha.hoyHecho ? C.fuego : C.texto,
        }}
      />
      <TextWidget
        text={racha.actual === 1 ? " día" : " días"}
        style={{ fontSize: 13, color: C.suave, marginBottom: Math.round(tamano / 6) }}
      />
    </FlexWidget>
  );
}

/** Los últimos 7 días como puntitos (lleno = sumaste ese día). */
function Semana({ semana, conLetras = false }) {
  return (
    <FlexWidget style={{ flexDirection: "row", flexGap: 5 }}>
      {semana.map((d) => (
        <FlexWidget key={d.fecha} style={{ alignItems: "center" }}>
          <FlexWidget
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: d.activo ? C.fuego : C.hueco,
            }}
          />
          {conLetras ? (
            <TextWidget
              text={letraDe(d.fecha)}
              style={{ fontSize: 9, color: C.suave, marginTop: 2 }}
            />
          ) : null}
        </FlexWidget>
      ))}
    </FlexWidget>
  );
}

function Estado({ racha }) {
  const texto = racha.hoyHecho
    ? "✓ Hoy ya sumaste"
    : racha.enPeligro
      ? "⚠ Falta hoy"
      : "Arranca hoy";
  return (
    <TextWidget
      text={texto}
      style={{
        fontSize: 12,
        fontWeight: "600",
        color: racha.hoyHecho ? C.ok : racha.enPeligro ? C.fuego : C.suave,
      }}
    />
  );
}

/**
 * Widget chico (2×2): la racha.
 * @param {{ estado: object }} props  de storage/racha.js → getEstadoRacha()
 */
export function WidgetRacha({ estado }) {
  if (!estado.conSesion) return <SinSesion />;
  const { racha } = estado;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`Racha de ${textoDias(racha.actual)}. ${fraseRacha(racha)}`}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: C.fondo,
        borderRadius: 22,
        padding: 14,
        justifyContent: "space-between",
      }}
    >
      <TextWidget text="🔥 Racha" style={{ fontSize: 13, color: C.suave }} />
      <Contador racha={racha} />
      <Semana semana={estado.semana} />
      <Estado racha={racha} />
    </FlexWidget>
  );
}

/** Barra de avance con pesos (sin conocer el ancho real del widget). */
function Barra({ hechos, total }) {
  const faltan = Math.max(total - hechos, 0);
  return (
    <FlexWidget
      style={{
        flexDirection: "row",
        width: "match_parent",
        height: 6,
        borderRadius: 3,
        backgroundColor: C.hueco,
      }}
    >
      {hechos > 0 ? (
        <FlexWidget
          style={{ flex: hechos, height: 6, borderRadius: 3, backgroundColor: C.ok }}
        />
      ) : null}
      {faltan > 0 ? <FlexWidget style={{ flex: faltan, height: 6 }} /> : null}
    </FlexWidget>
  );
}

/**
 * Widget mediano (4×2): racha + avance de hoy + lo que falta.
 * @param {{ estado: object, privado: boolean, alto: number }} props
 *   privado: el bloqueo con huella está activo → no se muestran nombres
 *   alto: alto del widget en dp (más alto = más pendientes en la lista)
 */
export function WidgetHoy({ estado, privado, alto }) {
  if (!estado.conSesion) return <SinSesion />;
  const { racha, hechos, total, pendientes } = estado;
  const cuantos = alto >= 180 ? 4 : alto >= 140 ? 3 : 2;
  const visibles = privado ? [] : pendientes.slice(0, cuantos);
  const resto = pendientes.length - visibles.length;

  let titular;
  if (total === 0) titular = "Nada para hoy todavía";
  else if (hechos >= total) titular = "¡Día completado! 🥊";
  else titular = `Hoy: ${hechos} de ${total}`;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`Racha de ${textoDias(racha.actual)}. ${titular}`}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: C.fondo,
        borderRadius: 22,
        padding: 14,
        flexDirection: "row",
        flexGap: 14,
      }}
    >
      {/* Izquierda: la racha */}
      <FlexWidget style={{ height: "match_parent", justifyContent: "space-between" }}>
        <TextWidget text="🔥 Racha" style={{ fontSize: 13, color: C.suave }} />
        <Contador racha={racha} tamano={36} />
        <Semana semana={estado.semana} conLetras />
      </FlexWidget>

      {/* Derecha: hoy (tocar abre Hábitos) */}
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: "mybestversion://rutinas" }}
        accessibilityLabel="Abrir tus hábitos"
        style={{ flex: 1, height: "match_parent" }}
      >
        <TextWidget
          text={titular}
          maxLines={1}
          style={{ fontSize: 15, fontWeight: "700", color: C.texto, marginBottom: 6 }}
        />
        {total > 0 ? <Barra hechos={hechos} total={total} /> : null}
        <FlexWidget style={{ marginTop: 8, flexGap: 3 }}>
          {visibles.map((nombre, i) => (
            <TextWidget
              key={`${i}-${nombre}`}
              text={`○  ${nombre}`}
              maxLines={1}
              truncate="END"
              style={{ fontSize: 12, color: C.texto }}
            />
          ))}
          {resto > 0 ? (
            <TextWidget
              text={
                privado
                  ? `${resto} pendiente${resto === 1 ? "" : "s"}`
                  : `+ ${resto} más`
              }
              style={{ fontSize: 12, color: C.suave }}
            />
          ) : null}
          {total > 0 && pendientes.length === 0 ? (
            <TextWidget text={fraseRacha(racha)} maxLines={2} style={{ fontSize: 12, color: C.suave }} />
          ) : null}
          {total === 0 ? (
            <TextWidget
              text="Agrega un hábito o una tarea"
              style={{ fontSize: 12, color: C.suave }}
            />
          ) : null}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
