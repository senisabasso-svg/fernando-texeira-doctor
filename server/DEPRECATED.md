# `server/` está deprecado

El backend Express se **unificó dentro de `sistema/`** (Next.js):

- Misma base Postgres del consultorio
- Rutas equivalentes: `/api/chat`, `/api/whatsapp/webhook`, `/api/knowledge`, `/api/assets`, `/api/auth/login`, `/api/chat-logs`, `/api/health`

## Qué hacer en Railway

1. Apuntar Meta WhatsApp webhook a:
   `https://<dominio-sistema>/api/whatsapp/webhook`
2. En Cloudflare Pages: `VITE_API_URL=https://<dominio-sistema>`
3. Mover variables `GEMINI_*`, `WHATSAPP_*`, `JWT_SECRET`, `CORS_ORIGIN`, `ADMIN_*` al servicio **sistema**
4. Cuando esté estable, apagar el servicio `fernando-texeira-doctor` (Express) y su Postgres viejo **solo si ya no lo usa nada**

No agregar features nuevas acá.
