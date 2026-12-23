import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Step = { href: string; label: string };

/** One day or month at a time; `after` is left out on the newest one. */
export function StepNav({ label, title, note, before, after }: { label: string; title: string; note?: string; before: Step; after?: Step }) {
  const button = cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-11");
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-2 rounded-md border bg-card p-1 print:hidden">
      <Link href={before.href} prefetch={false} className={button} aria-label={before.label}>
        <ChevronLeft aria-hidden />
      </Link>
      <p className="text-center font-semibold">
        {title}
        {note ? <span className="block text-xs font-normal text-muted-foreground">{note}</span> : null}
      </p>
      {after ? (
        <Link href={after.href} prefetch={false} className={button} aria-label={after.label}>
          <ChevronRight aria-hidden />
        </Link>
      ) : (
        <span className="size-11" aria-hidden />
      )}
    </nav>
  );
}
