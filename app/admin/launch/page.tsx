import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "../../../lib/admin-auth";
import { activeElection } from "../../../lib/admin-election";
import { prisma } from "../../../lib/db";
import { electionControls, electionLabels } from "../../../lib/election";
import { formatMalaysiaTime, scheduleValue } from "../../../lib/malaysia-time";
import { RefreshData } from "../../refresh-data";
import { AdminNav } from "../admin-nav";
import { venueAccess } from "../../../lib/venue";
import { BallotForm } from "../ballot-form";

export default async function LaunchPage({ searchParams }: { searchParams: Promise<{ dewan?: string }> }) {
  if (!await currentAdmin()) redirect("/admin/login");
  const election = await activeElection();
  if (!election) return <p>Tiada pilihan raya.</p>;
  const ballots = await prisma.ballot.count({ where: { electionId: election.id } });
  const controls = electionControls(election, ballots);

  const { dewan } = await searchParams;
  const access = await venueAccess();
  const stations = await prisma.venueStation.findMany({ where: { electionId: election.id }, orderBy: { number: "asc" }, select: { number: true, pairExpiresAt: true } });
  return (
    <>
      <AdminNav current="/admin/launch" />
      <RefreshData />
      <section className="card">
        <h2 className="font-bold">Status: {electionLabels[controls.status]}</h2>
        <p className="mut my-2">Pengundi hanya boleh mengundi ketika status Sedang dibuka.</p>
        {election.startsAt && <p>Mula: <time dateTime={election.startsAt.toISOString()}>{formatMalaysiaTime(election.startsAt)}</time></p>}
        {election.endsAt && <p>Tamat: <time dateTime={election.endsAt.toISOString()}>{formatMalaysiaTime(election.endsAt)}</time></p>}
        <div className="mt-3 flex flex-wrap items-start gap-2">
          {controls.canOpen && <BallotForm electionId={election.id} action="election-open" label="Buka undian sekarang" plain
            confirmText="Buka undian sekarang? Struktur ballot akan dikunci." />}
          {controls.canClose && <BallotForm electionId={election.id} action="election-close" label="Tutup undian" plain
            confirmText="Tutup undian sekarang?" />}
          {controls.canReset && <BallotForm electionId={election.id} action="election-draft" label="Kembali ke draf" plain
            confirmText="Kembali ke draf dan kosongkan jadual undian?" />}
        </div>
      </section>
      <section className="card">
        <h2 className="font-bold">Undian dalam dewan</h2>
        <p className="mut">Status: {election.venueIps.length ? "Aktif" : "Tidak aktif"}. Tetapkan jadual dengan masa tamat untuk mod ini.</p>
        {dewan && <p role="status">{dewan === "ok" ? "Tetapan atau tablet dikemas kini." : "Perubahan tidak dapat disimpan. Semak status undian, rangkaian dan alamat IP."}</p>}
        {controls.canSchedule && <form method="post" action="/admin/venue" className="my-3 grid gap-2">
          <input type="hidden" name="action" value="settings" />
          <label>Alamat IP keluar dewan<input name="ips" defaultValue={election.venueIps.join(", ")} maxLength={1000} /></label>
          <p className="mut">IP peranti ini: {access.ip}. Pisahkan alamat dengan koma. Kosongkan untuk mematikan mod. Menyimpan akan membatalkan kelulusan tablet lama.</p>
          <button className="btn" type="submit">Simpan akses dewan</button>
        </form>}
        {!!election.venueIps.length && <>
          {controls.status !== "CLOSED" && <>
            <p className="mut">Jana satu kod bagi setiap tablet. Kod sah 10 minit dan boleh digunakan sekali. Kod baharu menggantikan kelulusan bagi nombor itu.</p>
            <BallotForm electionId={election.id} action="venue-pair-code" label="Jana kod tablet">
              <label>Nombor tablet<input name="number" type="number" min={1} max={10} required /></label>
            </BallotForm>
            <Link href="/vote/station" className="underline">Halaman padanan tablet</Link>
          </>}
          <ul>{stations.map(station => <li key={station.number} className="my-2">
            <form method="post" action="/admin/venue" className="flex items-center gap-2">
              <input type="hidden" name="action" value="revoke" />
              <input type="hidden" name="number" value={station.number} />
              <span>Tablet {station.number} · {station.pairExpiresAt ? "Belum dipadankan" : "Diluluskan"}</span><button className="ghost" type="submit">Batal kelulusan</button>
            </form>
          </li>)}</ul>
        </>}
      </section>
      {controls.canSchedule && <section className="card">
        <h2 className="font-bold">Jadualkan</h2>
        <p className="mut my-2">Waktu Malaysia (Asia/Kuala Lumpur)</p>
        <BallotForm electionId={election.id} action="election-schedule" label="Simpan jadual">
          <label>Mula<input type="datetime-local" name="startsAt" step={1} defaultValue={scheduleValue(election.startsAt)} required /></label>
          <label>Tamat<input type="datetime-local" name="endsAt" step={1} defaultValue={scheduleValue(election.endsAt)} required /></label>
        </BallotForm>
      </section>}
    </>
  );
}
