import { cn } from "@/lib/utils";
import { avatarColour, initials } from "@/lib/look";

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold text-white",
        avatarColour(name),
        size === "lg" ? "size-10 text-sm" : size === "md" ? "size-6 text-[10px]" : "size-5 text-[9px]",
      )}
    >
      {initials(name)}
    </span>
  );
}
