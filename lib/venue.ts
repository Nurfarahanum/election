import { createHash, randomBytes } from "node:crypto";
import { isIP, SocketAddress } from "node:net";
import { cookies, headers } from "next/headers";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./db";
import { requestIp } from "./request-security";

const cookie = "__Host-kopetro-station";
export const venueError = "Undian dalam dewan sahaja. Gunakan tablet yang diluluskan pada rangkaian dewan.";

export function normalizeVenueIp(input: string) {
  const parsed = isIP(input) ? SocketAddress.parse(isIP(input) === 6 ? `[${input}]:0` : `${input}:0`) : undefined;
  return parsed?.address;
}

export const venueIpsInput = z.string().max(1000).transform(value =>
  [...new Set(value.split(/[\s,]+/u).filter(Boolean))],
).pipe(z.array(z.string().refine(value => Boolean(normalizeVenueIp(value)))).max(10))
  .transform(values => [...new Set(values.map(value => normalizeVenueIp(value)!))]);

export function stationDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function venueAccess(request?: Request) {
  const raw = (await cookies()).get(cookie)?.value;
  const ip = requestIp(request ?? { headers: await headers() });
  return {
    ip: normalizeVenueIp(ip) ?? ip,
    tokenHash: raw && /^[A-Za-z0-9_-]{43}$/.test(raw) ? stationDigest(raw) : "",
  };
}

export async function approvedStation(
  election: { id: string; venueIps: string[] },
  access: Awaited<ReturnType<typeof venueAccess>>,
  db: Prisma.TransactionClient = prisma,
) {
  if (!election.venueIps.includes(access.ip) || !access.tokenHash) return null;
  return db.venueStation.findFirst({
    where: { electionId: election.id, tokenHash: access.tokenHash, pairExpiresAt: null }, select: { number: true },
  });
}

export function issueStation() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: stationDigest(token) };
}

export async function setStation(token: string) {
  (await cookies()).set(cookie, token, { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 86400 });
}
