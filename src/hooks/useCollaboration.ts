import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { PresenceUser } from "@/types";

const HEARTBEAT_INTERVAL = 10_000; // 10 s
const PRESENCE_TTL = 20_000;        // 20 s

export function useCollaboration(questionnaireId: string | null, userId: string | null) {
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [locks, setLocks] = useState<Record<string, string | null>>({});

  // Heartbeat via Supabase Realtime presence
  useEffect(() => {
    if (!questionnaireId || !userId) return;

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
        if (status === "SUBSCRIBED") {
          await channel.track({ name: userId, question_id: null });
        }
      });

    // Also poll presence_sessions table as fallback
    async function fetchPresence() {
      const cutoff = new Date(Date.now() - PRESENCE_TTL).toISOString();
      const { data } = await supabase
        .from("presence_sessions")
        .select("user_id, users(name), question_id, last_seen")
        .eq("questionnaire_id", questionnaireId!)
        .gte("last_seen", cutoff);

      if (data) {
        setPresence(
          data.map((r: { user_id: string; users: { name: string } | null; question_id: string | null; last_seen: string }) => ({
            user_id: r.user_id,
            name: r.users?.name ?? r.user_id,
            question_id: r.question_id,
            last_seen: r.last_seen,
          }))
        );
      }
    }

    // Heartbeat — upsert into presence_sessions
    async function sendHeartbeat(questionId?: string) {
      await supabase.from("presence_sessions").upsert(
        {
          user_id: userId!,
          questionnaire_id: questionnaireId!,
          question_id: questionId ?? null,
          last_seen: new Date().toISOString(),
        },
        { onConflict: "user_id,questionnaire_id" }
      );
      await fetchPresence();
    }

    sendHeartbeat();
    const timer = setInterval(() => sendHeartbeat(), HEARTBEAT_INTERVAL);

    // Subscribe to lock changes
    const lockChannel = supabase
      .channel(`locks:${questionnaireId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "answers" },
        (payload) => {
          const { question_id, locked_by } = payload.new as { question_id: string; locked_by: string | null };
          if (question_id) {
            setLocks((prev) => ({ ...prev, [question_id]: locked_by }));
          }
        }
      )
      .subscribe();

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
      supabase.removeChannel(lockChannel);
    };
  }, [questionnaireId, userId]);

  const acquireLock = useCallback(
    async (questionId: string): Promise<boolean> => {
      if (!userId) return false;
      const { data: current } = await supabase
        .from("answers")
        .select("locked_by, locked_at")
        .eq("question_id", questionId)
        .single();

      if (current?.locked_by && current.locked_by !== userId) {
        const lockedAt = new Date(current.locked_at as string).getTime();
        if (Date.now() - lockedAt < 30_000) return false; // held by another user
      }

      const { error } = await supabase
        .from("answers")
        .update({ locked_by: userId, locked_at: new Date().toISOString() })
        .eq("question_id", questionId);

      if (!error) {
        setLocks((prev) => ({ ...prev, [questionId]: userId }));
        return true;
      }
      return false;
    },
    [userId]
  );

  const releaseLock = useCallback(
    async (questionId: string) => {
      if (!userId) return;
      await supabase
        .from("answers")
        .update({ locked_by: null, locked_at: null })
        .eq("question_id", questionId)
        .eq("locked_by", userId);
      setLocks((prev) => ({ ...prev, [questionId]: null }));
    },
    [userId]
  );

  return { presence, locks, acquireLock, releaseLock };
}
