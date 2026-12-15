import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { TournamentApp } from "../tournament-app";
export default async function Page() {
  const host=(await headers()).get("host") || "";
  if (process.env.VERCEL || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) notFound();
  return <TournamentApp mode="demo"/>;
}
