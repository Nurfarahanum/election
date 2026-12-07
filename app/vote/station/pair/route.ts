import { z } from "zod";
import { activeElection, withElectionLock } from "../../../../lib/admin-election";
import { endVoterSession } from "../../../../lib/voter-auth";
import { effectiveStatus } from "../../../../lib/election";
import { acceptsOrigin, redirectAfterPost } from "../../../../lib/request-security";
import { issueStation, setStation, stationDigest, venueAccess } from "../../../../lib/venue";

export async function POST(request: Request) {
  if (!acceptsOrigin(request)) return new Response(null, { status: 403 });
  const failure = "/vote/station?ralat=1";
  const data = await request.formData().catch(() => null);
  const code = z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/).safeParse(data?.get("code"));
  if (!code.success) return redirectAfterPost(failure);
  const election = await activeElection();
  const access = await venueAccess(request);
  if (!election?.venueIps.includes(access.ip)) return redirectAfterPost(failure);
  const station = issueStation();
  const matched = await withElectionLock(election.id, async (tx, current) => {
    if (effectiveStatus(current) === "CLOSED" || !current.venueIps.includes(access.ip)) return false;
    const pending = await tx.venueStation.findFirst({ where: {
      electionId: current.id, tokenHash: stationDigest(code.data), pairExpiresAt: { gt: new Date() },
    } });
    if (!pending) return false;
    if (access.tokenHash) await tx.venueStation.deleteMany({
      where: { electionId: current.id, tokenHash: access.tokenHash, pairExpiresAt: null },
    });
    await tx.venueStation.update({
      where: { electionId_number: { electionId: current.id, number: pending.number } },
      data: { tokenHash: station.tokenHash, pairExpiresAt: null },
    });
    return true;
  });
  if (!matched) return redirectAfterPost(failure);
  await endVoterSession();
  await setStation(station.token);
  return redirectAfterPost("/vote");
}
