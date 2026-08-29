import { initDb } from "@/utils/db";

let initialized = false;

export async function initializeApp() {
	if (initialized) return;
	await initDb();
	initialized = true;
}
