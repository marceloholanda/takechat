import Link from "next/link";
import { BrandMark } from "@/components/nucleo/icons";

interface PublicSiteHeaderProps {
  active?: "home" | "templates";
}

const navLinks = [
  { label: "Templates", href: "/templates", key: "templates" },
  { label: "Agencies", href: "/instagram-dm-automation-agencies", key: "agencies" },
  { label: "Pricing", href: "/#pricing", key: "pricing" },
  { label: "Security", href: "/#security", key: "security" },
];

export default function PublicSiteHeader({ active }: PublicSiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-background">
      <div className="mx-auto flex h-[4.75rem] w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 text-lg font-medium uppercase text-white"
          aria-label="TakeChat home"
        >
          <BrandMark size={36} /> TakeChat
        </Link>

        <nav className="hidden items-center md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              aria-current={active === link.key ? "page" : undefined}
              className={`inline-flex min-h-11 items-center px-3 ${
                active === link.key ? "text-accent" : "text-foreground hover:text-accent"
              }`}
            >
              {active === link.key ? `[${link.label}]` : link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden min-h-11 items-center px-3 uppercase text-muted hover:text-accent sm:inline-flex"
          >
            Sign in
          </Link>
          <Link href="/login" className="btn btn-primary">
            Start free
          </Link>
        </div>
      </div>
    </header>
  );
}
