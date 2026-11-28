import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { ensureDefaultLocalSession } from "@/lib/localDb";
import { useTheme } from "@/contexts/ThemeContext";
import type { Profile } from "@/types/database";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null; needsLocalPicker?: boolean }>;
  signInWithLocalGoogle: (email: string, fullName: string) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<Profile | null>;
  updateProfile: (
    updates: Partial<Profile>
  ) => Promise<{ data: Profile | null; error: string | null }>;
  uploadAvatar: (file: File) => Promise<{ url: string | null; error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setTheme } = useTheme();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOrCreateProfile = useCallback(
    async (authUser: User): Promise<Profile | null> => {
      if (!isSupabaseConfigured) return null;

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (error) {
        console.error("Error fetching profile:", error.message);
        return null;
      }

      if (data) {
        const typed = data as Profile;
        setProfile(typed);
        if (typed.theme === "light" || typed.theme === "dark") {
          setTheme(typed.theme);
        }
        return typed;
      }

      const fallbackName =
        (authUser.user_metadata?.full_name as string | undefined) ||
        authUser.email?.split("@")[0] ||
        "";

      const { data: created, error: insertErr } = await supabase
        .from("profiles")
        .upsert(
          {
            id: authUser.id,
            email: authUser.email ?? null,
            full_name: fallbackName,
            theme: "dark",
            onboarding_completed: !isSupabaseConfigured,
          },
          { onConflict: "id" }
        )
        .select("*")
        .single();

      if (insertErr) {
        console.error("Error creating profile:", insertErr.message);
        return null;
      }

      const typedCreated = created as Profile;
      setProfile(typedCreated);
      return typedCreated;
    },
    [setTheme]
  );

  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured) {
      ensureDefaultLocalSession();
    }

    supabase.auth
      .getSession()
      .then(async ({ data: { session: activeSession } }) => {
        if (!mounted) return;
        setSession(activeSession);
        setUser(activeSession?.user ?? null);
        if (activeSession?.user) {
          await fetchOrCreateProfile(activeSession.user);
        }
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        void fetchOrCreateProfile(nextSession.user);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchOrCreateProfile]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  };

  const signInWithGoogle = async () => {
    if (!isSupabaseConfigured) {
      return { error: null, needsLocalPicker: true };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    return { error: error ? error.message : null, needsLocalPicker: false };
  };

  const signInWithLocalGoogle = async (email: string, fullName: string) => {
    const normalized = email.trim().toLowerCase();
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: normalized,
      password: "google-local-oauth",
    });
    if (!signInErr) {
      return { error: null };
    }
    const { error: signUpErr } = await supabase.auth.signUp({
      email: normalized,
      password: "google-local-oauth",
      options: { data: { full_name: fullName.trim() || normalized.split("@")[0] } },
    });
    return { error: signUpErr ? signUpErr.message : null };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/auth/login`,
      },
    });
    if (error) {
      return { error: error.message, needsEmailConfirmation: false };
    }
    const needsEmailConfirmation = !data.session;
    return { error: null, needsEmailConfirmation };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
    setUser(null);
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/update-password`,
    });
    return { error: error ? error.message : null };
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error ? error.message : null };
  };

  const refreshProfile = async () => {
    if (!user) return null;
    return fetchOrCreateProfile(user);
  };

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user) return { data: null, error: "Not authenticated" };

    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id)
      .select("*")
      .single();

    if (error) {
      return { data: null, error: error.message };
    }

    const typed = data as Profile;
    setProfile(typed);
    if (updates.theme === "light" || updates.theme === "dark") {
      setTheme(updates.theme);
    }
    return { data: typed, error: null };
  };

  const uploadAvatar = async (file: File) => {
    if (!user) return { url: null, error: "Not authenticated" };
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const filePath = `${user.id}/avatar-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      return { url: null, error: uploadError.message };
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
    return { url: data.publicUrl, error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        signIn,
        signInWithGoogle,
        signInWithLocalGoogle,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
        refreshProfile,
        updateProfile,
        uploadAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
