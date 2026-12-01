import { health } from "../server/handlers.js";
import { route } from "./_run.js";

export default route(health, { auth: false, method: "GET" });
