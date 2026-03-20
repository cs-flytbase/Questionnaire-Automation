import type { PresenceUser } from "@/types";

interface PresenceBarProps {
  users: PresenceUser[];
  currentUserId: string;
}

const COLORS = [
  "bg-violet-500", "bg-pink-500", "bg-teal-500",
  "bg-orange-500", "bg-cyan-500", "bg-rose-500",
];

function initials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function PresenceBar({ users, currentUserId }: PresenceBarProps) {
  const others = users.filter((u) => u.user_id !== currentUserId);
  if (others.length === 0) return null;

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Also viewing:</span>
      <div className="flex -space-x-1">
        {others.slice(0, 5).map((u, i) => (
          <div
            key={u.user_id}
            title={u.name}
            className={`h-7 w-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white ring-2 ring-white ${COLORS[i % COLORS.length]}`}
          >
            {initials(u.name)}
          </div>
        ))}
        {others.length > 5 && (
          <div className="h-7 w-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white bg-gray-400 ring-2 ring-white">
            +{others.length - 5}
          </div>
        )}
      </div>
    </div>
  );
}
