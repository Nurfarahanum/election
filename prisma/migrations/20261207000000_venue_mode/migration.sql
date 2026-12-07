ALTER TABLE "Election" ADD COLUMN "venueIps" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "VenueStation" (
  "electionId" UUID NOT NULL REFERENCES "Election"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "number" INTEGER NOT NULL CHECK ("number" BETWEEN 1 AND 10),
  "tokenHash" TEXT NOT NULL,
  "pairExpiresAt" TIMESTAMPTZ(3),
  PRIMARY KEY ("electionId", "number")
);
