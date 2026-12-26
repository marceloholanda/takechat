import Link from "next/link";
import { BrandMark } from "@/components/nucleo/icons";

interface LegalShellProps {
  title: string;
  description: string;
  updatedAt: string;
  children: React.ReactNode;
}

export default function LegalShell({
  title,
  description,
  updatedAt,
  children,
}: LegalShellProps) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header>
        <div className="mx-auto flex h-[4.75rem] max-w-5xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-3 text-lg font-medium uppercase text-white">
            <BrandMark size={36} /> TakeChat
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center uppercase text-muted hover:text-accent"
          >
            Sign in
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-3xl px-5 py-12">
        <p className="bracket">Last updated {updatedAt}</p>
        <h1 className="page-title mt-4">{title}</h1>
        <p className="mt-5 text-base text-muted">{description}</p>
        <div className="mt-10 space-y-8 text-sm leading-7 text-foreground">
          {children}
        </div>
      </article>
    </main>
  );
}
