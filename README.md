# Cuadrangular Arica

App en Next.js para ensayar y realizar un cuadrangular de 4 equipos con formación 4-4-2.

| Ruta | Uso |
| --- | --- |
| `/` | Demo de 44 jugadores ficticios. El avance queda guardado en el navegador. Incluye un Excel de ejemplo con la misma nómina. |
| `/organizador` | Inicio de sesión privado, carga Excel y edición del sorteo real. |
| `/en-vivo` | Tablero público de solo lectura. Consulta los cambios cada pocos segundos y muestra solo a jugadores ya asignados. |

## Desarrollo local

Requiere Node.js 24. Instala con `npm ci` y arranca con `npm run dev`. Abre [localhost:3000](http://localhost:3000).

La demo funciona por sí sola. Para habilitar el torneo real, copia `.env.example` a `.env.local`. Conserva la URL local, agrega un secreto aleatorio de al menos 32 caracteres (`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), un correo y una contraseña de al menos 12 caracteres. Ejecuta `npm run setup:organizer` una vez antes de arrancar. El script crea las tablas y la cuenta. Puedes quitar la contraseña de configuración de `.env.local` después de crearla. SQLite guarda el sorteo local en `.data/`.

## Sorteo

Descarga la plantilla vacía desde el panel, completa Nombre y Nivel (un entero de 1 a 5) en las filas de su posición y cárgala como `.xlsx`. El servidor valida los 44 cupos y reconstruye bombos de 4 desde las notas. En un empate de nivel usa el orden de las filas de la planilla, igual que el Excel.

Cada equipo recibe un jugador de cada bombo. Puedes sacar al azar desde la app o registrar un nombre extraído físicamente. Las camisetas y semifinales admiten ambos flujos. Carga cuatro horarios del mismo día en orden cronológico. Al registrar ambas semifinales, el tablero asigna a los equipos en el tercer lugar y en la final. Un resultado empatado requiere confirmar al ganador por desempate.

Las notas y los jugadores que aún no salieron se mantienen en el panel privado. Puedes deshacer las 15 acciones más recientes. Los cambios concurrentes se protegen mediante revisión optimista, de modo que un panel atrasado deba refrescar antes de escribir.

## Vercel y Git

El código, la plantilla vacía y el Excel ficticio se pueden guardar en el repositorio. Mantén las credenciales y las nóminas reales fuera de Git.

1. Importa tu repositorio en Vercel y conecta un Postgres mediante `DATABASE_URL` (por ejemplo, Supabase o Neon).
2. Configura `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL` con el secreto y la URL HTTPS definitiva. Para vistas previas, usa credenciales y base de datos separadas cuando se deba habilitar el torneo real.
3. Ejecuta `npm run setup:organizer` apuntando a esa base de datos desde un entorno privado que también tenga `ORGANIZER_EMAIL` y `ORGANIZER_PASSWORD`. Vercel solo necesita las variables de base de datos y sesión, no la contraseña de la cuenta.
4. Inicia sesión en `/organizador` y comparte `/en-vivo` cuando quieras publicar el tablero.

Verificación local: `npm test` y `npm run build`.
