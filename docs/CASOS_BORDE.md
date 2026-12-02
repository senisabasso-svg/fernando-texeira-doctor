# Casos borde — Consultorio Dr. Fernando Texeira Núñez

Auditoría de riesgos y escenarios límite del sistema vivo (`sistema/`).
Fecha: 2 de diciembre de 2026  
Fuente: revisión de código + grafo graphify (WhatsApp, Gemini/tools, agenda, admin, import, cobros).

Severidad:
- **P0** — puede corromper agenda, crear turnos de más o abrir agujeros de seguridad
- **P1** — falla en producción con frecuencia media o daña datos clínicos/plata
- **P2** — molesto, inconsistente o latente

---

## P0 — crítico

### 1. Webhook sin idempotencia (`wamid`) ni lock por sesión
| | |
|---|---|
| **Trigger** | Meta reentrega el mismo mensaje; el paciente manda “sí” dos veces; dos `after()` en paralelo |
| **Hoy** | POST hace ACK 200 y procesa después. `msg.id` se tipa y nunca se usa. No hay mutex por `wa:{phone}` |
| **Archivos** | `sistema/src/app/api/whatsapp/webhook/route.ts`, `sistema/src/lib/whatsapp.ts` |
| **Impacto** | Dos turnos reales, o un reschedule que cancela lo que acaba de crear la otra request |
| **Fix** | Unique/dedup por `wamid`; cola o lock por `sessionId` (un inbound a la vez) |

### 2. Firma de Meta no se verifica
| | |
|---|---|
| **Trigger** | Cualquiera POSTea un envelope Cloud API falso a `/api/whatsapp/webhook` |
| **Hoy** | No hay `X-Hub-Signature-256`. Middleware excluye todo `/api/` |
| **Archivos** | `sistema/src/app/api/whatsapp/webhook/route.ts`, `sistema/src/middleware.ts` |
| **Impacto** | Agenda basura o turnos a nombre de pacientes reales |
| **Fix** | Verificar HMAC del body crudo con App Secret **antes** de `after()` |

### 3. Side-effects de tools + fallback a otro modelo = doble reserva
| | |
|---|---|
| **Trigger** | Gemini llama `book_appointment` (ok); el round siguiente timeout/503/429; o se acaban `MAX_TOOL_ROUNDS` |
| **Hoy** | Si el modelo “busy”, el siguiente modelo arranca el historial original sin las function responses y puede volver a bookear |
| **Archivos** | `sistema/src/lib/gemini.ts` |
| **Impacto** | Turno duplicado; paciente recibe error aunque el turno ya existe |
| **Fix** | No cambiar de modelo después de un tool con side-effect; idempotency key en `bookAppointment` |

### 4. `HAS_EXISTING` invita a reagendar en el mismo turno de tools
| | |
|---|---|
| **Trigger** | Paciente ya tiene turno y pide otro día/hora |
| **Hoy** | `mode=new` devuelve `howToProceed: volvé a llamar con mode=reschedule`. El loop de tools corre sin mensaje nuevo del paciente |
| **Archivos** | `sistema/src/lib/agent-clinic.ts`, `sistema/src/clinic/clinicContext.ts` |
| **Impacto** | Se cancela el turno actual sin confirmación explícita (“cambialo”) |
| **Fix** | `reschedule`/`additional` solo con confirmación en el último mensaje de usuario; no sugerir “volvé a llamar ahora” |

### 5. `reschedule` cancela todos los futuros y no es atómico
| | |
|---|---|
| **Trigger** | Dos turnos vivos; “pasame el de martes al miércoles”. O el `create` falla después de cancelar |
| **Hoy** | Cancela **todos** los `upcoming` y luego crea; sin `$transaction` |
| **Archivos** | `sistema/src/lib/agent-clinic.ts` (`bookAppointment`, `cancelAppointmentsByIds`) |
| **Impacto** | Pierde turnos que no pedía mover; o se queda sin ninguno si el create falla |
| **Fix** | Cancelar solo el `appointmentId` elegido; transacción cancel+create |

