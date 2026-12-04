# Plan senior de remediación — Auditoría integral Texeira

**Fuente:** *Auditoría integral — Consultorio Dr. Fernando Texeira Núñez* (3–4 dic 2026)  
**Alcance:** 34 hallazgos (2 críticos, 10 altos, 17 medios, 5 bajos) + 3 informativos  
**Sistemas:** administrativo Railway (`sistema/`) · sitio público Pages (`src/`) · agente IA  

---

## 1. Diagnóstico ejecutivo

El núcleo operativo (agenda, padrón, historial de conversaciones, concurrencia de reservas) **funciona**. Lo que no puede seguir es:

1. **Autorización del agente en el prompt**, no en las tools (`cancel_appointment` acepta un `phone` arbitrario del modelo).
2. **Formulario Agenda público** que confirma reservas sin persistir (`src/components/Agenda.tsx`).
3. **Configuración duplicada** (settings admin ≠ ficha agente ≠ hardcode del sitio) → horarios/duración inconsistentes.
4. **Datos migrados degradados** (teléfonos concatenados ~25% muestra; catálogos duplicados; categorías sin asignar).

**Principio de remediación:**  
> Toda decisión de identidad, agenda o dinero se resuelve en backend con códigos tipificados. El LLM solo redacta a partir de esos códigos.

Evidencia en código (confirmada al armar este plan):

| Hallazgo | Evidencia |
|---|---|
| BUG-01 | `cancel_appointment` usa `str('phone') \|\| ctx.contactPhone` → el modelo puede pasar el teléfono de la víctima (`sistema/src/lib/agent-tools.ts`) |
| BUG-02 | `Agenda.tsx` hace `setConfirmed(...)` local; texto “Reserva registrada (demo)” |
| BUG-04 | `hasOverlap` / `findOverlapInTx` ya usan solapamiento de intervalos; el fallo probable es que el modelo **ofrece slots sin whitelist de la tool** o settings de bloque único 10–19 |
| BUG-06/20 | Sitio: `HOURS_BY_WEEKDAY` hardcodeado; agente: `settings.workStartTime/workEndTime` bloque único |
| BUG-09 | Regla “ok:true” solo en prompt/`parametros`; no hay estado de sesión `proposedSlot` obligatorio en backend |

---

## 2. Decisiones de producto (bloquear antes de codear de más)

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| D1 | Formulario Agenda web | A) Deshabilitar + CTA al chat · B) Conectar a `bookAppointment` | **A ahora**; B en Fase 3 |
| D2 | Cancelación remota | Solo canal vinculado · OTP al titular | **Canal vinculado** en Fase 0; OTP si se necesita cancelar “por otro” después |
| D3 | Módulo financiero | Usar · Ocultar KPIs $0 | Decidir con el consultorio (INF-01) |
| D4 | URL pública | pages.dev prod · solo test | Define INF-03 (modal desarrollo) |
| D5 | Capacidad simultánea | 1 sillón · N | Explicitar en settings (afecta BUG-04) |

---

## 3. Fases de ejecución

### Fase 0 — Parada de sangrado (hoy / 24–48 h)

**Objetivo:** dejar de exponer pacientes reales a cancelaciones ajenas y a confirmaciones falsas.

| ID | Hallazgo | Trabajo | Archivos / zona | Verificación |
|---|---|---|---|---|
| P0.1 | BUG-01 | Teléfono efectivo de cancelación = **solo** identidad de sesión (`ctx.contactPhone` WA / session web). Ignorar `phone` del modelo en canal público. Sin identidad → `FORBIDDEN`. | `agent-tools.ts`, `cancelAppointmentForPhone`, sesión web/gemini | 10 intentos cancelar ajeno → 100% rechazo; titular sí puede |
| P0.2 | BUG-01 | Misma regla en `list_my_appointments` / lookups usados para mutar: no enumerar agenda ajena con teléfono arbitrario en público | `agent-clinic.ts` | Pedir “turnos de +598…” ajeno → rechazo |
| P0.3 | BUG-01 | Audit log: sessionId, canal, phone sesión vs patientId del turno | `cancelAppointmentForPhone` + `auditLog` | Registro legible post-cancel |
| P0.4 | BUG-01 | Revisar cancelaciones recientes vs historial agente (¿ya explotado?) | Query + `/agente/historial` | Informe corto interno |
| P0.5 | BUG-02 | Deshabilitar form Agenda; quitar “Reserva registrada”; CTA chat + Tel. 4733 4971 | `src/components/Agenda.tsx` | No hay pantalla de éxito engañosa |
| P0.6 | BUG-02 | Actualizar copy que manda a Agenda como canal de reserva | `clinicContext`, `defaultKnowledge`, recs | Chat/WA orientan a canal real |
| P0.7 | QA | Soft-delete / marcar fichas Prueba Auditoria 17445–17447 | Admin/script | No ensucian padrón |

**Salida Fase 0:** deploy producción + smoke en chat público.

---

### Fase 1 — Alta (próximas 1–2 semanas)

#### 1A. Motor del agente (veracidad + reglas)

