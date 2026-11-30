# WhatsApp + agente (trial FEBROS / Cloud API)

El backend ya expone el webhook en:

`https://TU-API-RAILWAY/api/whatsapp/webhook`

(GET = verificación · POST = mensajes entrantes → Gemini → respuesta)

## Qué tenés que hacer vos (checklist trial)

### 1. Backend en Railway (ya)

1. En **Variables** del servicio API, agregá:
   - `GEMINI_API_KEY` = la misma key que usabas en el front (sacala del front)
   - `CORS_ORIGIN` = `https://fernando-texeira-doctor.pages.dev` (y `http://localhost:5173` si probás local)
   - `PUBLIC_BASE_URL` = URL pública de Railway (sin barra final)
2. Redeploy.
3. Probá: `https://TU-API/api/chat/status` → debe devolver `{"ready":true}`.

### 2. Front (Cloudflare Pages)

1. Variable `VITE_API_URL` = URL de Railway (sin barra final).
2. **Borrala** `VITE_GEMINI_API_KEY` si todavía está (ya no se usa).
3. Redeploy del front para que el build tome `VITE_API_URL`.

### 3. Trial BSP con número FEBROS (test)

Objetivo: unos días gratis / crédito de prueba escribiendo desde tu celular al número de Business de FEBROS.

1. Pedile a FEBROS (o al panel del BSP) acceso al **trial / sandbox / test number**.
2. Anotá estos datos del panel (Cloud API style):
   - **Access token** → `WHATSAPP_TOKEN`
   - **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID` (no es el +598…)
   - Número de WhatsApp de prueba (al que vas a escribir)
3. Inventá un verify token, ej. `febros-ft-verify-2026` → `WHATSAPP_VERIFY_TOKEN` en Railway.
4. En el panel del BSP / Meta → Webhooks:
   - Callback URL: `https://TU-API-RAILWAY/api/whatsapp/webhook`
   - Verify token: el mismo string
   - Suscribí el campo **messages**
5. Guardá las 3 vars en Railway y redeploy.
6. Desde tu celular, escribí al número de prueba FEBROS.
7. Deberías recibir respuesta del agente; en `/admin` → chat logs vas a ver `sessionId` tipo `wa:598...`.

### 4. Después del trial (número del consultorio)

Cuando quieras producción con el 099119522 del doctor:

1. Verificación Meta Business / WABA (si el BSP no la hace por vos).
2. Migrar o registrar el número (coexistence o dedicated).
3. Plantillas aprobadas para mensajes fuera de la ventana de 24 h.
4. Actualizar `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` al número real.

## Notas rápidas

- Sin `WHATSAPP_TOKEN` / `PHONE_NUMBER_ID` el webhook igual acepta y **loguea** en admin; solo no responde por WhatsApp.
- El chat de la web **no depende** de WhatsApp: solo de `GEMINI_API_KEY` + `VITE_API_URL`.
- Precios Meta: por mensaje/conversación según categoría; a escala de consultorio suele ser bajo. El trial del BSP cubre los primeros días de prueba.
