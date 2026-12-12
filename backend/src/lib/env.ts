import { resolve } from "node:path";
import dotenv from "dotenv";

// Load backend/.env first if present, then fall back to the repository root .env
// whether running from src/ via tsx or compiled dist/.
dotenv.config();
dotenv.config({ path: resolve(__dirname, "../../.env") });
dotenv.config({ path: resolve(__dirname, "../../../.env") });
