import Link from "next/link";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-ink px-5 py-16 text-center">
      <div className="max-w-md">
        <p className="font-display text-sm font-extrabold tracking-tight text-mist">{BRAND.name}</p>
        <p className="mt-6 font-display text-8xl font-extrabold leading-none tracking-tight text-tally sm:text-9xl">404</p>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight sm:text-3xl">This page does not exist</h1>
        <p className="mt-3 text-mist">The link may be old or mistyped. Nothing is broken on your account.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-tally">
            Go to the home page
          </Link>
          <Link href="/studio" className="btn-ghost">
            Open the studio
          </Link>
        </div>
      </div>
    </main>
  );
}