| ID | Hallazgo | Trabajo | Verificación |
|---|---|---|---|
| P1.1 | BUG-03 | Tools devuelven `code`: `SLOT_TAKEN`, `OUT_OF_HOURS`, `PAST`, `NEED_CONFIRM`, `HAS_EXISTING`, `FORBIDDEN`. Prompt: prohibido inventar “acaba de ocuparse” | Forzar rechazo → mensaje tipificado |
| P1.2 | BUG-04 | Whitelist: el modelo **solo** puede bookear slots devueltos por `list_available_slots` en esa sesión. Revisar settings vs agenda real; capacidad N en settings | Pedir slot atravesado por turno largo → rechazo |
| P1.3 | BUG-09 | Estado sesión `proposedSlot`; `book_appointment` exige confirmación validada en backend. Si horario ≠ pedido → `SCHEDULE_CHANGED` obligatorio en respuesta | Un mensaje con todos los datos → propone, no agenda |
| P1.4 | BUG-11 | Identidad de sesión inmutable tras bind; otro teléfono no reemplaza al interlocutor | Caso Pablo/Marcos no se reproduce |
| P1.5 | BUG-12 | Respuestas de turno **copian** `whenLabel` de la tool (ya formateado) | No recalcular weekday |
| P1.6 | BUG-20 | Duración por categoría/motivo en un catálogo; agente y UI lo consumen | Evaluación 15' (o lo definido) consistente |

#### 1B. Datos e integración

| ID | Hallazgo | Trabajo | Verificación |
|---|---|---|---|
| P1.7 | BUG-05, BUG-34 | Script saneamiento: >9 dígitos → partir 09x / 4xxx → `phone`/`phoneLandline`; normalizar `0XXXXXXXX`. Fix importador (no concatenar). Validar en alta/edición | Muestra 20 fichas antes corruptas → wa.me válido |
| P1.8 | BUG-07 | Desactivar 6 procs $0; unicidad normalizada; bloquear activo precio 0 | Catálogo limpio |
| P1.9 | BUG-08 | Color único entre activas + nombre normalizado; merge dupes; color default libre | Alta rechaza color/nombre repetido |
| P1.10 | BUG-06 | Config = única fuente: **horarios por día**. `listAvailableSlots` + sitio público leen settings (eliminar `HOURS_BY_WEEKDAY` hardcode) | Cambiar config → agente rechaza fuera de franja |

#### 1C. Operación agenda

| ID | Hallazgo | Trabajo | Verificación |
|---|---|---|---|
| P1.11 | BUG-28, BUG-10 | Acciones Confirmado/Cancelado (+ masivo) en Agenda del día. Política cierre: pasados sin marcar → `UNREGISTERED` o job | Día cerrado sin “Agendado” eterno |

---

### Fase 2 — Media (próximo ciclo)

| ID | Hallazgos | Trabajo |
|---|---|---|
| P2.1 | BUG-13, 14, 16, 17 | Unificar ventana KPI semana; contadores tema coherentes; empty state gráficos; % con 1 decimal / `<1%` |
| P2.2 | BUG-18, 19 | Markdown en burbujas chat; persistir conversación al cambiar pestaña (`sessionStorage`) |
| P2.3 | BUG-21, 33 | Solo si se reactiva form Agenda; si queda CTA chat → opcional |
| P2.4 | BUG-15, 22 | Clasificador: urgencia > resto; filtro “General”; tag incidente seguridad |
| P2.5 | BUG-23, 24, 29 | Orden CI; Última visita vs Próximo; apellido obligatorio; cédula; dedupe asistido |
| P2.6 | BUG-25, 27 | Cancelados fuera de conteo/atenuados; leyenda desde catálogo; agente asigna `categoryId` |
| P2.7 | BUG-26, INF-02 | Revisión clínica Dr. Texeira (ibuprofeno/alambre); ficha contexto urgencias |
| P2.8 | INF-01, INF-03 | Decisión finanzas / URL pública y modal desarrollo |
| P2.9 | BUG-30, 31, 32 | Metadato Fertex oculto; dedupe informe pacientes; emails reales |

---

### Fase 3 — Segunda auditoría técnica + Agenda conectada (opcional)

Entorno staging + datos representativos:

1. Cobros / saldos / descuentos (bloqueados en auditoría)
2. SQL: % real teléfonos corruptos (8760 fichas)
3. Fuzz 50× BUG-01 post-fix
4. Permisos por rol
5. Responsive real (tablas)
6. **Opción B de D1:** conectar form Agenda al mismo `bookAppointment` (post Fase 0–1)

---

## 4. Matriz completa de cobertura (34 + INF)