### 6. Carrera admin + WhatsApp (TOCTOU de overlap)
| | |
|---|---|
| **Trigger** | Secretaria y WhatsApp (o dos WhatsApp) piden el mismo 14:00 |
| **Hoy** | `hasOverlap` / `findOverlap` leen y después `create`. Sin unique `(doctorId, startsAt)` |
| **Archivos** | `sistema/src/lib/agent-clinic.ts`, `sistema/src/app/actions/appointments.ts`, `sistema/prisma/schema.prisma` |
| **Impacto** | Dos filas solapadas en la misma silla |
| **Fix** | Constraint/exclusión por intervalo; re-check en la misma transacción; advisory lock |

### 7. `patientId` público no atado al WhatsApp
| | |
|---|---|
| **Trigger** | El modelo alucina o reusa un `patientId` del historial |
| **Hoy** | Si viene `patientId` y existe, no se chequea contra `contactPhone`. Además `phone` de la tool puede ganar a `contactPhone` |
| **Archivos** | `sistema/src/lib/agent-clinic.ts` |
| **Impacto** | Turno en la ficha de otra persona |
| **Fix** | En modo public, ignorar `patientId`/`phone` del modelo; usar solo `ctx.contactPhone` |

### 8. Secretos y admin con fallback de desarrollo
| | |
|---|---|
| **Trigger** | Deploy sin `JWT_SECRET` / `AUTH_SECRET` / `ADMIN_PASSWORD` |
| **Hoy** | Defaults `dev-change-me-in-production` y `Admin123!`; seed crea SiteAdmin con esa clave |
| **Archivos** | `sistema/src/lib/site-env.ts`, `sistema/src/lib/site-seed.ts` |
| **Impacto** | Panel `/admin` accesible con credenciales conocidas; JWT predecible |
| **Fix** | Fallar el boot en producción si faltan secretos; no sembrar password por defecto |

---

## P1 — alto

### 9. Match de paciente por `contains` + notas
| | |
|---|---|
| **Trigger** | Dos fichas con el mismo celular; o el número aparece en `notes` de otro |
| **Hoy** | `findPatientsByPhone` busca `contains` en phone, phoneLandline y notes; toma el más reciente |
| **Archivos** | `sistema/src/lib/agent-clinic.ts` |
| **Impacto** | HAS_EXISTING / turno / cancel en ficha equivocada |
| **Fix** | Igualdad sobre dígitos normalizados; no buscar en notes; desambiguar si hay más de uno |

### 10. Franja única 10:00–19:00 y solo 24 slots
| | |
|---|---|
| **Trigger** | “martes a las 17”; “lunes a las 11” |
| **Hoy** | Un solo bloque en Settings; knowledge dice horarios por día. `slots.slice(0, 24)` oculta la tarde |
| **Archivos** | `sistema/src/lib/agent-clinic.ts`, `sistema/src/lib/settings.ts` |
| **Impacto** | Ofrece huecos que el doctor no atiende; no lista los reales de la tarde |
| **Fix** | Horarios por día de semana; no truncar a 24 o paginar desde la hora pedida |

### 11. ACK 200 + `after()` best-effort → mensaje perdido
| | |
|---|---|
| **Trigger** | Isolate se duerme; Gemini supera el tiempo del proceso; cold start lento |
| **Hoy** | Meta ya recibió 200 → no reintenta. El catch solo loguea |
| **Archivos** | `sistema/src/app/api/whatsapp/webhook/route.ts` |
| **Impacto** | “sí, ese horario” se pierde; el paciente insiste y empeora #1 |
| **Fix** | Persist inbound antes del ACK; worker con retry |

