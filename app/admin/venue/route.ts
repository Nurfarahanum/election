import { z } from "zod";
import { currentAdmin } from "../../../lib/admin-auth";
import { activeElection, AdminInputError, auditAdmin, withElectionLock } from "../../../lib/admin-election";
import { effectiveStatus } from "../../../lib/election";
import { acceptsOrigin, redirectAfterPost } from "../../../lib/request-security";
import { venueIpsInput } from "../../../lib/venue";

const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), ips: venueIpsInput }),
  z.object({ action: z.literal("revoke"), number: z.coerce.number().int().min(1).max(10) }),
]);

export async function POST(request: Request) {
  if (!acceptsOrigin(request)) return new Response(null, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return redirectAfterPost("/admin/login");
  const fields = await request.formData().then(Object.fromEntries).catch(() => ({}));
  const parsed = command.safeParse(fields);
  const election = await activeElection();
  if (!parsed.success || !election) return redirectAfterPost("/admin/launch?dewan=invalid");
  const input = parsed.data;
  try {
    await withElectionLock(election.id, async (tx, current) => {
      const status = effectiveStatus(current);
      if (input.action === "settings") {
        if (!["DRAFT", "SCHEDULED"].includes(status)) throw new AdminInputError("Dewan dikunci.");
        // Changing the perimeter invalidates every previous station and voter session.
        await tx.election.update({ where: { id: current.id }, data: { venueIps: input.ips } });
        await tx.venueStation.deleteMany({ where: { electionId: current.id } });
        await tx.voterSession.deleteMany({ where: { voter: { electionId: current.id } } });
      } else {
        await tx.venueStation.deleteMany({ where: { electionId: current.id, number: input.number } });
      }
      await auditAdmin(tx, current.id, admin.id, `VENUE_${input.action.toUpperCase()}`,
        input.action === "settings" ? { enabled: input.ips.length > 0 } : { station: input.number });
    });
    return redirectAfterPost("/admin/launch?dewan=ok");
  } catch (error) {
    if (!(error instanceof AdminInputError)) throw error;
    return redirectAfterPost("/admin/launch?dewan=denied");
  }
}
