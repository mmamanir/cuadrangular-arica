# Ultimo partido del año 2026

App en Next.js para ensayar y realizar un cuadrangular de 4 equipos con formación 4-4-2.

| Ruta | Uso |
| --- | --- |
| `/` | Inicio para espectadores, jugadores y administración. |
| `/jugador` | Acceso con usuario y clave, fotografía y equipo oficial. |
| `/ensayo` | Administración del ensayo general con la cuenta del organizador. |
| `/ensayo/en-vivo` | Tablero público de práctica marcado como ensayo. |
| `/demo` | Solo en localhost. Demo de 44 jugadores ficticios. El avance queda guardado en el navegador. Incluye un Excel de ejemplo con la misma nómina. |
| `/organizador` | Inicio de sesión privado, carga Excel y edición del sorteo real. |
| `/en-vivo` | Tablero público de solo lectura. Consulta los cambios cada pocos segundos y muestra solo a jugadores ya asignados. |

## Desarrollo local

Requiere Node.js 24. Instala con `npm ci` y arranca con `npm run dev`. Abre [localhost:3000](http://localhost:3000).

La demo funciona por sí sola. Para habilitar el torneo real, copia `.env.example` a `.env.local`. Conserva la URL local, agrega un secreto aleatorio de al menos 32 caracteres (`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), un correo y una contraseña de al menos 12 caracteres. Ejecuta `npm run setup:organizer` una vez antes de arrancar. El script crea las tablas y la cuenta. Puedes quitar la contraseña de configuración de `.env.local` después de crearla. SQLite guarda el sorteo local en `.data/`.

## Cuentas y ambientes

1. Entra en **Administración** y elige **Ensayo** u **Oficial**. Importa el Excel una sola vez. Ambos comparten la nómina, las cuentas y los retratos. Cada sorteo mantiene sus propias asignaciones, estadísticas, camisetas, cruces, horarios, resultados e historial.
2. En **Usuarios**, pulsa **Generar usuarios**. Se crean las cuentas que falten. Los nombres repetidos se distinguen con sufijos numéricos. Para una nómina antigua sin identificador, habilita primero las fotografías.
3. Usa **WhatsApp** en cada fila, revisa el nombre y pulsa **Abrir WhatsApp**. Selecciona al destinatario en privado. La aplicación prepara el texto y deja el envío en tus manos. En localhost, los enlaces solo funcionan en tu equipo. Para invitar desde otros dispositivos usa la URL HTTPS publicada.
4. El organizador puede consultar una clave con **Ver clave** y copiar los datos o preparar un mensaje incluso al volver al panel. Se oculta a los 90 segundos. En cuentas antiguas, **Ver clave** o **WhatsApp** genera una clave adicional una sola vez y permite consultarla de nuevo. La contraseña original sigue funcionando. **Renovar clave** invalida ambas claves y la sesión anterior. Se admite una sesión de jugador por cuenta durante siete días. Tras ocho intentos fallidos espera cinco minutos.
5. El perfil del jugador solo muestra datos del oficial. El público con el enlace de ensayo puede ver los retratos y los nombres de los jugadores sorteados allí. **Reiniciar ensayo** conserva la nómina y el oficial. **Eliminar nómina compartida**, desde el oficial antes de la primera asignación, elimina las inscripciones y el ensayo, cierra las sesiones de jugadores e invalida los enlaces de carga pendientes. Conserva las fichas, usuarios, contraseñas y retratos.
6. La tabla privada `player_logins` se crea al usar los accesos. Las credenciales de jugador no sirven para acceder a la administración.

Las claves de torneo generadas por el servidor se verifican con scrypt y sal individual. La versión 2 permite reconstruirlas con HMAC a partir del identificador, la sal aleatoria y un secreto del servidor. El listado de jugadores no incluye las claves. Solo el organizador autenticado puede consultar una por vez. Protege tanto la base de datos como el secreto. Puedes definir `PLAYER_CODE_SECRET` de al menos 32 caracteres antes de generar usuarios. Si se omite, se usa `BETTER_AUTH_SECRET`. Cambiar el secreto mantiene el ingreso con la clave vigente pero impide recuperarla hasta renovarla. Cada mensaje enviado a WhatsApp contiene los datos elegidos, así que confirma el destinatario antes de enviarlo.

## Volver a cargar jugadores

La primera eliminación de una nómina anterior a esta versión registra sus nombres e identificadores automáticamente. El directorio se guarda en la base de datos junto al torneo, fuera del historial de las jugadas. Los actos de eliminar y recargar la nómina no borran fotos ni cambian contraseñas. Una foto eliminada directamente en Fotografías sí se borra.

La importación enlaza por nombre completo, ignorando mayúsculas, tildes y espacios adicionales. Reordenar filas o modificar nivel y posición no cambia la ficha. Si hay varias coincidencias, selecciona por usuario y número de ficha. Si una persona nueva se llama igual que alguien anterior, activa **Revisar todas las coincidencias** y elige **Crear ficha nueva** para esa fila. Un cambio de nombre que no coincide crea otra ficha. Comprueba el resumen de recuperación y genera usuarios solo para las fichas sin cuenta. Verifica la autorización para reutilizar una imagen antes de mostrarla en otro torneo.

## Sorteo

Descarga la plantilla vacía desde el panel, completa Nombre y Nivel (un entero de 1 a 10) en las filas de su posición y cárgala como `.xlsx`. El servidor valida los 44 cupos y reconstruye bombos de 4 desde las notas. En un empate de nivel usa el orden de las filas de la planilla, igual que el Excel.

Cada equipo recibe un jugador de cada bombo. Puedes sacar al azar desde la app o registrar un nombre extraído físicamente. Las camisetas y semifinales admiten ambos flujos. Carga cuatro horarios del mismo día en orden cronológico. Al registrar ambas semifinales, el tablero asigna a los equipos en el tercer lugar y en la final. Un resultado empatado requiere confirmar al ganador por desempate.

Las notas y los jugadores que aún no salieron se mantienen en el panel privado. Puedes deshacer las 15 acciones más recientes. Los cambios concurrentes se protegen mediante revisión optimista, de modo que un panel atrasado deba refrescar antes de escribir.

## Fotografías y cartas

En la demo, abre **Fotografías**, elige **Subir foto** y vuelve al panel en el mismo navegador. La demo guarda los retratos en el almacenamiento local del navegador, separados del avance del sorteo. Reiniciar el ensayo conserva las fotos. Puedes quitarlas en **Ver foto**.

En el torneo real, importa la nómina y abre **Fotografías**. Como organizador puedes usar **Subir foto** o **Cambiar foto** con autorización del jugador. El nuevo retrato reemplaza al anterior de inmediato. Las fotos que estaban pendientes con autorización registrada también quedan activas. Si ya había una nómina anterior a esta función, habilita sus fotografías una vez. Pulsa **Crear enlaces faltantes** o crea uno por persona. Los enlaces son privados, de un uso y válidos por siete días. Cualquiera con el enlace puede enviar el retrato, por lo que debes compartirlo individualmente. Puedes revocarlo desde la misma lista. La invitación va en el fragmento de la URL y se verifica en el servidor. No se necesita cuenta de jugador.

El jugador revisa el encuadre, acepta el uso público y envía el retrato. MediaPipe procesa el fondo en el navegador con archivos locales preparados por `npm run dev` y `npm run build`. Si falla, se puede enviar el encuadre con fondo. El servidor valida y recodifica el recorte de 512 × 512 a WebP y lo guarda en la tabla privada `portraits` de la misma base. El usuario de base de datos debe poder crear esa tabla al habilitar la función. No se guardan los archivos originales.

Usa **Actualizar** para ver nuevas entregas. Puedes usar **Cambiar foto** o **Ver foto → Eliminar foto**. El público solo puede consultar la imagen de un jugador ya sorteado. Si deshaces la incorporación, el servidor deja de servirla al público. Las imágenes ya descargadas por terceros podrían conservarse. Al quitar la nómina se suspende el acceso de los jugadores. Cuando vuelven a estar inscritos pueden entrar con sus mismas credenciales.

## Vercel y Git

El código, la plantilla vacía y el Excel ficticio se pueden guardar en el repositorio. Mantén las credenciales y las nóminas reales fuera de Git.

1. Importa tu repositorio en Vercel y conecta un Postgres mediante `DATABASE_URL` (por ejemplo, Supabase o Neon).
2. Configura `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL` con el secreto y la URL HTTPS definitiva. Para vistas previas, usa credenciales y base de datos separadas cuando se deba habilitar el torneo real.
3. Ejecuta `npm run setup:organizer` apuntando a esa base de datos desde un entorno privado que también tenga `ORGANIZER_EMAIL` y `ORGANIZER_PASSWORD`. Vercel solo necesita las variables de base de datos y sesión, no la contraseña de la cuenta.
4. Inicia sesión en `/organizador` y comparte `/en-vivo` cuando quieras publicar el tablero.

Verificación local: `npm test` y `npm run build`.