### 12. `num()` ignora strings de Gemini
| | |
|---|---|
| **Trigger** | Flash Lite manda `"appointmentId": "41"`, `"durationMinutes": "60"` |
| **Hoy** | Solo acepta `typeof === 'number'` |
| **Archivos** | `sistema/src/lib/agent-tools.ts` |
| **Impacto** | Cancel falla; duración cae a 30 min y pisa el siguiente hueco |
| **Fix** | Coercionar `Number(args[k])` con validación |

### 13. Fechas relativas 100% LLM
| | |
|---|---|
| **Trigger** | “mañana”, “el martes”, “pasado” |
| **Hoy** | Solo se inyecta el reloj de clínica; no hay parser server-side |
| **Archivos** | `sistema/src/lib/gemini.ts`, `sistema/src/lib/tz.ts` |
| **Impacto** | Reserva el martes que viene vs hoy; weekday del chat ≠ fecha ISO |
| **Fix** | Tool `resolve_date` server-side con `CLINIC_TZ`; rechazar book si weekday ≠ fecha |

### 14. Overlap en doctor default, turno en doctor del paciente
| | |
|---|---|
| **Trigger** | Más de un `DOCTOR` activo |
| **Hoy** | Slots/overlap usan `defaultDoctorId()`; create guarda `patient.doctorId` |
| **Archivos** | `sistema/src/lib/agent-clinic.ts` |
| **Impacto** | Hueco “libre” en A, turno en B (ocupado) o al revés |
| **Fix** | Mismo `doctorId` para overlap, slots y persistencia |

### 15. Soft-delete de paciente deja turnos vivos
| | |
|---|---|
| **Trigger** | Baja de paciente con turnos futuros |
| **Hoy** | Solo marca `deletedAt` del paciente; la agenda sigue mostrando/bloqueando esos turnos |
| **Archivos** | `sistema/src/app/actions/patients.ts`, queries de agenda |
| **Impacto** | Fantasmas en agenda; huecos bloqueados |
| **Fix** | Cancelar turnos futuros en la misma transacción |

### 16. Import CSV: duplicados, historia, saldo, separador
| | |
|---|---|
| **Trigger** | Padrón sin cédula; Excel con `;`; columna `nro_historia` / saldo |
| **Hoy** | Sin documentId siempre create; historia solo a notes; saldo no crea Payment; parser solo coma |
| **Archivos** | `sistema/src/lib/patient-import.ts`, UI pacientes |
| **Impacto** | Duplicados; historia del Excel ≠ “N°” de la UI (`id`); deudores en 0 |
| **Fix** | Upsert por cédula/tel/historia; campo `historyNumber`; detectar `;`; saldo → comprobantes |

### 17. JWT del sistema no refresca rol ni `isActive`
| | |
|---|---|
| **Trigger** | Desactivar usuario o cambiar rol con sesión abierta |
| **Hoy** | JWT se escribe al login; middleware solo mira “hay cookie” |
| **Archivos** | `sistema/src/lib/auth.ts`, `sistema/src/middleware.ts`, `sistema/src/app/actions/users.ts` |
| **Impacto** | Usuario dado de baja sigue en agenda/cobros |
| **Fix** | Callback JWT relee `isActive`/`role`; o sesión corta + denylist |

### 18. Timezone inconsistente (dashboard vs agente)
| | |
|---|---|
| **Trigger** | Servidor en UTC (Railway); medianoche UY |
| **Hoy** | `nowInClinic()` + bounds de nuevo; `isWorkDay` usa `getDay()` del proceso; informes financieros con `Date` naive |
| **Archivos** | `sistema/src/lib/tz.ts`, home, agenda, informes |
| **Impacto** | “Hoy” del home ≠ `get_clinic_stats`; cobros en el mes/día incorrecto |
| **Fix** | Siempre instante real + `combineClinicDateTime` / `formatInTimeZone` |

