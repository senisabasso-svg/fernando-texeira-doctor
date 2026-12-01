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

## Próxima fase

Cobros, procedimientos, deudores y comprobantes (Fase 5).
