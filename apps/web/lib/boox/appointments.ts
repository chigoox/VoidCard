import "server-only";
import { booxFetch } from "./publicBooking";
import { getBooxBaseUrl } from "./sso";

export type BooxUpcoming = {
  connected: boolean;
  userName: string | null;
  appointments: { id: string; date: string; service: string; customerName: string; source: "vcard" | "boox" }[];
};

/**
 * Upcoming Boox appointments for the signed-in VoidCard user. Uses their own
 * user id (== Boox uid for owners who joined via VoidCard SSO), never a typed
 * Boox username, so nobody can read another business's bookings.
 */
export async function fetchUpcomingBooxAppointments(userId: string): Promise<BooxUpcoming | null> {
  if (!process.env.ED5_SERVICE_SECRET) return null;
  try {
    const url = new URL(`${getBooxBaseUrl()}/api/internal/appointments`);
    url.searchParams.set("uid", userId);
    const res = await fetch(url, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${process.env.ED5_SERVICE_SECRET}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<BooxUpcoming>;
    return {
      connected: Boolean(body.connected),
      userName: typeof body.userName === "string" ? body.userName : null,
      // Keep only well-formed rows so one bad record can't break the dashboard.
      appointments: (Array.isArray(body.appointments) ? body.appointments : [])
        .filter((a): a is BooxUpcoming["appointments"][number] => Boolean(a) && typeof a.date === "string" && a.date.length > 0)
        .slice(0, 5)
        .map((a) => ({
          id: String(a.id ?? ""),
          date: a.date,
          service: typeof a.service === "string" && a.service ? a.service : "Appointment",
          customerName: typeof a.customerName === "string" ? a.customerName : "",
          source: a.source === "vcard" ? "vcard" : "boox",
        })),
    };
  } catch {
    return null;
  }
}

export { formatBooxDate, hasBookingSection } from "./format";
