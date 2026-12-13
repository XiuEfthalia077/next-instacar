import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import { InstaCarLogo } from "@/components/common/instacar-logo";
import { OFFICIAL_RENTAL_AGREEMENT } from "@/lib/constants/rental-agreement";

export const metadata: Metadata = {
  title: "Terms & Conditions (Annex A)",
  description:
    "Official Self-Drive Car Rental Agreement (Annex A) — Terms and Conditions governing vehicle rentals with INSTACAR TRANSPORT.",
};

function parseAgreementLines(text: string) {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      if (/^[IVX]+\.\s+/.test(line)) {
        return { id: idx, type: "heading" as const, text: line };
      }
      if (/^[a-o]\.\s+/.test(line)) {
        return { id: idx, type: "subitem" as const, text: line };
      }
      if (/^\d+\.\d+\.?\s+/.test(line)) {
        return { id: idx, type: "clause" as const, text: line };
      }
      if (line === "END OF ANNEX “A”" || line === 'END OF ANNEX "A"') {
        return { id: idx, type: "end" as const, text: line };
      }
      return { id: idx, type: "paragraph" as const, text: line };
    });
}

export default function TermsPage() {
  const blocks = parseAgreementLines(OFFICIAL_RENTAL_AGREEMENT);

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-[#ffcc00] selection:text-black">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            href="/"
            aria-label="InstaCar Home"
            className="inline-flex items-center transition-opacity hover:opacity-80"
          >
            <InstaCarLogo
              tone="auto"
              showTagline={true}
              className="h-9 w-auto"
            />
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <Link
              href="/privacy"
              className="font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#ffcc00] px-3 py-1.5 font-bold text-black hover:bg-[#e6b800] transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 border-b border-border pb-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#ffcc00] mb-2">
            <ShieldCheck className="size-4" />
            <span>INSTACAR TRANSPORT &bull; Annex &ldquo;A&rdquo;</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            (ANNEX &ldquo;A&rdquo;) Terms and Conditions
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground">
            Self-Drive Car Rental Agreement &bull; Pandac, Pavia, Iloilo &bull; +639175540394 / +639915907335
          </p>
        </div>

        <article className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          {blocks.map((block) => {
            if (block.type === "heading") {
              return (
                <h2
                  key={block.id}
                  className="pt-5 pb-1 text-base sm:text-lg font-extrabold tracking-tight text-foreground border-b border-border/60"
                >
                  {block.text}
                </h2>
              );
            }
            if (block.type === "subitem") {
              return (
                <p key={block.id} className="pl-5 text-sm leading-relaxed text-muted-foreground">
                  {block.text}
                </p>
              );
            }
            if (block.type === "clause") {
              return (
                <p key={block.id} className="text-sm leading-relaxed text-foreground/90 dark:text-muted-foreground">
                  {block.text}
                </p>
              );
            }
            if (block.type === "end") {
              return (
                <p
                  key={block.id}
                  className="pt-6 text-center text-xs font-bold uppercase tracking-widest text-foreground border-t border-border/70"
                >
                  {block.text}
                </p>
              );
            }
            return (
              <p key={block.id} className="text-sm leading-relaxed text-muted-foreground">
                {block.text}
              </p>
            );
          })}
        </article>

        {/* Bottom Navigation Actions */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-xs">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-bold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-4" />
            Back to Home
          </Link>

          <div className="flex items-center gap-4">
            <Link
              href="/privacy"
              className="font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              Privacy Policy &rarr;
            </Link>
            <Link
              href="/login"
              className="font-bold text-amber-700 dark:text-[#ffcc00] hover:underline"
            >
              Sign In to Account
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
