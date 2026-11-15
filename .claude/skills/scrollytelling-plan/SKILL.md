---
name: scrollytelling-plan
description: Diseñar e implementar historias guiadas por scroll (scrollytelling, gráficos sticky, transiciones de datos, parallax) para contar un plan financiero como un relato. Úsala cuando se pida scrollytelling, una historia visual de datos, Scrollama, GSAP ScrollTrigger, sticky graphics o decidir entre scroll, stepper o gráfico estático.
---

# Scrollytelling de datos

Adaptado y condensado de la skill "scrollytelling-and-parallax-data-visualization" de openai/plugins (licencia MIT), con una sección propia para planes financieros.

## Principio
El scroll forma parte de la explicación, no es solo navegación. Respetar el scroll nativo y que cada escena funcione como imagen fija. El parallax y la animación solo se usan si reducen el coste de entender algo (cambio de estado, paso del tiempo, acumulación, comparación). Nunca como decoración.

## Elegir formato
- **Scroll**: la lectura natural es hacia abajo y revelar por etapas ayuda a seguir una cronología o un mecanismo; los estados tienen sentido aunque se haga scroll rápido o hacia atrás.
- **Stepper** (anterior/siguiente): los estados son discretos, importa compararlos exactamente, poder repetir o saltar a un paso, o saber cuánto dura.
- **Estático / small multiples**: todos los estados se pueden comparar a la vez y el movimiento no aporta evidencia.
Decirlo explícitamente: por qué scroll y qué se perdería con un formato más simple.

## Técnicas
Secuencia de gráficos (el visual fijo cambia entre fotogramas clave) · Transición animada (el gráfico se interpola entre estados: la transformación es la evidencia) · Pan y zoom · Moviescroller (el scroll avanza vídeo o cámara) · Show-and-play (sin audio sorpresa) · Parallax (solo si la profundidad aclara escala o contexto) · Sticky lado a lado (escritorio) · Sticky superpuesto · Fallback apilado en móvil.

## Contrato de escena (modelar como datos antes de tocar librerías)
| Campo | Para qué |
|---|---|
| id | identificador estable (test, analítica) |
| readerText | texto visible |
| takeaway | la afirmación que la escena demuestra |
| dataLayers | capas visibles / atenuadas / resaltadas |
| annotationState | etiquetas, callouts, fuente, salvedades |
| transform | zoom, pan, interpolación del gráfico |
| triggerRange | rango de progreso con nombre, no números mágicos |
| motionVerb | revelar, comparar, acumular, transformar, resaltar |
| reducedMotion | fotograma fijo o pasos numerados |
| staticFrame | estado para captura/exportación que conserva la afirmación |

Checklist: el primer fotograma dice de qué va, qué afirma y que hay más. Una sola tarea por escena. El texto no tapa la evidencia que describe. Hay indicador de progreso. Móvil tiene un camino diseñado, no un escritorio encogido. Unidades, fechas y salvedades junto al dato.

Señales de alarma: scrolljacking o snap obligatorio; parallax espectacular sin datos; valores clave visibles solo durante una transición; texto y gráfico contando historias distintas; zona fija donde nada parece moverse.

## Stack (el más ligero que funcione)
1. CSS `position: sticky` + scroll nativo para fijar.
2. IntersectionObserver o **Scrollama** para disparar pasos.
3. CSS ScrollTimeline/ViewTimeline para transform/opacidad simples.
4. Motion `useScroll` (React) o **GSAP ScrollTrigger** para coreografías complejas.
5. D3/SVG para marcas de datos y anotaciones; Canvas solo si hay muchísimos puntos.

Reglas: separar estado de scroll (escena, dirección, progreso) del render. Precalcular rangos en resize. Animar solo transform y opacity. Listeners pasivos y requestAnimationFrame. Reservar dimensiones de medios. En móvil, medir `window.innerHeight` en lugar de fiarse de `vh`. Respetar `prefers-reduced-motion` con fotogramas fijos. Probar scroll rápido, hacia atrás, girar el móvil y teclado.

## Aplicado a un plan financiero (Sherpas)
- **Un hilo, no un informe**: la historia sigue la pregunta de la familia (p. ej., "¿podemos comprar la casa y jubilarnos a los 58?"), no las secciones del PDF.
- **Primera escena = su vida, no números**: nombres, edades y objetivos (`case.household`, `goals`). La primera cifra aparece cuando ya importa.
- **La proyección como columna vertebral**: `projections.yearly` es un gráfico de líneas que se va revelando año a año; los hitos (`goals`, alertas de transición de `persona.md`) son anotaciones que aparecen al llegar a su año.
- **Mostrar la tensión**: una escena por tensión (T1, T2…): dos objetivos compitiendo por el mismo dinero, como dos barras o dos líneas que se separan.
- **Cerrar con un paso**: la última escena es una sola acción de `score.top_moves` con su efecto (`score_before → score_after`), no una lista.
- **Doble profundidad**: texto llano por defecto y un "ver el detalle" para el experto, en vez de dos versiones.
- **Solo cifras del caso**: cada número en pantalla sale de un campo del JSON; nada calculado a ojo.
- **Cada miembro de la familia**: si hay dos adultos, que cada uno vea su parte (sus edades de jubilación, su perfil de riesgo).

## Entregables esperados
Justificación del formato, técnica elegida, recorrido de escenas con contratos, stack y por qué, comportamiento en móvil y con movimiento reducido, y criterios de aceptación del primer fotograma, los clave y el final.
