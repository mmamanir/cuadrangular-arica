import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { TournamentApp } from "../tournament-app";
import { localDemo } from "../../lib/demo-draw.js";
export default async function Page() {
  const host=(await headers()).get("host") || "";
  if (!localDemo(host)) notFound();
  return <TournamentApp mode="demo"/>;
}
