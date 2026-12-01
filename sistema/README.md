# Sistema de gestión — Consultorio

App **Next.js 15** interna (agenda, pacientes, facturación).  
Login distinto del `/admin` de la web pública del chat.

Puerto local: **3001** → http://localhost:3001/login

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

Servicio **nuevo** (no reutilizar el de `server/`):

| Setting | Valor |
|--------|--------|
| Root Directory | `sistema` |
| Builder | Nixpacks |

Variables:

```
DATABASE_URL=<Postgres del sistema, DB aparte>
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=https://<dominio-publico-del-sistema>
SEED_ADMIN_PASSWORD=Admin123!
```

El `railway.toml` corre `prisma db push` + `db:seed` en cada start (seed idempotente).

## Estado

Fases 1–7 implementadas según el mapa funcional.
