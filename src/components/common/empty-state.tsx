import { cn } from "@/lib/utils";

/**
 * Centred empty placeholder — the legacy `.empty-state` block that every
 * listing shows when there are no rows.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  headingLevel = "h3",
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-6 py-14 text-center",
        className,
      )}
    >
      {Icon ? (
        <span className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-[#ffcc00]/12 text-[#b38a00] dark:text-[#ffd700]">
          <Icon className="size-6" />
        </span>
      ) : null}
      <Heading className="text-base font-extrabold text-foreground">{title}</Heading>
      {description ? (
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
