import { getAuth } from "../../../../lib/auth.js";
import { StoreUnavailable } from "../../../../lib/database.js";

async function handle(request) {
  try {
    return await getAuth().handler(request);
  } catch (error) {
    if (!(error instanceof StoreUnavailable)) console.error("Error en autenticación", error);
    return Response.json({ message: "El acceso del organizador no está disponible." }, { status: 503 });
  }
}
export { handle as GET, handle as POST };