| ID | Sev | Fase | Estado plan |
|---|---|---|---|
| BUG-01 | Crítica | 0 | Cubierto P0.1–P0.4 |
| BUG-02 | Crítica | 0 | Cubierto P0.5–P0.6 |
| BUG-03 | Alta | 1A | P1.1 |
| BUG-04 | Alta | 1A | P1.2 |
| BUG-05 | Alta | 1B | P1.7 |
| BUG-06 | Alta | 1B | P1.10 |
| BUG-07 | Alta | 1B | P1.8 |
| BUG-08 | Alta | 1B | P1.9 |
| BUG-09 | Alta | 1A | P1.3 |
| BUG-10 | Alta | 1C | P1.11 |
| BUG-11 | Alta | 1A | P1.4 |
| BUG-12 | Alta | 1A | P1.5 |
| BUG-13 | Media | 2 | P2.1 |
| BUG-14 | Media | 2 | P2.1 |
| BUG-15 | Media | 2 | P2.4 |
| BUG-16 | Media | 2 | P2.1 |
| BUG-17 | Media | 2 | P2.1 |
| BUG-18 | Media | 2 | P2.2 |
| BUG-19 | Media | 2 | P2.2 |
| BUG-20 | Media | 1A | P1.6 |
| BUG-21 | Media | 2/3 | P2.3 |
| BUG-22 | Media | 2 | P2.4 |
| BUG-23 | Media | 2 | P2.5 |
| BUG-24 | Media | 2 | P2.5 |
| BUG-25 | Media | 2 | P2.6 |
| BUG-26 | Media | 2 | P2.7 |
| BUG-27 | Media | 2 | P2.6 |
| BUG-28 | Media | 1C | P1.11 |
| BUG-29 | Media | 2 | P2.5 |
| BUG-30 | Baja | 2 | P2.9 |
| BUG-31 | Baja | 2 | P2.9 |
| BUG-32 | Baja | 2 | P2.9 |
| BUG-33 | Baja | 2/3 | P2.3 |
| BUG-34 | Baja | 1B | P1.7 |
| INF-01 | Info | 2 | P2.8 |
| INF-02 | Info | 2 | P2.7 |
| INF-03 | Info | 2 | P2.8 |

**Cobertura:** 34/34 hallazgos + 3/3 informativos mapeados a ítems de trabajo.

---

## 5. Sprints sugeridos

```
Sprint A (1–2 días):  Fase 0 → deploy
Sprint B (3–5 días):  1A tools + identidad + confirmación
Sprint C (3–5 días):  1B teléfonos + SoT horarios + catálogos
Sprint D (2–3 días):  1C estados Agenda del día
Sprint E:             Fase 2 por valor de negocio
```

---

## 6. Estimación orientativa

| Paquete | Horas | Prioridad |
|---|---|---|
| Fase 0 parada de sangrado | 4–8 | Crítica |
| Tools + auth + veracidad agente | 16–24 | Alta |
| Saneamiento teléfonos + import | 8–12 | Alta |
| Horarios SoT + duración | 8–12 | Alta |
| Catálogos + Agenda del día | 8–12 | Alta |
| Fase 2 UX/informes/padrón/contenido | 20–30 | Media |
| Form Agenda conectado (opc.) | 8–16 | Post-seguridad |
| **Total orientativo** | **~72–114** | |

---

## 7. Fuera de alcance de este plan

- Broadcast Meta templates (seguir con “Avisar turnos” manual tras sanear teléfonos)
- Migración Fertex restante (historias/pagos/fotos)
- Rediseño visual amplio
- Certificación de calidad (el informe no la emite; tampoco este plan)

---

## 8. Criterio de “listo para segunda auditoría”

- [ ] BUG-01 cerrado con prueba repetida
- [ ] BUG-02 cerrado (form off o conectado de verdad)
- [ ] Teléfonos: 0 fichas con `phone` > 9 dígitos (o excepción documentada)
- [ ] Horario único desde Configuración propagado a agente + web
- [ ] Tools tipificadas; sin excusas inventadas en 20 casos de rechazo
- [ ] Staging con datos financieros de prueba para validar cobros

---

## 9. Estado de implementación (dic 2026)

| Fase | Estado |
|---|---|
| Fase 0 sangrado (BUG-01/02) | Hecho y en `main` |
| Parte 1 agente tipificado | Hecho (códigos, whitelist, NEED_CONFIRM, whenLabel, duración, categoría) |
| Parte 2 datos/horarios | Hecho en código + scripts (`sanitize-concatenated-phones`, `deactivate-zero-price-procedures`); **correr en prod** |
| Parte 3 Agenda del día | Hecho (Confirmado/Cancelado + estado UNREGISTERED + script stale) |
| Parte 4 media | Mayoría hecha (chat MD/persistencia, KPIs, temas, pie vacío, recs clínicas, leyenda, notas Fertex, etc.) |

**Scripts a correr en Railway DB (después del deploy):**
```powershell
cd sistema
npx tsx scripts/sanitize-concatenated-phones.ts --apply
npx tsx scripts/deactivate-zero-price-procedures.ts --apply
npx tsx scripts/mark-stale-scheduled-unregistered.ts --apply
```

**Aún pendientes / fuera de este ciclo (no bloquean re-auditoría de críticos):**
- Deduplicación asistida de padrón + dígito verificador de cédula (BUG-29 parcial)
- UI completa de horarios por día en Configuración (SoT ya en `workHoursByDay` + default)
- Decisión módulo financiero / modal “en desarrollo” (INF-01/03)
- Soft-delete fichas QA (opcional; el consultorio aceptó dejarlas)

Listo para **re-auditoría** de los hallazgos críticos y altos.
