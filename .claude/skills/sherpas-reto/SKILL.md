---
name: sherpas-reto
description: Reglas, datos y patrones de código del Hackathon UPV 2026 de Sherpas ("Bring the plan to life"). Úsala siempre que se escriba código, se diseñe la experiencia o se usen datos de las familias Weah, Carter, Johnson o Lewis.
---

# Reto Sherpas: Bring the plan to life

Hackathon Sherpas x UPV Sigma Data Club, 12–19 nov 2026. Repo base: SherpasEngineering/hackathon-upv-2026.

## El reto en una frase
Llevar a una familia desde su plan financiero (ya calculado por Sherpas) hasta **entenderlo y querer actuar**, como tener un asesor en la sala o mejor. Sherpas YA tiene tours guiados y un chat sobre el plan: si la idea es solo eso, puntúa bajo en creatividad.

## Criterios (100 pts)
Engancha 20 · Se entiende 20 (novato y experto) · Mueve a actuar 20 (y vuelven hasta hacerlo) · Personal 15 (la familia y cada miembro) · Creatividad 15 · Idea del viernes 10.
Clavar cada cifra NO puntúa. Bonus: los días después (dudas el día 3 o el día 30).

## Fechas
- Vie 13/11 22:00: idea, una página en puntos (qué, por qué, qué descartamos y por qué).
- Mié 18/11 23:59: repo público, MVP (link o pasos en README), vídeo 2 min, ½–1 página.
- Jue 19/11 12:45: pitch de 2 min.

## Regla de oro de los datos
Usar SOLO cifras que estén en los datos del caso. Nunca inventar números ni calcular ratios nuevos sin decirlo. Todo prompt de LLM debe incluir: "Usa solo las cifras del plan; si no está, dilo".

## Dónde están los datos
`cases/<id>/` con id ∈ `timothy-melanie-weah`, `michael-carter`, `daniel-emily-johnson`, `samantha-lewis`. Preferir estos JSON al MCP para la demo (no caducan).

### financial-health.json
- `case.household[]`: first_name, role (client/co_client/child), age, retirement_age, risk_profile. `case.city/state`.
- `score`: published_score, band, message, `pillars[]` {pillar, score, points_shown_in_app}, `top_moves[]` {title, action, effort, target_amount, score_before, score_after, lifts_a_cap}, explainer.
- `goals.goalsSummary[]` {amount, goalType, value}; `profile.goals[]` {name, type, amount, frequency, yearly_costs}.
- `profile`: incomes, expenses, accounts, other_assets, liabilities, insurance.
- `narrative`: summary_main, summary_recommendations, y por área `*_short_observations` / `*_what_to_look_into` (retirement, assets, debt, savings, protection_*).
- `key_metrics`: cashflowStatement, netWorthStatement, protection, debtManagement, ratios… (grande, coger solo lo necesario).
- `projections.yearly[]`: year, age_client, age_co_client, net_worth, net_worth_todays_dollars, total_debts, investable_assets, net_worth_needed.

### investment-analysis.json
`narrative.*` (summary_main, portfolio_today_*, recommendations_*), `positions[]`, `analysis.events[]` (eventos de mercado), `key_metrics` (muy grande).

### persona.md (Markdown)
D0 riqueza · D1 etapa vital · D2 complejidad · D3 gravedad de gaps · D4 riesgo (a declarado, b revelado, c inferido) · D5 estilo de decisión · D6 motivación · alertas de transición · preocupaciones objetivas O1… · tensiones T1… Ninguna familia tiene preocupaciones subjetivas recogidas: oportunidad de preguntarlas.

## Las familias
| id | Score | Tensión | Decisión / motivación |
|---|---|---|---|
| timothy-melanie-weah | 60 | $150k de efectivo ocioso vs tarjeta $18k al 18 % y $1,1M de déficit de seguro de vida | Colaboradores, perfiles de riesgo distintos · Protección |
| michael-carter | 26 | Entrada de $113k para casa en ene 2027 vs jubilarse a los 58; dinero se agota a los 85 | Colaborador · Libertad |
| daniel-emily-johnson | 52 | $15k/año de margen para jubilación ($0 en 401k), colchón, seguros y tarjeta al 24,9 % | Dual (Emily ahorra, Daniel tiene deudas) · Protección |
| samantha-lewis | 82 | Score alto pero ahorros se agotan a los 73; universidad ya en marcha; casa en 2030 | Validadora · Deber |

## Infraestructura
`.env` (nunca en git ni en el navegador): `MCP_URL`, `MCP_TOKEN` (personal, 72 h), `LLM_PROXY_URL` (sin /v1), `TEAM_KEY`.
- Texto: OpenAI SDK con `baseURL = LLM_PROXY_URL + "/v1"`.
- Voz realtime: WebSocket desde el backend a `wss://…/v1/realtime?model=…`, PCM16 24 kHz. `gpt-live-1` usa `/v1/live/sessions` (otro protocolo).
- TTS/STT ElevenLabs: `/v1/audio/speech` y `/v1/audio/transcriptions` vía proxy. Tope $1,40 en total.
- MCP: herramientas `list_cases` y `get_case({caseId, part?, section?})`.
- Gasto: `GET /key/info` → info.spend, info.max_budget.

## Modelos (siempre por variable de entorno)
- `MODEL_TEXT`: dev `deepseek-flash` o `gemini-3.5-flash-lite`; demo `gpt-5-mini` (max_tokens ≥ 1000 o omitirlo).
- `MODEL_VOICE`: dev `gpt-realtime-2.1-mini`; demo `gemini-3.8-live` o `gpt-live-1` ($0,05/min). `gpt-realtime-2.1` es el más caro ($32/$64 por M tokens de audio): solo si hay saldo.
- `MODEL_TTS`: `eleven-flash-v2.5` (el más barato). En desarrollo, mocks de audio.
Antes de escribir código que llame a modelos, decir qué modelo se configura y si es de desarrollo.

## Límites: 60 RPM y 4 concurrentes (una sesión de voz abierta ocupa 1 de los 4)
Todo cliente debe llevar semáforo de 4 y backoff exponencial en 429/5xx.

```js
// Node: limitador + backoff
import pLimit from "p-limit";
const limit = pLimit(Number(process.env.MAX_CONCURRENCY || 3)); // deja 1 libre para la voz
export const withRetry = (fn, tries = 5) => limit(async () => {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      const s = e?.status ?? e?.response?.status;
      if (i >= tries - 1 || (s && s !== 429 && s < 500)) throw e;
      await new Promise(r => setTimeout(r, Math.min(30000, 1000 * 2 ** i) + Math.random() * 300));
    }
  }
});
```

```python
# Python: asyncio.Semaphore + backoff
import asyncio, random
sem = asyncio.Semaphore(int(os.getenv("MAX_CONCURRENCY", "3")))
async def with_retry(fn, tries=5):
    async with sem:
        for i in range(tries):
            try: return await fn()
            except Exception as e:
                s = getattr(e, "status_code", None)
                if i == tries - 1 or (s and s != 429 and s < 500): raise
                await asyncio.sleep(min(30, 2 ** i) + random.random() * 0.3)
```

Cachear en disco las respuestas de LLM que dependan solo del caso (resúmenes, guiones): misma familia → mismo texto, cero coste repetido.

## Seguridad
- Claves solo en el backend. El frontend habla únicamente con nuestro backend.
- Antes de cualquier `git add`/`commit`: comprobar que `.env` está en `.gitignore` y que ningún fichero contiene los valores del `.env`.
- Nada de claves en capturas ni en el vídeo.
