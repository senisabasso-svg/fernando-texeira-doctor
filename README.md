# Asistente — Dr. Fernando Texeira Núñez

Chat con IA (Gemini vía backend) para el Consultorio Odontológico: consultas rápidas, recomendaciones y admin de assets / logs.

## Arranque (frontend)

```bash
npm install
cp .env.example .env
# Editá .env → VITE_API_URL=http://localhost:8080
npm run dev
```

## Arranque (backend)

```bash
cd server
npm install
cp .env.example .env
# GEMINI_API_KEY + DATABASE_URL + JWT_SECRET
npx prisma migrate deploy
npm run dev
```

## Producción

- **Front:** Cloudflare Pages — variable `VITE_API_URL` = URL Railway
- **API + Postgres:** Railway — `GEMINI_API_KEY`, `DATABASE_URL`, `CORS_ORIGIN`, etc.
- La API key de Gemini **solo** vive en el backend.

## WhatsApp (trial FEBROS)

Ver [docs/WHATSAPP_SETUP.md](docs/WHATSAPP_SETUP.md).

Webhook: `GET/POST /api/whatsapp/webhook`

## Datos del consultorio

- WhatsApp: 099119522
- Tel: 47334971
- Dirección: Uruguay 1580 — Salto
- Instagram: [@drfernandotexeiranunez](https://www.instagram.com/drfernandotexeiranunez/)
