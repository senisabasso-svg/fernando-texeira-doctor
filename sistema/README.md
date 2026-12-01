# Sistema de gestión — Consultorio

App **Next.js 15** interna (agenda, pacientes, facturación).  
Login distinto del `/admin` de la web pública del chat.

Puerto local: **3001** → http://localhost:3001/login

## Fase 1 (lista)

- Schema Prisma completo
- Seed (usuarios, categorías de turno, procedimientos, gastos, settings)
- Auth.js (credentials) + middleware
- Página de sesión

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

Layout (sidebar + header), guardas por rol, ABM de usuarios.
