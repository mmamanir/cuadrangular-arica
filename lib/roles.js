export const organizerLogin = "organizador@example.com";

export function privileges(session, env = process.env) {
  const email = session?.user?.email;
  const account = email?.trim().toLowerCase();
  const organizerEmail = env.ORGANIZER_EMAIL?.trim().toLowerCase() || organizerLogin;
  const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
  return {
    email,
    organizer: account === organizerEmail,
    admin: Boolean(adminEmail && adminEmail !== organizerEmail && account === adminEmail),
  };
}
