import Link from "next/link";
import { BRAND, TERMS_VERSION } from "@/lib/brand";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-ink">
      <header className="border-b border-ink-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="font-display text-xl font-extrabold tracking-tight">
            {BRAND.name}
          </Link>
          <nav className="flex gap-4 text-sm text-mist">
            <Link href="/terms" className="hover:text-paper">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-paper">
              Privacy
            </Link>
          </nav>
        </div>
      </header>
      <article className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-mist">Last updated: {TERMS_VERSION}</p>
        <div className="legal mt-8 space-y-4 text-[15px] leading-relaxed text-paper/90">{children}</div>
      </article>
    </main>
  );
}

export function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="!mt-9 font-display text-xl font-bold tracking-tight text-paper">{children}</h2>;
}

export function UL({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}

// Small links to the legal pages. Used under the sign-up card and in the studio.
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={className}>
      <Link href="/terms" className="underline underline-offset-2 hover:text-paper">
        Terms of Service
      </Link>
      {" · "}
      <Link href="/privacy" className="underline underline-offset-2 hover:text-paper">
        Privacy Policy
      </Link>
    </p>
  );
}
