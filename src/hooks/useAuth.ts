import { createContext, useContext, useEffect, useState, ReactNode, createElement } from "react";
import { MOCK_USERS, DEMO_CREDENTIALS } from "@/lib/mock-data";
import type { User } from "@/types";

// ---------------------------------------------------------------------------
// Detect whether Supabase is configured. If not, fall back to mock auth.
// ---------------------------------------------------------------------------
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const IS_MOCK = !SUPABASE_URL || SUPABASE_URL === "your_supabase_project_url";

const SESSION_KEY = "questai_mock_user";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ error: string | null }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ---------------------------------------------------------------------------
// Mock auth implementation (no network calls)
// ---------------------------------------------------------------------------
function useMockAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = sessionStorage.getItem(SESSION_KEY);
    if (stored) {
      try { setUser(JSON.parse(stored)); } catch { /* ignore */ }
    }
    setLoading(false);
  }, []);

  async function login(email: string, password: string): Promise<{ error: string | null }> {
    const cred = DEMO_CREDENTIALS[email.toLowerCase()];
    if (!cred || cred.password !== password) return { error: "Invalid email or password" };
    const found = MOCK_USERS.find((u) => u.id === cred.userId) ?? null;
    if (!found) return { error: "User not found" };
    setUser(found);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(found));
    return { error: null };
  }

  async function logout() {
    setUser(null);
    sessionStorage.removeItem(SESSION_KEY);
  }

  return { user, loading, login, logout };
}

// ---------------------------------------------------------------------------
// Supabase auth implementation
// ---------------------------------------------------------------------------
function useSupabaseAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Dynamic import so Supabase module is never loaded in mock mode
  useEffect(() => {
    let subscription: { unsubscribe(): void } | null = null;

    import("@/lib/supabase").then(({ supabase }) => {
      async function loadProfile(userId: string) {
        const { data } = await supabase
          .from("users")
          .select("id, email, name, role")
          .eq("id", userId)
          .single();
        if (data) setUser(data as User);
      }

      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          loadProfile(session.user.id).finally(() => setLoading(false));
        } else {
          setLoading(false);
        }
      });

      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) loadProfile(session.user.id);
        else setUser(null);
      });
      subscription = data.subscription;
    });

    return () => subscription?.unsubscribe();
  }, []);

  async function login(email: string, password: string): Promise<{ error: string | null }> {
    const { supabase } = await import("@/lib/supabase");
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    if (data.user) {
      const { data: profile } = await supabase
        .from("users")
        .select("id, email, name, role")
        .eq("id", data.user.id)
        .single();
      if (profile) setUser(profile as User);
    }
    return { error: null };
  }

  async function logout() {
    const { supabase } = await import("@/lib/supabase");
    await supabase.auth.signOut();
    setUser(null);
  }

  return { user, loading, login, logout };
}

// ---------------------------------------------------------------------------
// Provider — picks implementation based on env
// ---------------------------------------------------------------------------
function AuthProviderInner({ children }: { children: ReactNode }) {
  const mock = useMockAuth();
  const supa = useSupabaseAuth();
  const value = IS_MOCK ? mock : supa;
  return createElement(AuthContext.Provider, { value }, children);
}

// Wrap so Supabase hook is only called when needed
export function AuthProvider({ children }: { children: ReactNode }) {
  if (IS_MOCK) {
    // Only use mock hook
    return createElement(MockOnlyProvider, {}, children);
  }
  return createElement(AuthProviderInner, {}, children);
}

function MockOnlyProvider({ children }: { children: ReactNode }) {
  const value = useMockAuth();
  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export { IS_MOCK };
