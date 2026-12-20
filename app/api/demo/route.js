import { randomInt } from "node:crypto";
import { loadTournament } from "../../../lib/database.js";
import { demoDrawIds, localDemo } from "../../../lib/demo-draw.js";
import { DrawError } from "../../../lib/tournament.js";

export async function POST(request) {
  if (!localDemo(new URL(request.url).host)) return new Response(null,{status:404});
  try {
    const input=await request.json();
    const {state}=await loadTournament();
    return Response.json({ids:demoDrawIds(input,state.demoPair,randomInt)});
  } catch(error) {
    if (error instanceof DrawError) return Response.json({error:error.message},{status:422});
    return Response.json({error:"No se pudo realizar la extracción de la demo."},{status:503});
  }
}
