import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "../services/supabaseClient";

export type AuthStatus = "disabled" | "loading" | "signed_out" | "signed_in";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

function mapUser(user: User | null | undefined): AuthUser | null {
  if (!user) return null;
  const email = user.email ?? "";
  const metadataName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : "";
  return {
    id: user.id,
    email,
    displayName: metadataName || email.split("@")[0] || "Conta",
  };
}

function friendlyAuthError(message: string): string {
  const value = message.toLowerCase();
  if (value.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Confira os dados e tente novamente.";
  }
  if (value.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar. Verifique a caixa de entrada.";
  }
  if (value.includes("user already registered")) {
    return "Já existe uma conta com este e-mail. Use a opção Entrar.";
  }
  if (value.includes("password should be at least")) {
    return "A senha é curta demais. Use pelo menos 6 caracteres.";
  }
  if (value.includes("rate limit") || value.includes("too many")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos.";
  }
  if (value.includes("invalid email") || value.includes("email address")) {
    return "Informe um e-mail válido.";
  }
  return message;
}

interface UseAuthResult {
  configured: boolean;
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  clearError: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  getAccessToken: () => Promise<string | null>;
}

function applySession(
  session: Session | null,
  setStatus: (status: AuthStatus) => void,
  setUser: (user: AuthUser | null) => void,
): void {
  if (session?.user) {
    setUser(mapUser(session.user));
    setStatus("signed_in");
    return;
  }
  setUser(null);
  setStatus("signed_out");
}

export function useAuth(): UseAuthResult {
  const [status, setStatus] = useState<AuthStatus>(
    isSupabaseConfigured ? "loading" : "disabled",
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setStatus("disabled");
      return;
    }

    let active = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        applySession(data.session, setStatus, setUser);
      })
      .catch(() => {
        if (active) setStatus("signed_out");
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        applySession(session, setStatus, setUser);
      },
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      setError("O login ainda não está configurado neste ambiente.");
      return;
    }
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) {
      setError(friendlyAuthError(authError.message));
      throw new Error(friendlyAuthError(authError.message));
    }
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, displayName: string) => {
      if (!supabase) {
        setError("O cadastro ainda não está configurado neste ambiente.");
        return { needsConfirmation: false };
      }
      setError(null);
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: displayName.trim() || email.split("@")[0] },
        },
      });
      if (authError) {
        setError(friendlyAuthError(authError.message));
        throw new Error(friendlyAuthError(authError.message));
      }
      return { needsConfirmation: !data.session };
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    await supabase.auth.signOut();
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) {
      setError("A recuperação de senha ainda não está configurada.");
      return;
    }
    setError(null);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: window.location.origin },
    );
    if (authError) {
      setError(friendlyAuthError(authError.message));
      throw new Error(friendlyAuthError(authError.message));
    }
  }, []);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  return {
    configured: isSupabaseConfigured,
    status,
    user,
    error,
    clearError,
    signIn,
    signUp,
    signOut,
    resetPassword,
    getAccessToken,
  };
}
