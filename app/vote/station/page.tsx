import Link from "next/link";

export default async function StationPage({ searchParams }: { searchParams: Promise<{ ralat?: string }> }) {
  const { ralat } = await searchParams;
  return (
    <section className="card mx-auto max-w-[420px]">
      <h2 className="text-lg font-bold">Padankan tablet pengundian</h2>
      <p className="mut mt-2">Sambung ke rangkaian dewan dan masukkan kod daripada petugas.</p>
      {ralat && <p role="alert">Kod tidak sah, sudah digunakan atau tamat tempoh. Semak rangkaian dewan.</p>}
      <form method="post" action="/vote/station/pair" className="my-3 grid gap-2">
        <label>Kod tablet<input name="code" required maxLength={43} autoComplete="off" spellCheck={false} /></label>
        <button className="btn" type="submit">Padankan tablet</button>
      </form>
      <Link href="/vote" className="underline">Halaman pengundi</Link>
    </section>
  );
}
