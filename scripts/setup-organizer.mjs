import { getMigrations } from "better-auth/db/migration";
import { getAuth } from "../lib/auth.js";
import { getDatabase, initializeTournament } from "../lib/database.js";

const email = process.env.ORGANIZER_EMAIL?.trim().toLowerCase();
const password = process.env.ORGANIZER_PASSWORD;
if (!email || !password || password.length < 12) {
  console.error("Configura ORGANIZER_EMAIL y ORGANIZER_PASSWORD (mínimo 12 caracteres).");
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
    await auth.api.signUpEmail({ body: { name: "Organizador", email, password } });
  }
  console.log(exists ? "El organizador ya existe. Base de datos lista." : "Organizador creado. Base de datos lista.");
} finally {
  const { pool, local } = getDatabase();
  if (pool) await pool.end();
  else local.close();
}