### 19. Conteos del asistente admin incorrectos o truncados
| | |
|---|---|
| **Trigger** | “¿cuántos turnos tuvo X?” / “¿cuántos pacientes?” |
| **Hoy** | `total: rows.length` con `take` 40–80; year sin techo; phones vacíos cuentan |
| **Archivos** | `sistema/src/lib/agent-clinic.ts` (`adminListPatientAppointments`, `adminGetClinicStats`, …) |
| **Impacto** | El FAB miente frente al padrón y la agenda |
| **Fix** | `count()` real; `lt` fin de año/día; alinear con reloj de clínica |

### 20. Chat web público crea pacientes y puede usar `patientId`
| | |
|---|---|
| **Trigger** | `/api/chat` pide turno sin teléfono; o el modelo manda `patientId` |
| **Hoy** | Sin `contactPhone` siempre crea; mismo hueco de #7 |
| **Archivos** | `sistema/src/app/api/chat/route.ts`, `agent-clinic.ts` |
| **Impacto** | Padrón inflado; prompt injection mueve turnos ajenos |
| **Fix** | No crear sin teléfono; ignorar `patientId` en public; rate limit |

### 21. Estados de turno sin máquina de estados
| | |
|---|---|
| **Trigger** | Marcar No asistió sobre Atendido; reusar hueco tras no-show |
| **Hoy** | Cualquier status se acepta; NO_SHOW/ATTENDED siguen ocupando el slot |
| **Archivos** | `sistema/src/app/actions/appointments.ts`, `agenda-day-client.tsx` |
| **Impacto** | Estados contradictorios; hueco bloqueado sin política clara |
| **Fix** | Transiciones válidas; política explícita de NO_SHOW vs slot |

### 22. Pagos: se puede cobrar de más; deuda importada no existe
| | |
|---|---|
| **Trigger** | `amountReceived` > total; saldo solo en CSV |
| **Hoy** | No hay tope; deuda del dashboard es SUM sin HAVING > 0 |
| **Archivos** | `sistema/src/lib/billing.ts`, `payments.ts`, home |
| **Impacto** | Saldos absurdos; deudores del padrón no aparecen |
| **Fix** | Capear cobro ≤ total; importar saldos como pagos abiertos |

### 23. `pathAllowedForRole` allow-by-default + LAB en agenda
| | |
|---|---|
| **Trigger** | Ruta nueva sin guard; LAB entra a `/agenda` |
| **Hoy** | Nav desconocida → `true`; LAB tiene acceso clínico mutante |
| **Archivos** | `sistema/src/lib/nav.ts`, `roles.ts`, layout `(app)` |
| **Impacto** | LAB edita agenda; olvido de guard = fuga de datos |
| **Fix** | Deny-by-default; LAB solo lectura |

### 24. Historial corto, fotos y errores
| | |
|---|---|
| **Trigger** | Conversación larga de agendar; mensaje `[error]`; foto sin caption |
| **Hoy** | `take: 8` ChatLogs; errores excluidos del historial |
| **Archivos** | `sistema/src/lib/whatsapp.ts` |
| **Impacto** | Se pierde nombre/slot acordado; retry no “ve” la confirmación previa |
| **Fix** | Estado de booking fuera del chat; historial más largo o resumido |

### 25. Confirmación verbal vs tool: solo prompt
| | |
|---|---|
| **Trigger** | Primer mensaje “quiero turno martes 14” |
| **Hoy** | Flujo listar→proponer→OK→book no está en código; puede bookear de una |
| **Archivos** | `gemini.ts`, `clinicContext.ts`, `agent-clinic.ts` |
| **Impacto** | Turno sin “sí” explícito; dos books en el mismo round |
| **Fix** | Gate en código: book solo tras confirmación o slot previamente ofrecido |

---

## P2 — medio / latente

### 26. Texto vacío y tipos no soportados
Reacciones, audio, stickers → mensaje genérico o ruido. Audio (muy usado) no agenda.

### 27. Send de WhatsApp falla después de mutar
Orden: tools → texto → ChatLog → send. Si Graph API falla, el turno existe y el paciente no ve nada. Sin retry ni tope 4096 chars.

