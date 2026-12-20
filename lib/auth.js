import { betterAuth } from "better-auth";
import { eventTitle } from "./event.js";
import { getDatabase, StoreUnavailable } from "./database.js";

let auth;
export function getAuth({ setup = false } = {}) {
  if (!setup && auth) return auth;
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new StoreUnavailable("Configura BETTER_AUTH_SECRET para habilitar el acceso.");
  const { pool, local } = getDatabase();
  const instance = betterAuth({
    appName: eventTitle,
    secret,
    baseURL: process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"),
    database: pool ?? local,
    emailAndPassword: { enabled: true, disableSignUp: !setup, minPasswordLength: 12 },
    rateLimit: { enabled: !setup, storage: "database" },
    disabledPaths: setup ? [] : ["/sign-up/email", "/update-user", "/change-email", "/delete-user"],
  });
  if (!setup) auth = instance;
  return instance;
}
