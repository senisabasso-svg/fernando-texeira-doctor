# Sistema unificado — Consultorio + Chat/WhatsApp

App **Next.js 15** = **único backend y única base**:

- Panel interno: agenda, pacientes, facturación (`/login`)
- APIs de la web pública: chat Gemini, WhatsApp, knowledge, assets
- `/admin` de la landing sigue usando JWT (`/api/auth/login`)

La carpeta `server/` quedó **deprecada**.

Puerto local: **3001** → http://localhost:3001/login  
Health: http://localhost:3001/api/health

## Fases

### Fase 1 (lista)
- Schema Prisma completo
- Seed (usuarios, categorías, procedimientos, gastos, settings)
- Auth.js (credentials) + middleware
- Login sistema en `/login`

### Fase 2 (lista)
- AppShell: sidebar colapsable + header + buscador global + menú usuario
- Navegación según mapa funcional y visibilidad por rol
- Guards de ruta en servidor
- ABM `/usuarios` (ADMIN): alta, edición, desactivar, set password
- `/perfil` (cambio de contraseña con actual)
- `/configuracion` lectura (ADMIN)
- Placeholders del resto de módulos

### Fase 3 (lista)
- Listado `/pacientes` con búsqueda debounce, filtros, paginación y orden en servidor
- Alta `/pacientes/nuevo` y edición `/pacientes/[id]/editar`
- Ficha con pestañas Datos / Turnos / Pagos
- Saldo pendiente por agregación SQL
- `PatientCombobox`, `WhatsAppButton`, `MoneyDisplay`, `StatusBadge`

### Fase 4 (lista)
- Calendario `/agenda` (mes / semana / día / lista) con filtros de sesión
- Diálogo de turno (alta/edición), solapamiento + hueco libre, forzar con confirmación
- Arrastre con diálogo de reprogramación
- Agenda del día imprimible + cambio rápido Atendido / No asistió + WhatsApp
- ABM categorías de turno (color único)
- Inicio con KPIs agregados + calendario

### Fase 5 (lista)
- Procedimientos (lista de precios)
- Pagos con filtros, totales agregados, pago adicional y anulación (ADMIN)
- Nuevo cobro con líneas, descuento y recálculo servidor
- Comprobante imprimible / PDF
- Deudores con WhatsApp y export CSV

### Fases 6–7 (lista)
- Gastos y categorías de gastos con filtros y totalizador
- Informe financiero (KPIs, tablas, gráficos SVG, CSV/PDF)
- Configuración editable (ADMIN): consultorio, moneda, días y horario

## Arranque

```bash
cd sistema
cp .env.example .env
# Creá la DB: createdb fernando_sistema  (o equivalente)
npm install
npx prisma db push
npm run db:seed
npm run dev
```

### Usuarios seed

| Email | Contraseña | Rol |
|--------|------------|-----|
| admin@consultorio.local | Admin123! | ADMIN |
| doctor@consultorio.local | Doctor123! | DOCTOR |
| asistente@consultorio.local | Asistente123! | ASSISTANT |

## Deploy (Railway)

Un solo servicio (`sistema`) + un solo Postgres:

| Setting | Valor |
|--------|--------|
| Root Directory | `sistema` |
| Builder | Nixpacks |

Variables mínimas:

```
DATABASE_URL=<Postgres único>
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=https://fernando-texeira-doctor-production-….up.railway.app
JWT_SECRET=<igual o distinto a AUTH_SECRET>
CORS_ORIGIN=https://fernando-texeira-doctor.pages.dev,http://localhost:5173
PUBLIC_BASE_URL=https://fernando-texeira-doctor-production-….up.railway.app
GEMINI_API_KEY=…
WHATSAPP_VERIFY_TOKEN=…
WHATSAPP_TOKEN=…
WHATSAPP_PHONE_NUMBER_ID=…
ADMIN_EMAIL=admin@consultorio.local
ADMIN_PASSWORD=Admin123!
SEED_ADMIN_PASSWORD=Admin123!
```

**Importante:** el webhook de Meta **no se cambia**.  
Usá el servicio Railway que ya tiene ese dominio, con Root Directory = `sistema` y el mismo Postgres del chat/WA.

Webhook Meta → `https://<dominio-actual-fernando>/api/whatsapp/webhook`  
Cloudflare Pages → `VITE_API_URL=https://<dominio-actual-fernando>`

## Estado

Fases 1–7 del consultorio + APIs del chat/WhatsApp unificadas en este servicio.  
Pendiente de producto: tools del agente para agendar y chatbox admin de consultas clínicas.