### 28. Paciente nuevo vs existente (placeholders)
Sin teléfono normalizable se crean fichas `Paciente` / `WhatsApp` / `—`. Nombre solo se actualiza si la ficha es placeholder.

### 29. `isWorkDay` / fechas imposibles / sin grilla al bookear
`getDay()` del proceso; `2026-02-31` pasa el regex; `14:07` se crea aunque la grilla sea de 15 min.

### 30. `mode=additional` sin tope
Cada “sí” extra suma otro turno.

### 31. Asimetría `listUpcoming` vs `list_my_appointments`
Upcoming usa `now - 60s`; listado desde 00:00 de hoy. Puede confundir al modelo.

### 32. `server/` legacy
Copia vieja del webhook/Gemini sin tools. Riesgo si algún deploy todavía lo apunta.

### 33. Grilla semanal UI fija a 30 minutos
Aunque `defaultSlotMinutes` sea 15/20 (`calendar-board.tsx`).

### 34. Calendario en TZ del browser
Admin fuera de Uruguay ve el turno en otro día.

### 35. “Mañana” en agenda del día / `shiftDate` vía UTC
`toISOString().slice(0,10)` puede correr la fecha.

### 36. `forceOverlap` solo en UI admin
El agente no puede forzar; política desigual.

### 37. Informe pacientes cuenta SCHEDULED/NO_SHOW
“Más consultas” no filtra solo ATTENDED.

### 38. Chat logs admin: stats sobre muestra
Totales de temas sesgados (sample 2000 / página 40).

### 39. N+1 al listar huecos
Un `findFirst` por cada cuarto de hora → latencia del bot / timeout 28 s.

### 40. Búsqueda de pacientes truncada
Combos `take: 12` / agente `take: 10` con homónimos.

### 41. Dos admins: `User` (NextAuth) vs `SiteAdmin` (JWT)
Landing `/admin` ≠ sistema interno; roles del consultorio no aplican al knowledge/assets.

### 42. `/api/health` expone si hay Gemini
Info menor de configuración.

### 43. Usuario soft-deleted: unique de email bloquea el alta
Recrear email dado de baja → P2002.

### 44. Ordenar pacientes por saldo / último turno
Carga todos los IDs del padrón → timeout con miles de filas.

### 45. ChatLog sin retención
Cada turno de WA (incl. fotos) queda en Postgres; privacidad a largo plazo.

---

## Prioridad de remediación sugerida

1. Idempotencia `wamid` + lock por sesión  
2. Firma HMAC de Meta  
3. No cambiar de modelo tras side-effect + idempotencia de book  
4. `reschedule` atómico de un solo turno + confirmación explícita  
5. Unique/lock de slot (anti-carrera admin ↔ WA)  
6. Secretos sin fallback en producción  
7. TZ único + conteos del agente/home  
8. Import historia/cédula/CSV  
9. JWT `isActive` + deny-by-default  

---

## Mapa rápido del camino vivo

| Pieza | Rol |
|---|---|
| `sistema/src/app/api/whatsapp/webhook/route.ts` | ACK 200 + `after()` |
| `sistema/src/lib/whatsapp.ts` | inbound, historial, send, imágenes |
| `sistema/src/lib/gemini.ts` | clock, tools loop, timeouts, fallback de modelos |
| `sistema/src/lib/agent-tools.ts` | dispatch public/admin, `num()`/`str()` |
| `sistema/src/lib/agent-clinic.ts` | pacientes, slots, HAS_EXISTING, book/cancel, stats |
| `sistema/src/clinic/clinicContext.ts` | reglas (solo prompt) |
| `sistema/src/lib/tz.ts` | `America/Montevideo` |
| `sistema/src/app/actions/appointments.ts` | CRUD agenda admin |
| `sistema/src/lib/patient-import.ts` | import CSV |
| `server/src/routes/whatsapp.ts` | copia deprecada / riesgo si sigue deployada |

---

*Documento generado a partir de la auditoría de casos borde. No incluye cambios de código; es inventario para priorizar parches.*
