---
name: diseno-conductual-finanzas
description: Diseño conductual ético para que una familia pase de entender su plan financiero a dar el primer paso y volver hasta completarlo. Úsala al diseñar el "mueve a actuar", nudges, recordatorios de los días siguientes (día 3, día 30), el primer paso, o al revisar si un flujo es manipulador.
---

# Diseño conductual para que la familia actúe

Objetivo: que la familia **dé un primer paso concreto y vuelva hasta darlo**, sin manipularla. Es dinero real de personas reales: la ética no es opcional.

## 1. Definir la conducta antes de diseñar
Una conducta buena es observable, medible y única. "Que se involucren más" no sirve.
- Mal: "Que mejoren su seguro".
- Bien: "Que Timothy y Melanie pidan un presupuesto de seguro de vida esta semana".
- Bien: "Que Michael decida cuánto del dinero de la entrada separa de sus inversiones antes de enero".
Pregunta de control: ¿qué haría físicamente la persona que confirme que ha pasado?

Fuente del primer paso: `score.top_moves` (cada uno trae acción, esfuerzo y cuánto sube el score) y las recomendaciones de `narrative.summary_recommendations`. Elegir UNO.

## 2. Diagnosticar barreras (por qué no lo harían)
- **Atención**: no lo notan o se olvidan. Evitan información que les genera ansiedad (muy común con el dinero).
- **Sobrecarga**: demasiadas opciones, términos raros, compromisos difusos. Un plan con 8 recomendaciones paraliza.
- **Statu quo**: no hacer nada parece seguro; el coste de esperar es invisible.
- **Motivación**: no conectan la acción con algo que les importe (persona.md D6: protección, libertad, deber…).
- **Pareja**: dos personas con perfiles distintos (D4, D5) sin un momento para decidir juntas.

## 3. Intervenciones (marco EAST: fácil, atractivo, social, a tiempo)
**Fácil**
- Un solo siguiente paso visible; el resto, después.
- Trocear: "solo esta semana: pide un presupuesto", no "contrata un seguro".
- Dejar hecho lo que se pueda: borrador del email al asesor, la pregunta para el seguro, el recordatorio en el calendario.
- Intenciones de implementación: "¿Cuándo y dónde lo harás?" → "El sábado después de desayunar, desde el móvil".

**Atractivo**
- Conectar con su motivación (D6) y con su vida: "para que Liam y Josh estén cubiertos", no "ratio de mortalidad".
- Hacer visible el coste de esperar con SUS cifras (p. ej., intereses de la tarjeta frente a lo que rinde su efectivo, si ambas cifras están en el caso).
- Progreso visible: el score que sube con cada paso (`score_before → score_after`), efecto del gradiente de meta.

**Social**
- Diseñar para la pareja: cada uno ve su parte y hay un momento para decidir juntos.
- Compromiso compartido: lo deciden y se lo dicen el uno al otro o al asesor.

**A tiempo**
- Aprovechar momentos de cambio y alertas reales: la casa en enero, la universidad en agosto, inicio de mes o de año (efecto "nuevo comienzo").
- Días siguientes: día 1 resumen de una frase; día 3 respuesta a la duda más probable de su persona; día 7 recordar el paso con el esfuerzo que requiere; día 30 ver el progreso o retomar sin culpa.

## 4. Ética (comprobar en cada propuesta)
- Nada de urgencia falsa, cuentas atrás inventadas ni miedo exagerado.
- Nada de cifras que no estén en el plan. Si se ilustra algo, decir que es ilustrativo.
- La opción de "ahora no" o "prefiero hablarlo con mi asesor" es siempre visible y respetable.
- Explicar por qué se recomienda algo; el usuario puede ver el detalle.
- No es asesoramiento financiero: la experiencia explica el plan de Sherpas y lleva al asesor, no lo sustituye en decisiones.
- Prueba: ¿estaría cómoda la familia si viera exactamente por qué diseñamos así este mensaje?

## 5. Medir
Para cada intervención: conducta objetivo, hipótesis ("si X, más familias harán Y porque Z"), métrica (p. ej., % que agenda el paso, % que vuelve el día 3) y cómo se mostraría en la demo.

## Formato de salida
1. Conducta objetivo (una frase). 2. Barreras principales de ESTA familia, con referencia a su persona.md. 3. 2–4 intervenciones, cada una con mecanismo y cómo se ve en la interfaz. 4. Secuencia de los días siguientes. 5. Revisión ética. 6. Métrica.
