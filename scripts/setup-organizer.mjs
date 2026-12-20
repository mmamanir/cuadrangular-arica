import { getMigrations } from "better-auth/db/migration";
import { getAuth } from "../lib/auth.js";
import { getDatabase, initializeTournament } from "../lib/database.js";

const administrator=process.argv.includes("--admin");
const email=(administrator?process.env.ADMIN_EMAIL:process.env.ORGANIZER_EMAIL)?.trim().toLowerCase();
const password=administrator?process.env.ADMIN_PASSWORD:process.env.ORGANIZER_PASSWORD;
if(administrator && email && email===process.env.ORGANIZER_EMAIL?.trim().toLowerCase()){
  throw new Error("Usa una cuenta de administrador distinta de la cuenta del organizador.");
}
if (!email || !password || password.length < 12) {
  console.error(`Configura ${administrator?"ADMIN_EMAIL y ADMIN_PASSWORD":"ORGANIZER_EMAIL y ORGANIZER_PASSWORD"} (mínimo 12 caracteres).`);
  process.exit(1);
}
const auth = getAuth({ setup: true });
try {
  const { runMigrations } = await getMigrations({
    ...auth.options,
    rateLimit: { ...auth.options.rateLimit, enabled: true },
  });
  await runMigrations();
  await initializeTournament();
  const { pool, local } = getDatabase();
  const query = 'SELECT id FROM "user" WHERE email = ';
  const exists = pool ? (await pool.query(query + "$1", [email])).rows[0] : local.prepare(query + "?").get(email);
  if (!exists) {
    await auth.api.signUpEmail({ body: { name: administrator?"Administrador":"Organizador", email, password } });
  }
  console.log(exists ? "Cuenta existente. Base de datos lista." : "Cuenta creada. Base de datos lista.");
} finally {
  const { pool, local } = getDatabase();
  if (pool) await pool.end();
  else local.close();
}
