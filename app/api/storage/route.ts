import { json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";
import { availableStorageDrivers, configuredStorageDriver } from "@/lib/storage";

/**
 * Storage backends available to the current deployment. The Studio uses this
 * to populate its storage picker and to show which backend is the default.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const available = availableStorageDrivers();
  const defaultDriver = configuredStorageDriver();
  // Always include the configured default so the picker can represent it,
  // even when its credentials are not yet complete.
  if (!available.includes(defaultDriver)) available.unshift(defaultDriver);

  return json({ defaultDriver, available });
}
