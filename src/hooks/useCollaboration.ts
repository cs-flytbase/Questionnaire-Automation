import { useState, useEffect, useCallback } from "react";
import { IS_MOCK } from "@/hooks/useAuth";
import { MOCK_USERS } from "@/lib/mock-data";
import type { PresenceUser } from "@/types";

export function useCollaboration(questionnaireId: string | null, userId: string | null) {
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [locks, setLocks] = useState<Record<string, string | null>>({});

  // In mock mode: seed presence with the current user immediately
  useEffect(() => {
    if (!userId || !questionnaireId) return;
    if (IS_MOCK) {
      const me = MOCK_USERS.find((u) => u.id === userId);
      if (me) {
        setPresence([{ user_id: userId, name: me.name, question_id: null, last_seen: new Date().toISOString() }]);
      }
      return;
    }
    // Supabase realtime presence (only when configured)
    let cleanup: (() => void) | undefined;
    import("@/lib/supabase").then(({ supabase }) => {
      const channel = supabase.channel(`questionnaire:${questionnaireId}`, {
        config: { presence: { key: userId } },
      });
      channel
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<{ name: string; question_id: string | null }>();
          const users: PresenceUser[] = Object.entries(state).map(([uid, metas]) => ({
            user_id: uid,
            name: (metas[0] as { name: string; question_id: string | null }).name,
            question_id: (metas[0] as { name: string; question_id: string | null }).question_id,
            last_seen: new Date().toISOString(),
          }));
          setPresence(users);
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") await channel.track({ name: userId, question_id: null });
        });
      cleanup = () => supabase.removeChannel(channel);
    });
    return () => cleanup?.();
  }, [questionnaireId, userId]);

  const acquireLock = useCallback(
    async (questionId: string): Promise<boolean> => {
      if (!userId) return false;
      const held = locks[questionId];
      if (held && held !== userId) return false; // locked by someone else
      setLocks((prev) => ({ ...prev, [questionId]: userId }));
      if (!IS_MOCK) {
        const { supabase } = await import("@/lib/supabase");
        await supabase.from("answers")
          .update({ locked_by: userId, locked_at: new Date().toISOString() })
          .eq("question_id", questionId);
      }
      return true;
    },
    [userId, locks]
  );

  const releaseLock = useCallback(
    async (questionId: string) => {
      setLocks((prev) => ({ ...prev, [questionId]: null }));
      if (!IS_MOCK && userId) {
        const { supabase } = await import("@/lib/supabase");
        await supabase.from("answers")
          .update({ locked_by: null, locked_at: null })
          .eq("question_id", questionId)
          .eq("locked_by", userId);
      }
    },
    [userId]
  );

  return { presence, locks, acquireLock, releaseLock };
}
