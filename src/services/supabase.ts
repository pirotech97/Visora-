import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  getSupabase,
  isSupabaseConfigured,
  getSupabaseDomain,
  getSupabaseUrl,
  getSupabaseAnonKey,
  checkSupabaseHealth,
  initSupabase as initSupabaseClient
} from '../lib/supabase';
import type {
  DocumentData,
  DocumentRecord,
  MessageRecord,
  DocumentStatus,
  CreditTransaction,
  ExtractResult,
  UserProfile,
  SignUpData,
  MediaOptionsResponse,
  VideoGeneratePayload,
  AudioGeneratePayload,
  MediaGeneratePayload,
  MediaRecord,
  VideoProjectGeneratePayload,
  VideoProjectRecord,
  VideoProjectScene,
  DevisFacturesAccessInfo
} from '../types';
import {
  isPurchaseRequiredSignal,
  parseDevisFacturesAccessPayload
} from './devisAccess';

export {
  getSupabase,
  isSupabaseConfigured,
  getSupabaseDomain,
  getSupabaseUrl,
  getSupabaseAnonKey,
  checkSupabaseHealth
};

let supabaseClient: SupabaseClient | null = getSupabase();

export function initSupabase(url?: string, anonKey?: string): boolean {
  const success = initSupabaseClient(url, anonKey);
  supabaseClient = getSupabase();
  return success;
}

export function isSupabaseReady(): boolean {
  supabaseClient = getSupabase();
  return isSupabaseConfigured() && supabaseClient !== null;
}

// ----------------------------------------------------
// LOCAL DEMO / FALLBACK STORAGE (if Supabase not configured)
// ----------------------------------------------------
const LOCAL_STORAGE_USER_KEY = 'visora_demo_user';
const LOCAL_STORAGE_DOCS_KEY = 'visora_demo_docs';
const LOCAL_STORAGE_MSGS_KEY = 'visora_demo_msgs';

function getLocalUser(): UserProfile | null {
  const saved = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
  if (!saved) return null;
  try {
    return JSON.parse(saved);
  } catch {
    return null;
  }
}

function getLocalDocuments(userId: string): DocumentRecord[] {
  const saved = localStorage.getItem(LOCAL_STORAGE_DOCS_KEY);
  if (!saved) return [];
  try {
    const all: DocumentRecord[] = JSON.parse(saved);
    return all.filter((d) => d.user_id === userId);
  } catch {
    return [];
  }
}

function saveLocalDocuments(docs: DocumentRecord[]) {
  const saved = localStorage.getItem(LOCAL_STORAGE_DOCS_KEY);
  let all: DocumentRecord[] = [];
  try {
    if (saved) all = JSON.parse(saved);
  } catch {
    all = [];
  }
  // merge or replace
  const map = new Map<string, DocumentRecord>();
  all.forEach((d) => map.set(d.id, d));
  docs.forEach((d) => map.set(d.id, d));
  localStorage.setItem(LOCAL_STORAGE_DOCS_KEY, JSON.stringify(Array.from(map.values())));
}

function getLocalMessages(userId: string): MessageRecord[] {
  const saved = localStorage.getItem(LOCAL_STORAGE_MSGS_KEY);
  if (!saved) return [];
  try {
    const all: MessageRecord[] = JSON.parse(saved);
    return all.filter((m) => m.user_id === userId);
  } catch {
    return [];
  }
}

function saveLocalMessages(msgs: MessageRecord[]) {
  const saved = localStorage.getItem(LOCAL_STORAGE_MSGS_KEY);
  let all: MessageRecord[] = [];
  try {
    if (saved) all = JSON.parse(saved);
  } catch {
    all = [];
  }
  const map = new Map<string, MessageRecord>();
  all.forEach((m) => map.set(m.id, m));
  msgs.forEach((m) => map.set(m.id, m));
  localStorage.setItem(LOCAL_STORAGE_MSGS_KEY, JSON.stringify(Array.from(map.values())));
}

// ----------------------------------------------------
// AUTH & PROFILE FUNCTIONS
// ----------------------------------------------------

export function formatSupabaseAuthError(error: any): string {
  if (!error) return "Une erreur est survenue lors de l'authentification.";
  const msg = typeof error === 'string' ? error : (error.message || '');
  const lower = msg.toLowerCase();

  // 1. Réseau (Failed to fetch)
  if (
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed')
  ) {
    const domain = getSupabaseDomain();
    if (domain) {
      console.warn('Nom de domaine contacté :', domain);
    }
    return 'Impossible de joindre le serveur. Vérifie ta connexion ou réessaie dans un instant.';
  }

  // 2. Mot de passe incorrect
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid credentials') ||
    lower.includes('invalid_grant') ||
    lower.includes('wrong password')
  ) {
    return 'Mot de passe incorrect ou adresse e-mail inexistante.';
  }

  // 3. E-mail déjà utilisé
  if (
    lower.includes('user already registered') ||
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('user_already_exists')
  ) {
    return 'Cette adresse e-mail est déjà utilisée par un autre compte.';
  }

  // 4. E-mail non confirmé
  if (
    lower.includes('email not confirmed') ||
    lower.includes('email_not_confirmed') ||
    lower.includes('unconfirmed')
  ) {
    return "Ton adresse e-mail n'a pas encore été confirmée. Merci de vérifier ta boîte de réception.";
  }

  // 5. Mot de passe trop court
  if (
    lower.includes('password should be at least') ||
    lower.includes('weak_password') ||
    lower.includes('password is too short')
  ) {
    return 'Le mot de passe est trop court. Il doit comporter au moins 6 caractères.';
  }

  // 6. Trop de tentatives
  if (
    lower.includes('rate limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('429')
  ) {
    return 'Trop de tentatives en peu de temps. Merci de patienter quelques minutes avant de réessayer.';
  }

  // 7. Format e-mail invalide
  if (
    lower.includes('unable to validate email address') ||
    lower.includes('invalid email')
  ) {
    return "L'adresse e-mail saisie n'est pas valide.";
  }

  return msg || "Une erreur est survenue lors de l'authentification.";
}

export function isNetworkAuthError(error: any): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!error) return false;
  const msg = typeof error === 'string' ? error : String(error.message || error.name || '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed') ||
    lower.includes('offline')
  );
}

export function isRateLimitAuthError(error: any): boolean {
  if (!error) return false;
  const msg = typeof error === 'string' ? error : String(error.message || error.code || '');
  const lower = msg.toLowerCase();
  const status = typeof error === 'object' ? Number(error.status) : NaN;
  return (
    status === 429 ||
    lower.includes('rate limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('429')
  );
}

export function isEmailNotConfirmedError(error: any): boolean {
  if (!error) return false;
  const msg = typeof error === 'string' ? error : String(error.message || '');
  const code = typeof error === 'object' ? String(error.code || '') : '';
  const combined = `${msg} ${code}`.toLowerCase();
  return (
    combined.includes('email not confirmed') ||
    combined.includes('email_not_confirmed')
  );
}

export function isUserEmailConfirmed(
  user: Pick<UserProfile, 'emailConfirmedAt'> | null | undefined
): boolean {
  return Boolean(user && user.emailConfirmedAt);
}

export async function signUpWithEmail(
  email: string,
  password: string,
  profileData?: SignUpData
): Promise<{
  user: UserProfile | null;
  hasSession: boolean;
  emailConfirmationRequired: boolean;
  error: string | null;
}> {
  if (!isSupabaseConfigured() || !supabaseClient) {
    console.warn('Variables Supabase absentes');
    return {
      user: null,
      hasSession: false,
      emailConfirmationRequired: false,
      error: "Configuration manquante : l'adresse ou la clé du projet n'est pas définie."
    };
  }

  try {
    const cleanEmail = email.trim();
    const emailRedirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined;

    const { data, error } = await supabaseClient.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo,
        data: profileData
          ? {
              nom: profileData.nom.trim(),
              prenoms: profileData.prenoms.trim(),
              sexe: profileData.sexe,
              pays: profileData.pays,
              whatsapp: profileData.whatsapp.trim()
            }
          : undefined
      }
    });

    if (error) {
      const lower = `${error.message || ''} ${(error as any).code || ''}`.toLowerCase();
      // Ne jamais révéler qu'un compte existe déjà : afficher le même écran de confirmation
      if (
        lower.includes('user already registered') ||
        lower.includes('already registered') ||
        lower.includes('already exists') ||
        lower.includes('user_already_exists')
      ) {
        return {
          user: null,
          hasSession: false,
          emailConfirmationRequired: true,
          error: null
        };
      }
      if (isNetworkAuthError(error)) {
        return {
          user: null,
          hasSession: false,
          emailConfirmationRequired: false,
          error: 'Connexion impossible'
        };
      }
      if (isRateLimitAuthError(error)) {
        return {
          user: null,
          hasSession: false,
          emailConfirmationRequired: false,
          error: 'Trop de demandes. Réessaie dans quelques minutes.'
        };
      }
      return {
        user: null,
        hasSession: false,
        emailConfirmationRequired: false,
        error: formatSupabaseAuthError(error)
      };
    }

    if (data.user) {
      const meta = data.user.user_metadata || {};
      const mappedUser: UserProfile = {
        id: data.user.id,
        email: data.user.email || cleanEmail,
        nom: meta.nom || profileData?.nom || '',
        prenoms: meta.prenoms || profileData?.prenoms || '',
        sexe: meta.sexe || profileData?.sexe || '',
        pays: meta.pays || profileData?.pays || '',
        whatsapp: meta.whatsapp || profileData?.whatsapp || '',
        emailConfirmedAt: data.user.email_confirmed_at ?? null
      };
      // Toujours demander la confirmation après signUp (ne jamais ouvrir directement le tableau de bord)
      return {
        user: mappedUser,
        hasSession: Boolean(data.session),
        emailConfirmationRequired: true,
        error: null
      };
    }

    return {
      user: null,
      hasSession: false,
      emailConfirmationRequired: false,
      error: "Une erreur est survenue lors de l'inscription."
    };
  } catch (err: any) {
    if (isNetworkAuthError(err)) {
      return {
        user: null,
        hasSession: false,
        emailConfirmationRequired: false,
        error: 'Connexion impossible'
      };
    }
    return {
      user: null,
      hasSession: false,
      emailConfirmationRequired: false,
      error: formatSupabaseAuthError(err)
    };
  }
}

export async function handleAuthUrlCallback(): Promise<{
  status: 'confirmed' | 'confirmed_other_device' | 'expired' | 'error';
  message: string;
} | null> {
  if (typeof window === 'undefined') return null;
  if (window.location.pathname.startsWith('/reinitialiser-mot-de-passe')) {
    return null;
  }

  try {
    const searchParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(rawHash);

    const errorParam =
      searchParams.get('error') ||
      hashParams.get('error') ||
      searchParams.get('error_code') ||
      hashParams.get('error_code');
    const errorDesc =
      searchParams.get('error_description') || hashParams.get('error_description');

    const cleanCurrentUrl = (keepRemainingParams = true) => {
      searchParams.delete('code');
      searchParams.delete('token_hash');
      searchParams.delete('type');
      searchParams.delete('error');
      searchParams.delete('error_code');
      searchParams.delete('error_description');
      const cleanSearch =
        keepRemainingParams && searchParams.toString() ? `?${searchParams.toString()}` : '';
      const target = `${window.location.pathname || '/'}${cleanSearch}`;
      window.history.replaceState(null, '', target || '/');
    };

    if (errorParam || errorDesc) {
      const combined = `${errorParam || ''} ${errorDesc || ''}`.toLowerCase();
      cleanCurrentUrl(true);

      if (
        combined.includes('otp_expired') ||
        combined.includes('access_denied') ||
        combined.includes('expired') ||
        combined.includes('invalid') ||
        combined.includes('otp')
      ) {
        return {
          status: 'expired',
          message: "Ce lien n'est plus valide"
        };
      }

      return {
        status: 'error',
        message: decodeURIComponent(
          (errorDesc || "Impossible de valider ce lien d'authentification.").replace(/\+/g, ' ')
        )
      };
    }

    const code = searchParams.get('code');
    if (code && supabaseClient) {
      const { data, error } = await supabaseClient.auth.exchangeCodeForSession(code);
      cleanCurrentUrl(true);

      if (error) {
        if (isNetworkAuthError(error)) {
          return {
            status: 'error',
            message: 'Connexion impossible'
          };
        }
        const combined = `${error.message || ''} ${(error as any).code || ''}`.toLowerCase();
        // Si le lien est ouvert sur un autre appareil/navigateur, le vérificateur PKCE est absent
        // alors que Supabase a déjà validé l'adresse e-mail côté serveur.
        if (
          combined.includes('code verifier') ||
          combined.includes('code_verifier') ||
          combined.includes('pkce') ||
          combined.includes('flow_state')
        ) {
          return {
            status: 'confirmed_other_device',
            message:
              "E-mail confirmé. Reviens sur l'appareil où tu t'es inscrit ou connecte-toi ici."
          };
        }
        if (
          combined.includes('otp_expired') ||
          combined.includes('access_denied') ||
          combined.includes('expired') ||
          combined.includes('invalid') ||
          combined.includes('otp')
        ) {
          return {
            status: 'expired',
            message: "Ce lien n'est plus valide"
          };
        }
        return {
          status: 'expired',
          message: "Ce lien n'est plus valide"
        };
      }

      if (data?.session?.user) {
        return {
          status: 'confirmed',
          message: 'E-mail confirmé, bienvenue !'
        };
      }

      return {
        status: 'confirmed_other_device',
        message:
          "E-mail confirmé. Reviens sur l'appareil où tu t'es inscrit ou connecte-toi ici."
      };
    }

    const tokenHash = searchParams.get('token_hash');
    const queryType = searchParams.get('type');
    if (tokenHash && queryType !== 'recovery' && supabaseClient) {
      const otpType =
        queryType === 'email_change' || queryType === 'email' ? queryType : 'signup';
      const { data, error } = await supabaseClient.auth.verifyOtp({
        token_hash: tokenHash,
        type: otpType
      });
      cleanCurrentUrl(true);

      if (error) {
        if (isNetworkAuthError(error)) {
          return { status: 'error', message: 'Connexion impossible' };
        }
        return { status: 'expired', message: "Ce lien n'est plus valide" };
      }

      if (data?.session?.user) {
        return {
          status: 'confirmed',
          message: 'E-mail confirmé, bienvenue !'
        };
      }

      return {
        status: 'confirmed_other_device',
        message:
          "E-mail confirmé. Reviens sur l'appareil où tu t'es inscrit ou connecte-toi ici."
      };
    }

    const accessToken = hashParams.get('access_token');
    const hashType = hashParams.get('type');
    if (accessToken && hashType !== 'recovery') {
      let hasSession = false;
      if (supabaseClient) {
        const res = await supabaseClient.auth.getSession().catch(() => null);
        hasSession = Boolean(res?.data?.session?.user);
      }
      cleanCurrentUrl(true);
      if (hasSession) {
        return {
          status: 'confirmed',
          message:
            hashType === 'email_change'
              ? 'Nouvelle adresse e-mail confirmée !'
              : 'E-mail confirmé, bienvenue !'
        };
      }
      return {
        status: 'confirmed_other_device',
        message:
          "E-mail confirmé. Reviens sur l'appareil où tu t'es inscrit ou connecte-toi ici."
      };
    }
  } catch {
    return null;
  }

  return null;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{
  user: UserProfile | null;
  error: string | null;
  emailNotConfirmed?: boolean;
  networkError?: boolean;
}> {
  if (!isSupabaseConfigured() || !supabaseClient) {
    console.warn('Variables Supabase absentes');
    return {
      user: null,
      error: "Configuration manquante : l'adresse ou la clé du projet n'est pas définie."
    };
  }

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      if (isEmailNotConfirmedError(error)) {
        return {
          user: null,
          emailNotConfirmed: true,
          error: "Ton e-mail n'est pas encore confirmé"
        };
      }
      if (isNetworkAuthError(error)) {
        return {
          user: null,
          networkError: true,
          error: 'Connexion impossible'
        };
      }
      return { user: null, error: formatSupabaseAuthError(error) };
    }

    if (data.user) {
      let dbProfile: any = null;
      try {
        const { data: p } = await supabaseClient
          .from('profils')
          .select('*')
          .eq('id', data.user.id)
          .maybeSingle();
        dbProfile = p;
      } catch {
        // Ignorer si la table n'est pas accessible
      }

      const meta = data.user.user_metadata || {};
      return {
        user: {
          id: data.user.id,
          email: data.user.email || email.trim(),
          nom: dbProfile?.nom || meta.nom || '',
          prenoms: dbProfile?.prenoms || meta.prenoms || '',
          sexe: dbProfile?.sexe || meta.sexe || '',
          pays: dbProfile?.pays || meta.pays || '',
          whatsapp: dbProfile?.whatsapp || meta.whatsapp || '',
          emailConfirmedAt: data.user.email_confirmed_at ?? null
        },
        error: null
      };
    }

    return { user: null, error: "Une erreur est survenue lors de la connexion." };
  } catch (err: any) {
    if (isEmailNotConfirmedError(err)) {
      return {
        user: null,
        emailNotConfirmed: true,
        error: "Ton e-mail n'est pas encore confirmé"
      };
    }
    if (isNetworkAuthError(err)) {
      return {
        user: null,
        networkError: true,
        error: 'Connexion impossible'
      };
    }
    return { user: null, error: formatSupabaseAuthError(err) };
  }
}

export async function signOutUser(): Promise<void> {
  if (isSupabaseReady() && supabaseClient) {
    await supabaseClient.auth.signOut();
  }
  localStorage.removeItem(LOCAL_STORAGE_USER_KEY);
}

export function isPasswordValid(pwd: string): boolean {
  if (!pwd || pwd.length < 8) return false;
  const hasLetter = /[a-zA-Z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  return hasLetter && hasNumber;
}

export async function resetPasswordForEmail(
  email: string
): Promise<{ error: string | null; rateLimited?: boolean }> {
  if (!isSupabaseConfigured() || !supabaseClient) {
    return { error: "Configuration manquante : l'adresse ou la clé du projet n'est pas définie." };
  }

  try {
    const redirectTo = `${window.location.origin}/reinitialiser-mot-de-passe`;
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email.trim(), {
      redirectTo
    });

    if (error) {
      const msg = (error.message || '').toLowerCase();
      const status = (error as any).status;
      if (
        status === 429 ||
        msg.includes('rate limit') ||
        msg.includes('too many requests') ||
        msg.includes('over_email_send_rate_limit')
      ) {
        return { error: 'Trop de demandes. Réessaie dans quelques minutes.', rateLimited: true };
      }
      // Toujours neutre pour ne pas divulguer si un compte existe
      return { error: null };
    }

    return { error: null };
  } catch (err: any) {
    const msg = (err?.message || '').toLowerCase();
    if (err?.status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
      return { error: 'Trop de demandes. Réessaie dans quelques minutes.', rateLimited: true };
    }
    return { error: null };
  }
}

export async function updateUserPassword(
  password: string
): Promise<{ error: string | null; isSamePassword?: boolean }> {
  if (!isSupabaseConfigured() || !supabaseClient) {
    return { error: "Configuration manquante : l'adresse ou la clé du projet n'est pas définie." };
  }

  try {
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) {
      const msg = (error.message || '').toLowerCase();
      if (
        msg.includes('same password') ||
        msg.includes('different') ||
        msg.includes('same_password') ||
        msg.includes('should be different')
      ) {
        return { error: "Choisis un mot de passe différent de l'ancien.", isSamePassword: true };
      }
      return { error: "Impossible de modifier le mot de passe. Demande un nouveau lien." };
    }
    return { error: null };
  } catch (err: any) {
    const msg = (err?.message || '').toLowerCase();
    if (msg.includes('same password') || msg.includes('different') || msg.includes('same_password')) {
      return { error: "Choisis un mot de passe différent de l'ancien.", isSamePassword: true };
    }
    return { error: "Impossible de modifier le mot de passe. Demande un nouveau lien." };
  }
}

async function mapSupabaseAuthUserToProfile(authUser: User): Promise<UserProfile> {
  let dbProfile: any = null;
  if (supabaseClient) {
    try {
      const { data: p } = await supabaseClient
        .from('profils')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();
      dbProfile = p;
    } catch {
      // Ignorer
    }
  }

  const meta = authUser.user_metadata || {};
  return {
    id: authUser.id,
    email: authUser.email || '',
    nom: dbProfile?.nom || meta.nom || '',
    prenoms: dbProfile?.prenoms || meta.prenoms || '',
    sexe: dbProfile?.sexe || meta.sexe || '',
    pays: dbProfile?.pays || meta.pays || '',
    whatsapp: dbProfile?.whatsapp || meta.whatsapp || '',
    emailConfirmedAt: authUser.email_confirmed_at ?? null
  };
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  if (isSupabaseReady() && supabaseClient) {
    let authUser: User | null = null;
    const { data: sessionData } = await supabaseClient.auth.getSession();
    if (sessionData?.session?.user) {
      authUser = sessionData.session.user;
    } else {
      const { data } = await supabaseClient.auth.getUser();
      if (data?.user) {
        authUser = data.user;
      }
    }

    if (authUser) {
      return mapSupabaseAuthUserToProfile(authUser);
    }
    return null;
  }
  return getLocalUser();
}

export async function restoreSessionUserSafe(): Promise<{
  user: UserProfile | null;
  networkError: boolean;
}> {
  if (!isSupabaseReady() || !supabaseClient) {
    return { user: null, networkError: false };
  }
  try {
    const { data: sessionData, error: sessionErr } = await supabaseClient.auth.getSession();
    if (sessionErr) {
      if (isNetworkAuthError(sessionErr)) {
        return { user: null, networkError: true };
      }
      return { user: null, networkError: false };
    }
    const authUser = sessionData?.session?.user;
    if (!authUser) {
      return { user: null, networkError: false };
    }
    const user = await mapSupabaseAuthUserToProfile(authUser);
    return { user, networkError: false };
  } catch (err) {
    if (isNetworkAuthError(err)) {
      return { user: null, networkError: true };
    }
    return { user: null, networkError: false };
  }
}

export async function checkEmailConfirmationStatus(): Promise<{
  status: 'confirmed' | 'unconfirmed' | 'no_session' | 'network_error';
  user: UserProfile | null;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'network_error', user: null, error: 'Connexion impossible' };
  }
  if (!isSupabaseReady() || !supabaseClient) {
    return { status: 'network_error', user: null, error: 'Connexion impossible' };
  }

  try {
    const { data: userData, error: userErr } = await supabaseClient.auth.getUser();
    if (userErr && isNetworkAuthError(userErr)) {
      return { status: 'network_error', user: null, error: 'Connexion impossible' };
    }

    let authUser: User | null = userData?.user ?? null;

    if (authUser?.email_confirmed_at) {
      // Rafraîchir la session pour mettre à jour le jeton JWT avec le statut confirmé
      const { data: refreshed, error: refreshErr } = await supabaseClient.auth.refreshSession();
      if (refreshErr && isNetworkAuthError(refreshErr)) {
        return { status: 'network_error', user: null, error: 'Connexion impossible' };
      }
      if (refreshed?.user) {
        authUser = refreshed.user;
      }
      const mapped = await mapSupabaseAuthUserToProfile(authUser);
      return { status: 'confirmed', user: mapped };
    }

    // Deuxième tentative via refreshSession()
    const { data: refreshed, error: refreshErr } = await supabaseClient.auth.refreshSession();
    if (refreshErr && isNetworkAuthError(refreshErr)) {
      return { status: 'network_error', user: null, error: 'Connexion impossible' };
    }
    const refreshedUser = refreshed?.user ?? null;
    if (refreshedUser?.email_confirmed_at) {
      const mapped = await mapSupabaseAuthUserToProfile(refreshedUser);
      return { status: 'confirmed', user: mapped };
    }

    const candidate = refreshedUser || authUser;
    if (candidate) {
      const mapped = await mapSupabaseAuthUserToProfile(candidate);
      return { status: 'unconfirmed', user: mapped };
    }

    return { status: 'no_session', user: null };
  } catch (err) {
    if (isNetworkAuthError(err)) {
      return { status: 'network_error', user: null, error: 'Connexion impossible' };
    }
    return { status: 'unconfirmed', user: null };
  }
}

export async function restoreSessionUser(): Promise<UserProfile | null> {
  return getCurrentUser();
}

export function subscribeToAuthState(
  onStateChange: (event: string, user: UserProfile | null) => void
): { unsubscribe: () => void } {
  if (isSupabaseReady() && supabaseClient) {
    const {
      data: { subscription }
    } = supabaseClient.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (session?.user) {
          const user = await mapSupabaseAuthUserToProfile(session.user);
          onStateChange(event, user);
        }
      } else if (event === 'SIGNED_OUT') {
        onStateChange(event, null);
      }
    });

    return {
      unsubscribe: () => subscription.unsubscribe()
    };
  }

  return {
    unsubscribe: () => {}
  };
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<UserProfile>
): Promise<{ success: boolean; error: string | null }> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      const { error } = await supabaseClient
        .from('profils')
        .update({
          nom: updates.nom,
          prenoms: updates.prenoms,
          sexe: updates.sexe,
          pays: updates.pays,
          whatsapp: updates.whatsapp,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId);

      if (error) {
        // Repli gracieux : mise à jour des metadata de l'utilisateur
        const { error: authError } = await supabaseClient.auth.updateUser({
          data: {
            nom: updates.nom,
            prenoms: updates.prenoms,
            sexe: updates.sexe,
            pays: updates.pays,
            whatsapp: updates.whatsapp
          }
        });
        if (authError) {
          return {
            success: false,
            error: "Impossible d'enregistrer les modifications du profil. Merci de réessayer."
          };
        }
      }
      return { success: true, error: null };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  const current = getLocalUser();
  if (current) {
    const updated = { ...current, ...updates };
    localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(updated));
  }
  return { success: true, error: null };
}

// ----------------------------------------------------
// CREDITS & TRANSACTIONS (READ-ONLY)
// ----------------------------------------------------

export async function fetchUserCredits(userId: string): Promise<number | null> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      // 1. Lecture directe depuis la table credits avec filtrage par user_id
      let query = supabaseClient
        .from('credits')
        .select('solde');

      if (userId) {
        query = query.eq('user_id', userId);
      } else {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const currentUid = sessionData?.session?.user?.id;
        if (currentUid) {
          query = query.eq('user_id', currentUid);
        }
      }

      const { data: tableData, error: tableError } = await query.maybeSingle();

      if (!tableError && tableData && typeof tableData.solde === 'number') {
        return tableData.solde;
      }

      // Si la requête a réussi et qu'aucun enregistrement n'existe encore pour l'utilisateur
      if (!tableError && !tableData) {
        return 0;
      }

      // 2. Si la table est restreinte par RLS, tentative de repli via la fonction RPC mes_credits
      if (tableError) {
        try {
          const { data: rpcData, error: rpcError } = await supabaseClient.rpc('mes_credits');
          if (!rpcError && typeof rpcData === 'number') {
            return rpcData;
          }
        } catch {
          // RPC mes_credits non définie
        }
        return 0;
      }
    } catch (err: any) {
      console.warn('Notice fetching credits:', err?.message || err);
      return 0;
    }
  }

  // Local demo fallback
  const saved = localStorage.getItem('visora_local_credits_' + userId);
  return saved !== null ? parseInt(saved, 10) : 10;
}

export async function fetchCreditTransactions(userId: string): Promise<CreditTransaction[]> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      let query = supabaseClient
        .from('credit_transactions')
        .select('delta, motif, created_at')
        .order('created_at', { ascending: false })
        .limit(20);

      if (userId) {
        query = query.eq('user_id', userId);
      } else {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const currentUid = sessionData?.session?.user?.id;
        if (currentUid) {
          query = query.eq('user_id', currentUid);
        }
      }

      const { data, error } = await query;

      if (!error && Array.isArray(data)) {
        return data as CreditTransaction[];
      }
    } catch (err) {
      console.warn('Error fetching credit transactions from Supabase:', err);
    }
  }

  // Local demo fallback
  return [
    {
      delta: 10,
      motif: 'bonus_inscription',
      created_at: new Date().toISOString()
    }
  ];
}

// ----------------------------------------------------
// DOCUMENTS TABLE CRUD
// ----------------------------------------------------

export async function insertDocumentRecord(
  userId: string,
  fileName: string
): Promise<DocumentRecord> {
  const newDoc: DocumentRecord = {
    id: isSupabaseReady() ? crypto.randomUUID() : 'doc_' + Math.random().toString(36).substring(2, 9),
    user_id: userId,
    nom_fichier: fileName,
    json_document: null,
    statut: 'en_cours',
    created_at: new Date().toISOString()
  };

  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('documents')
        .insert({
          id: newDoc.id,
          user_id: userId,
          nom_fichier: fileName,
          json_document: null,
          statut: 'en_cours',
          created_at: newDoc.created_at
        })
        .select()
        .single();

      if (!error && data) {
        return data as DocumentRecord;
      }
    } catch (err) {
      console.warn('Error inserting doc to Supabase:', err);
    }
  }

  // Local fallback
  const existing = getLocalDocuments(userId);
  saveLocalDocuments([...existing, newDoc]);
  return newDoc;
}

export async function updateDocumentRecord(
  docId: string,
  userId: string,
  jsonDocument: DocumentData | null,
  statut: DocumentStatus
): Promise<DocumentRecord | null> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('documents')
        .update({
          json_document: jsonDocument,
          statut: statut
        })
        .eq('id', docId)
        .eq('user_id', userId)
        .select()
        .single();

      if (!error && data) {
        return data as DocumentRecord;
      }
    } catch (err) {
      console.warn('Error updating doc in Supabase:', err);
    }
  }

  // Local fallback
  const docs = getLocalDocuments(userId);
  const target = docs.find((d) => d.id === docId);
  if (target) {
    target.json_document = jsonDocument;
    target.statut = statut;
    saveLocalDocuments(docs);
    return target;
  }
  return null;
}

export async function updateDocumentJson(
  documentId: string,
  json_document: DocumentData,
  userId?: string
): Promise<boolean> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      let query = supabaseClient
        .from('documents')
        .update({ json_document })
        .eq('id', documentId);

      if (userId) {
        query = query.eq('user_id', userId);
      } else {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const currentUid = sessionData?.session?.user?.id;
        if (currentUid) {
          query = query.eq('user_id', currentUid);
        }
      }

      const { error } = await query;

      if (error) {
        console.warn('Error updating json_document in Supabase:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('Error updating json_document in Supabase:', err);
      return false;
    }
  }
  return true;
}

export async function fetchUserDocumentsSummary(
  userId: string,
  offset: number = 0,
  limit: number = 20
): Promise<{ data: import('../types').DocumentSummary[]; hasMore: boolean }> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('documents')
        .select('id, nom_fichier, statut, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit);

      if (!error && data) {
        const hasMore = data.length > limit;
        const pageItems = hasMore ? data.slice(0, limit) : data;
        return {
          data: pageItems as import('../types').DocumentSummary[],
          hasMore
        };
      }
    } catch (err) {
      console.warn('Error fetching docs summary from Supabase:', err);
    }
  }

  const docs = getLocalDocuments(userId).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const sliced = docs.slice(offset, offset + limit + 1);
  const hasMore = sliced.length > limit;
  const pageItems = (hasMore ? sliced.slice(0, limit) : sliced).map((d) => ({
    id: d.id,
    nom_fichier: d.nom_fichier,
    statut: d.statut,
    created_at: d.created_at
  }));

  return {
    data: pageItems,
    hasMore
  };
}

export async function fetchDocumentDetails(
  docId: string,
  userId?: string
): Promise<{ json_document: import('../types').DocumentData | null; nom_fichier: string } | null> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      let query = supabaseClient
        .from('documents')
        .select('id, nom_fichier, json_document')
        .eq('id', docId);

      if (userId) {
        query = query.eq('user_id', userId);
      } else {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const currentUid = sessionData?.session?.user?.id;
        if (currentUid) {
          query = query.eq('user_id', currentUid);
        }
      }

      const { data, error } = await query.single();

      if (!error && data) {
        return {
          json_document: data.json_document,
          nom_fichier: data.nom_fichier
        };
      }
    } catch (err) {
      console.warn('Error fetching document json from Supabase:', err);
    }
  }

  // Local fallback
  const saved = localStorage.getItem('visora_demo_docs');
  if (saved) {
    try {
      const all: DocumentRecord[] = JSON.parse(saved);
      const target = all.find((d) => d.id === docId);
      if (target) {
        return {
          json_document: target.json_document,
          nom_fichier: target.nom_fichier
        };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export async function renameDocumentRecord(
  docId: string,
  newName: string,
  userId?: string
): Promise<{ ok: boolean; error?: string }> {
  const { validateDocumentName } = await import('./mesDocumentsHelper');
  const check = validateDocumentName(newName);
  if (!check.valid) {
    return { ok: false, error: check.error || 'Nom invalide.' };
  }

  if (isSupabaseReady() && supabaseClient) {
    try {
      let currentUid = userId;
      if (!currentUid) {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        currentUid = sessionData?.session?.user?.id;
      }

      let query = supabaseClient
        .from('documents')
        .update({ nom_fichier: check.trimmed })
        .eq('id', docId);

      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }

      const { error } = await query;
      if (error) {
        return { ok: false, error: error.message || 'Impossible de renommer ce document.' };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Impossible de renommer ce document.' };
    }
  }

  const saved = localStorage.getItem('visora_demo_docs');
  if (saved) {
    try {
      const all: DocumentRecord[] = JSON.parse(saved);
      const updated = all.map((d) =>
        d.id === docId ? { ...d, nom_fichier: check.trimmed } : d
      );
      localStorage.setItem('visora_demo_docs', JSON.stringify(updated));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Impossible de renommer ce document.' };
    }
  }

  return { ok: false, error: 'Document introuvable.' };
}

export async function deleteDocumentRecord(docId: string, userId?: string): Promise<boolean> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      let currentUid = userId;
      if (!currentUid) {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        currentUid = sessionData?.session?.user?.id;
      }

      // Tentative optionnelle de récupération d'un éventuel storage_path avant suppression
      let storagePath: string | null = null;
      try {
        let lookup = supabaseClient
          .from('documents')
          .select('storage_path')
          .eq('id', docId);
        if (currentUid) {
          lookup = lookup.eq('user_id', currentUid);
        }
        const { data: meta, error: metaErr } = await lookup.maybeSingle();
        if (!metaErr && meta && typeof (meta as any).storage_path === 'string') {
          storagePath = String((meta as any).storage_path).trim() || null;
        }
      } catch {
        // La colonne storage_path peut ne pas exister : on ignore sans bloquer la suppression
      }

      let query = supabaseClient
        .from('documents')
        .delete()
        .eq('id', docId);

      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }

      const { error } = await query;

      if (!error) {
        if (storagePath) {
          const cleanPath = storagePath.replace(/^\/+/, '');
          const slashIdx = cleanPath.indexOf('/');
          const maybeBucket = slashIdx > 0 ? cleanPath.slice(0, slashIdx) : '';
          if (maybeBucket === 'documents' || maybeBucket === 'uploads') {
            await supabaseClient.storage
              .from(maybeBucket)
              .remove([cleanPath.slice(slashIdx + 1)])
              .catch(() => {});
          } else {
            await supabaseClient.storage
              .from('documents')
              .remove([cleanPath])
              .catch(() => {});
          }
        }
        return true;
      }
      console.warn('Error deleting doc from Supabase:', error);
      return false;
    } catch (err) {
      console.warn('Exception deleting doc from Supabase:', err);
      return false;
    }
  }

  // Local fallback
  const saved = localStorage.getItem('visora_demo_docs');
  if (saved) {
    try {
      const all: DocumentRecord[] = JSON.parse(saved);
      const filtered = all.filter((d) => d.id !== docId);
      localStorage.setItem('visora_demo_docs', JSON.stringify(filtered));
      return true;
    } catch {
      // ignore
    }
  }

  return false;
}

const LOCAL_MES_DOCUMENTS_KEY = 'visora_mes_documents';

function getLocalMesDocuments(userId: string): import('../types').MesDocumentRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_MES_DOCUMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((d) => d && d.user_id === userId);
  } catch {
    return [];
  }
}

function saveLocalMesDocuments(
  userId: string,
  userDocs: import('../types').MesDocumentRecord[]
): void {
  try {
    const raw = localStorage.getItem(LOCAL_MES_DOCUMENTS_KEY);
    const parsed: import('../types').MesDocumentRecord[] = raw ? JSON.parse(raw) : [];
    const others = Array.isArray(parsed) ? parsed.filter((d) => d && d.user_id !== userId) : [];
    localStorage.setItem(LOCAL_MES_DOCUMENTS_KEY, JSON.stringify([...others, ...userDocs]));
  } catch {
    // ignore storage quota
  }
}

export async function fetchMesDocumentsSummary(
  userId: string,
  offset: number = 0,
  limit: number = 20
): Promise<{
  data: import('../types').MesDocumentSummary[];
  hasMore: boolean;
  error?: string;
}> {
  if (!userId) {
    return { data: [], hasMore: false };
  }

  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('mes_documents')
        .select('id, type, nom, created_at, updated_at, modele_id')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .range(offset, offset + limit);

      if (error) {
        return {
          data: [],
          hasMore: false,
          error: error.message || 'Impossible de charger tes documents.'
        };
      }

      const rows = Array.isArray(data) ? data : [];
      const hasMore = rows.length > limit;
      const pageItems = hasMore ? rows.slice(0, limit) : rows;
      return {
        data: pageItems as import('../types').MesDocumentSummary[],
        hasMore
      };
    } catch (err: any) {
      return {
        data: [],
        hasMore: false,
        error: err?.message || 'Impossible de charger tes documents.'
      };
    }
  }

  const all = getLocalMesDocuments(userId).sort(
    (a, b) =>
      new Date(b.updated_at || b.created_at).getTime() -
      new Date(a.updated_at || a.created_at).getTime()
  );
  const sliced = all.slice(offset, offset + limit + 1);
  const hasMore = sliced.length > limit;
  const pageItems = (hasMore ? sliced.slice(0, limit) : sliced).map((d) => ({
    id: d.id,
    type: d.type,
    nom: d.nom,
    created_at: d.created_at,
    updated_at: d.updated_at,
    modele_id: d.modele_id ?? null
  }));
  return { data: pageItems, hasMore };
}

export async function fetchMesDocumentDetails(
  docId: string,
  userId?: string
): Promise<{
  record: import('../types').MesDocumentRecord | null;
  error?: string;
}> {
  if (!docId) return { record: null, error: 'Document introuvable.' };

  if (isSupabaseReady() && supabaseClient) {
    try {
      let currentUid = userId;
      if (!currentUid) {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        currentUid = sessionData?.session?.user?.id;
      }

      let query = supabaseClient
        .from('mes_documents')
        .select('id, user_id, type, nom, contenu, modele_id, generation_id, created_at, updated_at')
        .eq('id', docId);

      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }

      const { data, error } = await query.single();
      if (error || !data) {
        return {
          record: null,
          error: error?.message || 'Impossible de charger ce document.'
        };
      }
      return { record: data as import('../types').MesDocumentRecord };
    } catch (err: any) {
      return {
        record: null,
        error: err?.message || 'Impossible de charger ce document.'
      };
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_MES_DOCUMENTS_KEY);
    if (raw) {
      const parsed: import('../types').MesDocumentRecord[] = JSON.parse(raw);
      const found = parsed.find((d) => d.id === docId && (!userId || d.user_id === userId));
      if (found) return { record: found };
    }
  } catch {
    // ignore
  }
  return { record: null, error: 'Document introuvable.' };
}

export async function createMesDocumentRecord(input: {
  userId: string;
  type: import('../types').MesDocumentType;
  nom: string;
  contenu: any;
  modele_id?: string | null;
  generation_id?: string | null;
}): Promise<{
  record?: import('../types').MesDocumentRecord;
  error?: string;
  isQuotaExceeded?: boolean;
}> {
  const { validateDocumentName, mapMesDocumentError } = await import('./mesDocumentsHelper');
  const check = validateDocumentName(input.nom);
  if (!check.valid) {
    return { error: check.error || 'Nom invalide.' };
  }

  if (isSupabaseReady() && supabaseClient) {
    try {
      const payload: Record<string, any> = {
        user_id: input.userId,
        type: input.type,
        nom: check.trimmed,
        contenu: input.contenu
      };
      if (input.modele_id) payload.modele_id = input.modele_id;
      if (input.generation_id) payload.generation_id = input.generation_id;

      const { data, error } = await supabaseClient
        .from('mes_documents')
        .insert(payload)
        .select('id, user_id, type, nom, contenu, modele_id, generation_id, created_at, updated_at')
        .single();

      if (error || !data) {
        const mapped = mapMesDocumentError(error || 'Enregistrement impossible.');
        return {
          error: mapped.message,
          isQuotaExceeded: mapped.isQuotaExceeded
        };
      }

      return { record: data as import('../types').MesDocumentRecord };
    } catch (err) {
      const mapped = mapMesDocumentError(err);
      return {
        error: mapped.message,
        isQuotaExceeded: mapped.isQuotaExceeded
      };
    }
  }

  const existing = getLocalMesDocuments(input.userId);
  if (existing.length >= 200) {
    const mapped = mapMesDocumentError('QUOTA_DOCUMENTS_ATTEINT');
    return { error: mapped.message, isQuotaExceeded: true };
  }
  const now = new Date().toISOString();
  const created: import('../types').MesDocumentRecord = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `mesdoc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    user_id: input.userId,
    type: input.type,
    nom: check.trimmed,
    contenu: input.contenu,
    modele_id: input.modele_id ?? null,
    generation_id: input.generation_id ?? null,
    created_at: now,
    updated_at: now
  };
  saveLocalMesDocuments(input.userId, [created, ...existing]);
  return { record: created };
}

export async function updateMesDocumentRecord(
  docId: string,
  userId: string,
  patch: { nom?: string; contenu?: any }
): Promise<{
  record?: import('../types').MesDocumentRecord;
  error?: string;
}> {
  const { validateDocumentName, mapMesDocumentError } = await import('./mesDocumentsHelper');
  const updatePayload: Record<string, any> = {};

  if (patch.nom !== undefined) {
    const check = validateDocumentName(patch.nom);
    if (!check.valid) {
      return { error: check.error || 'Nom invalide.' };
    }
    updatePayload.nom = check.trimmed;
  }

  if (patch.contenu !== undefined) {
    updatePayload.contenu = patch.contenu;
  }

  if (Object.keys(updatePayload).length === 0) {
    return { error: 'Aucune modification à enregistrer.' };
  }

  if (isSupabaseReady() && supabaseClient) {
    try {
      let currentUid = userId;
      if (!currentUid) {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        currentUid = sessionData?.session?.user?.id || '';
      }

      let query = supabaseClient
        .from('mes_documents')
        .update(updatePayload)
        .eq('id', docId);

      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }

      const { data, error } = await query
        .select('id, user_id, type, nom, contenu, modele_id, generation_id, created_at, updated_at')
        .single();

      if (error || !data) {
        const mapped = mapMesDocumentError(
          error || "Impossible d'enregistrer les modifications."
        );
        return { error: mapped.message };
      }

      return { record: data as import('../types').MesDocumentRecord };
    } catch (err) {
      const mapped = mapMesDocumentError(err, "Impossible d'enregistrer les modifications.");
      return { error: mapped.message };
    }
  }

  const existing = getLocalMesDocuments(userId);
  const idx = existing.findIndex((d) => d.id === docId);
  if (idx === -1) {
    return { error: 'Document introuvable.' };
  }
  const updated: import('../types').MesDocumentRecord = {
    ...existing[idx],
    ...(updatePayload.nom !== undefined ? { nom: updatePayload.nom } : {}),
    ...(updatePayload.contenu !== undefined ? { contenu: updatePayload.contenu } : {}),
    updated_at: new Date().toISOString()
  };
  const nextList = [...existing];
  nextList[idx] = updated;
  saveLocalMesDocuments(userId, nextList);
  return { record: updated };
}

export async function deleteMesDocumentRecord(
  docId: string,
  userId?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!docId) return { ok: false, error: 'Document introuvable.' };

  if (isSupabaseReady() && supabaseClient) {
    try {
      let currentUid = userId;
      if (!currentUid) {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        currentUid = sessionData?.session?.user?.id;
      }

      let query = supabaseClient
        .from('mes_documents')
        .delete()
        .eq('id', docId);

      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }

      const { error } = await query;
      if (error) {
        return { ok: false, error: error.message || 'Impossible de supprimer ce document.' };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Impossible de supprimer ce document.' };
    }
  }

  if (userId) {
    const existing = getLocalMesDocuments(userId);
    saveLocalMesDocuments(
      userId,
      existing.filter((d) => d.id !== docId)
    );
    return { ok: true };
  }
  return { ok: false, error: 'Impossible de supprimer ce document.' };
}

export async function fetchUserDocuments(userId: string): Promise<DocumentRecord[]> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('documents')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data as DocumentRecord[];
      }
    } catch (err) {
      console.warn('Error fetching docs from Supabase:', err);
    }
  }

  const docs = getLocalDocuments(userId);
  return docs.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

// ----------------------------------------------------
// MESSAGES TABLE CRUD
// ----------------------------------------------------

export async function insertMessageRecord(
  userId: string,
  role: 'utilisateur' | 'visora',
  contenu: string,
  documentId?: string | null
): Promise<MessageRecord> {
  const newMsg: MessageRecord = {
    id: isSupabaseReady() ? crypto.randomUUID() : 'msg_' + Math.random().toString(36).substring(2, 9),
    user_id: userId,
    role,
    contenu,
    document_id: documentId || null,
    created_at: new Date().toISOString()
  };

  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('messages')
        .insert({
          id: newMsg.id,
          user_id: userId,
          role,
          contenu,
          document_id: documentId || null,
          created_at: newMsg.created_at
        })
        .select()
        .single();

      if (!error && data) {
        return data as MessageRecord;
      }
    } catch (err) {
      console.warn('Error inserting message to Supabase:', err);
    }
  }

  const existing = getLocalMessages(userId);
  saveLocalMessages([...existing, newMsg]);
  return newMsg;
}

export async function fetchUserMessages(userId: string): Promise<MessageRecord[]> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (!error && data) {
        return data as MessageRecord[];
      }
    } catch (err) {
      console.warn('Error fetching messages from Supabase:', err);
    }
  }

  const msgs = getLocalMessages(userId);
  return msgs.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

// ----------------------------------------------------
// STORAGE BUCKET HELPER (Bucket de stockage privé "uploads")
// ----------------------------------------------------

export async function uploadFileToUserStorage(
  userId: string,
  file: File
): Promise<string | null> {
  if (!isSupabaseReady() || !supabaseClient) {
    return null;
  }

  try {
    const timestamp = Date.now();
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${userId}/${timestamp}_${cleanName}`;

    const { data, error } = await supabaseClient.storage
      .from('uploads')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (error) {
      console.warn('Storage upload error:', error.message);
      return null;
    }

    return data?.path || filePath;
  } catch (err) {
    console.warn('Storage upload exception:', err);
    return null;
  }
}

// ----------------------------------------------------
// SUPABASE EDGE FUNCTION "extract"
// ----------------------------------------------------

export async function invokeExtractFunction(
  images: string[],
  nom_fichier: string
): Promise<ExtractResult> {
  if (isSupabaseReady() && supabaseClient) {
    try {
      // 1. Verify user session
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const session = sessionData?.session;

      if (!session) {
        return {
          error: "Tu n'es pas connecté. Merci de te connecter pour convertir ce document."
        };
      }

      // 2. Invoke Edge Function with authorization header
      const { data, error } = await supabaseClient.functions.invoke('extract', {
        body: {
          images,
          nom_fichier
        },
        headers: {
          Authorization: `Bearer ${session.access_token}`
        }
      });

      if (error) {
        let extractedMessage = error.message;
        let creditsRestants: number | undefined = undefined;
        let isInsufficientCredits = false;

        // Try to parse the real error response from the Edge Function
        if ('context' in error && (error as any).context) {
          try {
            const resp = (error as any).context as Response;
            if (resp.status === 402) {
              isInsufficientCredits = true;
            }
            const detail = await resp.clone().json().catch(() => null);
            if (detail) {
              if (detail.error && typeof detail.error === 'string') {
                extractedMessage = detail.error;
              } else if (detail.message && typeof detail.message === 'string') {
                extractedMessage = detail.message;
              }
              if (typeof detail.credits_restants === 'number') {
                creditsRestants = detail.credits_restants;
              }
              if (detail.code === 402 || resp.status === 402 || detail.error?.includes('Crédits insuffisants')) {
                isInsufficientCredits = true;
              }
            }
          } catch {
            // ignore
          }
        }

        // Clean user-friendly message
        if (extractedMessage.includes('Non connecté') || extractedMessage.includes('401')) {
          extractedMessage = "Ta session a expiré. Merci de te reconnecter.";
        } else if (extractedMessage.includes('429') || extractedMessage.toLowerCase().includes('rate limit')) {
          extractedMessage = "Trop de requêtes pour l'instant. Merci de patienter un instant.";
        } else if (
          !isInsufficientCredits &&
          (extractedMessage.includes('Edge Function returned a non-2xx status code') ||
           extractedMessage.includes('Failed to send a request'))
        ) {
          extractedMessage = "Je n'ai pas pu lire ce document, essaie avec une photo plus nette.";
        }

        return {
          error: extractedMessage,
          credits_restants: creditsRestants,
          isInsufficientCredits
        };
      }

      if (data?.error) {
        return {
          error: data.error,
          credits_restants: typeof data.credits_restants === 'number' ? data.credits_restants : undefined,
          isInsufficientCredits: data.code === 402 || String(data.error).includes('Crédits insuffisants')
        };
      }

      return {
        document_id: data?.document_id,
        document: data?.document,
        credits_restants: typeof data?.credits_restants === 'number' ? data.credits_restants : undefined
      };
    } catch (err: any) {
      console.warn('invokeExtractFunction exception:', err);
      return { error: "Je n'ai pas pu lire ce document, essaie avec une photo plus nette." };
    }
  }

  // Local demo fallback if testing without Supabase connection
  return {
    document_id: 'doc_' + Math.random().toString(36).substring(2, 9),
    document: {
      blocs: [
        { type: 'titre', niveau: 1, texte: nom_fichier.replace(/\.[^/.]+$/, '') },
        {
          type: 'paragraphe',
          texte: 'Document extrait avec fidélité mot pour mot.',
          gras: false,
          alignement: 'gauche'
        }
      ]
    }
  };
}

// ----------------------------------------------------
// IMAGE GENERATION & STORAGE ("uploads" bucket and "image-generer" edge function)
// ----------------------------------------------------

export async function uploadImageSourceToStorage(
  userId: string,
  file: File | Blob,
  extension?: string
): Promise<string | null> {
  const uuid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 10);
  let ext = extension || 'jpg';
  if (!extension && file instanceof File) {
    const parts = file.name.split('.');
    if (parts.length > 1) {
      ext = parts[parts.length - 1].toLowerCase();
    }
  }
  const filePath = `${userId}/images-src/${uuid}.${ext}`;

  if (isSupabaseReady() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient.storage
        .from('uploads')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false
        });

      if (error) {
        console.warn('Storage upload error (images-src):', error.message);
        return filePath;
      }
      return data?.path || filePath;
    } catch (err) {
      console.warn('Storage upload exception (images-src):', err);
      return filePath;
    }
  }

  return filePath;
}

export interface GenerateImagePayload {
  mode: 'image' | 'affiche' | 'fiche_produit' | 'modifier';
  prompt: string;
  format: string;
  resolution: '1K' | '2K';
  qualite?: 'standard' | 'premium';
  sources: string[];
}

export interface GenerateImageResult {
  image_id?: string;
  url?: string;
  credits_restants?: number;
  qualite?: 'standard' | 'premium';
  cout?: number;
  error?: string;
  isInsufficientCredits?: boolean;
}

export async function invokeGenerateImageFunction(
  params: GenerateImagePayload,
  userId?: string
): Promise<GenerateImageResult> {
  const { mode, prompt, format, resolution, qualite = 'standard', sources } = params;

  if (isSupabaseReady() && supabaseClient) {
    try {
      // 1. Vérifier la session active
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const session = sessionData?.session;

      if (!session) {
        return {
          error: "Tu n'es pas connecté. Merci de te connecter pour créer une image."
        };
      }

      // 2. Appel de la fonction Supabase "image-generer"
      const { data, error } = await supabaseClient.functions.invoke('image-generer', {
        body: {
          mode,
          prompt,
          format,
          resolution,
          qualite,
          sources
        },
        headers: {
          Authorization: `Bearer ${session.access_token}`
        }
      });

      if (error) {
        let extractedMessage = error.message || 'Une erreur est survenue lors de la création.';
        let isInsufficientCredits = false;
        let creditsRestants: number | undefined = undefined;

        if ('context' in error && (error as any).context) {
          try {
            const resp = (error as any).context as Response;
            if (resp.status === 402) {
              isInsufficientCredits = true;
            }
            const detail = await resp.clone().json().catch(() => null);
            if (detail) {
              if (detail.code === 'CREDITS_INSUFFISANTS' || detail.code === 402 || resp.status === 402) {
                isInsufficientCredits = true;
              }
              if (typeof detail.credits_restants === 'number') {
                creditsRestants = detail.credits_restants;
              }
              if (detail.error && typeof detail.error === 'string') {
                extractedMessage = detail.error;
              } else if (detail.message && typeof detail.message === 'string') {
                extractedMessage = detail.message;
              }
            }
          } catch {
            // ignore
          }
        }

        if (isInsufficientCredits || extractedMessage.toLowerCase().includes('crédit')) {
          return {
            error: "Crédits insuffisants pour générer cette image.",
            isInsufficientCredits: true,
            credits_restants: creditsRestants
          };
        }

        // Traduction et nettoyage des erreurs techniques
        if (extractedMessage.includes('Non connecté') || extractedMessage.includes('401')) {
          extractedMessage = "Ta session a expiré. Merci de te reconnecter.";
        } else if (extractedMessage.includes('429') || extractedMessage.toLowerCase().includes('rate limit')) {
          extractedMessage = "Trop de requêtes pour l'instant. Merci de patienter un instant.";
        } else if (
          extractedMessage.includes('Edge Function') ||
          extractedMessage.includes('non-2xx') ||
          extractedMessage.includes('Failed to send') ||
          extractedMessage.includes('JSON')
        ) {
          extractedMessage = "Impossible de générer l'image pour l'instant. Merci de réessayer.";
        }

        return {
          error: extractedMessage,
          isInsufficientCredits,
          credits_restants: creditsRestants
        };
      }

      if (data?.error) {
        const isInsufficient = data.code === 'CREDITS_INSUFFISANTS' || data.code === 402 || String(data.error).includes('crédit');
        return {
          error: isInsufficient ? "Crédits insuffisants pour générer cette image." : data.error,
          isInsufficientCredits: isInsufficient,
          credits_restants: typeof data.credits_restants === 'number' ? data.credits_restants : undefined
        };
      }

      return {
        image_id: data?.image_id,
        url: data?.url,
        qualite: data?.qualite || qualite,
        cout: typeof data?.cout === 'number' ? data.cout : (qualite === 'premium' || resolution === '2K' ? 2 : 1),
        credits_restants: typeof data?.credits_restants === 'number' ? data.credits_restants : undefined
      };
    } catch (err: any) {
      console.warn('invokeGenerateImageFunction exception:', err);
      return {
        error: "Impossible de générer l'image pour le moment. Merci de vérifier ta connexion et de réessayer."
      };
    }
  }

  // Fallback direct de démonstration (pour test sans fonction Supabase déployée)
  const cost = qualite === 'premium' || resolution === '2K' ? 2 : 1;
  const currentCredits = userId ? await fetchUserCredits(userId) : 10;
  if (currentCredits !== null && currentCredits < cost) {
    return {
      error: "Crédits insuffisants pour générer cette image.",
      isInsufficientCredits: true,
      credits_restants: currentCredits
    };
  }

  const remaining = currentCredits !== null ? Math.max(0, currentCredits - cost) : 8;
  if (userId) {
    localStorage.setItem('visora_local_credits_' + userId, String(remaining));
  }

  const formatAspects: Record<string, { w: number; h: number }> = {
    '1:1': { w: 800, h: 800 },
    '4:3': { w: 800, h: 600 },
    '3:4': { w: 600, h: 800 },
    '3:2': { w: 900, h: 600 },
    '2:3': { w: 600, h: 900 },
    '16:9': { w: 960, h: 540 },
    '9:16': { w: 540, h: 960 }
  };
  const size = formatAspects[format] || { w: 800, h: 800 };
  const modeLabels: Record<string, string> = {
    image: 'Image artistique',
    affiche: 'Affiche publicitaire',
    fiche_produit: 'Fiche produit studio',
    modifier: 'Photo modifiée'
  };
  const modeLabel = modeLabels[mode] || 'Création Visorax';

  const demoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}" viewBox="0 0 ${size.w} ${size.h}">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#1e3a8a"/>
        <stop offset="50%" stop-color="#3b82f6"/>
        <stop offset="100%" stop-color="#06b6d4"/>
      </linearGradient>
    </defs>
    <rect width="${size.w}" height="${size.h}" fill="url(#bg)"/>
    <circle cx="${size.w / 2}" cy="${size.h / 2 - 40}" r="${Math.min(size.w, size.h) * 0.25}" fill="rgba(255,255,255,0.12)" />
    <text x="50%" y="${size.h / 2 - 10}" font-family="system-ui, sans-serif" font-size="${Math.round(size.w * 0.045)}px" font-weight="bold" fill="#ffffff" text-anchor="middle">${modeLabel}</text>
    <text x="50%" y="${size.h / 2 + 35}" font-family="system-ui, sans-serif" font-size="${Math.round(size.w * 0.026)}px" fill="rgba(255,255,255,0.85)" text-anchor="middle">Format ${format} · ${resolution} · ${qualite}</text>
    <text x="50%" y="${size.h - 50}" font-family="system-ui, sans-serif" font-size="${Math.round(size.w * 0.022)}px" fill="rgba(255,255,255,0.7)" text-anchor="middle">Visorax Studio · Rendu fidèle</text>
  </svg>`;

  const demoDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(demoSvg);
  const imageId = 'img_' + Math.random().toString(36).substring(2, 9);

  return {
    image_id: imageId,
    url: demoDataUrl,
    qualite,
    cout: cost,
    credits_restants: remaining
  };
}

/**
 * Lit les images depuis la table Supabase "images" (source de vérité)
 * et génère des adresses signées fraîches valables 3600 secondes via une seule requête batch.
 * N'enregistre JAMAIS d'adresse signée dans un stockage local ou persistant.
 */
export async function fetchUserImages(): Promise<{ data: import('../types').ImageHistoryRecord[]; error: string | null }> {
  if (!isSupabaseReady() || !supabaseClient) {
    return {
      data: [],
      error: "Configuration manquante : l'adresse ou la clé du projet n'est pas définie."
    };
  }

  try {
    // 2. Au chargement et à l'ouverture de l'onglet Historique :
    const { data, error } = await supabaseClient
      .from('images')
      .select('id, mode, prompt, modele, chemin, created_at')
      .eq('statut', 'termine')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.warn('Erreur lecture table images:', error.message);
      return { data: [], error: error.message };
    }

    if (!data || !Array.isArray(data) || data.length === 0) {
      return { data: [], error: null };
    }

    // Extraction des chemins pour la requête de signature groupée
    const chemins = data
      .map((row: any) => row.chemin)
      .filter((c: any): c is string => typeof c === 'string' && c.trim().length > 0);

    const signedUrlsMap = new Map<string, string>();

    // 3. Crée une adresse fraîche en une seule requête batch pour la liste
    if (chemins.length > 0) {
      try {
        const { data: signResult, error: signError } = await supabaseClient.storage
          .from('images')
          .createSignedUrls(chemins, 3600);

        if (!signError && Array.isArray(signResult)) {
          signResult.forEach((item: any) => {
            if (item && item.signedUrl && item.path) {
              signedUrlsMap.set(item.path, item.signedUrl);
              signedUrlsMap.set(item.path.replace(/^\/+/, ''), item.signedUrl);
            }
          });
        } else if (signError) {
          console.warn('Erreur batch createSignedUrls images:', signError.message);
        }
      } catch (signErr) {
        console.warn('Exception batch createSignedUrls images:', signErr);
      }
    }

    const records: import('../types').ImageHistoryRecord[] = data.map((row: any) => {
      const chemin = row.chemin || '';
      const cleanChemin = chemin.replace(/^\/+/, '');
      const signedUrl = signedUrlsMap.get(chemin) || signedUrlsMap.get(cleanChemin) || undefined;

      return {
        id: row.id,
        mode: row.mode,
        prompt: row.prompt,
        modele: row.modele,
        chemin: chemin,
        statut: 'termine',
        created_at: row.created_at,
        signedUrl
      };
    });

    return { data: records, error: null };
  } catch (err: any) {
    console.warn('Exception fetchUserImages:', err);
    return { data: [], error: err.message || 'Impossible de charger tes images. Réessaie.' };
  }
}

/**
 * Régénère une adresse fraîche pour un chemin d'image individuel
 * si le lien initial a expiré ou a échoué.
 */
export async function refreshImageSignedUrl(chemin: string): Promise<string | null> {
  if (!isSupabaseReady() || !supabaseClient || !chemin) return null;
  try {
    const cleanChemin = chemin.replace(/^\/+/, '');
    const { data, error } = await supabaseClient.storage
      .from('images')
      .createSignedUrl(cleanChemin, 3600);

    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
    return null;
  } catch (e) {
    console.warn('refreshImageSignedUrl error:', e);
    return null;
  }
}

/**
 * Récupère un enregistrement fraîchement créé depuis la table "images"
 * avec son adresse signée fraîche.
 */
export async function fetchSingleImageRecord(imageId: string): Promise<import('../types').ImageHistoryRecord | null> {
  if (!isSupabaseReady() || !supabaseClient || !imageId) return null;
  try {
    const { data, error } = await supabaseClient
      .from('images')
      .select('id, mode, prompt, modele, chemin, created_at')
      .eq('id', imageId)
      .maybeSingle();

    if (!error && data) {
      let freshUrl: string | undefined = undefined;
      if (data.chemin) {
        freshUrl = (await refreshImageSignedUrl(data.chemin)) || undefined;
      }
      return {
        id: data.id,
        mode: data.mode,
        prompt: data.prompt,
        modele: data.modele,
        chemin: data.chemin,
        statut: 'termine',
        created_at: data.created_at,
        signedUrl: freshUrl
      };
    }
  } catch (e) {
    console.warn('fetchSingleImageRecord error:', e);
  }
  return null;
}

/**
 * Génère le nom de fichier normé : visora-image-{date} avec l'extension du chemin
 */
export function getImageFilename(chemin: string, created_at?: string): string {
  let ext = 'png';
  if (chemin) {
    const parts = chemin.split('.');
    if (parts.length > 1) {
      const candidate = parts[parts.length - 1].toLowerCase().replace(/[^a-z0-9]/g, '');
      if (candidate.length >= 2 && candidate.length <= 4) {
        ext = candidate;
      }
    }
  }

  const d = created_at ? new Date(created_at) : new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');

  const dateStr = `${year}-${month}-${day}-${hours}${minutes}${seconds}`;
  return `visora-image-${dateStr}.${ext}`;
}

/**
 * Télécharge un fichier image depuis son adresse fraîche
 */
export async function downloadFreshImage(freshUrl: string, filename: string): Promise<void> {
  try {
    const res = await fetch(freshUrl);
    if (!res.ok) throw new Error('Échec téléchargement image');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    }, 400);
  } catch {
    const link = document.createElement('a');
    link.href = freshUrl;
    link.download = filename;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
    }, 400);
  }
}

/**
 * Rétrocompatibilité : télécharger une image
 */
export async function downloadImageFile(url: string, isPremium = false, customName?: string): Promise<void> {
  const fallbackFilename = customName || getImageFilename(isPremium ? 'image.jpg' : 'image.png');
  return downloadFreshImage(url, fallbackFilename);
}

/**
 * Génération de document administratif (CV, Lettre, Devis, Facture ou Formulaire) via Supabase Edge Function 'generer-document'
 */
export async function genererDocumentAdministrative(
  type: 'cv' | 'lettre' | 'devis' | 'facture' | 'formulaire',
  donnees: any
): Promise<{
  type?: 'cv' | 'lettre' | 'devis' | 'facture' | 'formulaire';
  document?: any;
  credits_restants?: number;
  cout?: number;
  error?: string;
  isInsufficientCredits?: boolean;
  isPurchaseRequired?: boolean;
  httpStatus?: number;
}> {
  const client = getSupabase();
  if (!client) {
    return {
      error: 'Service de documents non connecté. Merci de recharger ou de vous reconnecter.'
    };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('generer-document', {
      body: {
        type,
        donnees
      },
      headers
    });

    if (error) {
      let errorMessage = 'La génération a échoué. Réessaie.';
      let isInsufficientCredits = false;
      let isPurchaseRequired = isPurchaseRequiredSignal({
        code: (error as any).code,
        error: (error as any).error,
        message: (error as any).message
      });
      let httpStatus: number | undefined = undefined;
      let creditsRestants: number | undefined = undefined;

      if ('context' in error && (error as any).context) {
        try {
          const ctx = (error as any).context;
          const status = typeof ctx.status === 'number' ? ctx.status : undefined;
          httpStatus = status;

          let detail: any = null;
          if (typeof ctx.json === 'function') {
            detail = await ctx.json().catch(() => null);
          } else if (typeof ctx.clone === 'function') {
            detail = await ctx.clone().json().catch(() => null);
          }
          if (detail) {
            if (
              isPurchaseRequiredSignal({
                code: detail.code,
                error: detail.error,
                message: detail.message
              })
            ) {
              isPurchaseRequired = true;
              errorMessage = 'ACHAT_REQUIS';
            } else if (
              detail.code === 'CREDITS_INSUFFISANTS' ||
              detail.error === 'CREDITS_INSUFFISANTS' ||
              status === 402
            ) {
              isInsufficientCredits = true;
              errorMessage = 'Crédits insuffisants. Recharger pour continuer.';
            } else if (typeof detail.error === 'string' && detail.error) {
              errorMessage = detail.error;
            } else if (typeof detail.message === 'string' && detail.message) {
              errorMessage = detail.message;
            }
            if (typeof detail.credits_restants === 'number') {
              creditsRestants = detail.credits_restants;
            }
          } else if (status === 402 && !isPurchaseRequired) {
            isInsufficientCredits = true;
          }
        } catch {
          // ignore parsing error
        }
      }

      if (isPurchaseRequired) {
        isInsufficientCredits = false;
      } else if (isInsufficientCredits) {
        errorMessage = 'Crédits insuffisants. Recharger pour continuer.';
      }

      return {
        error: errorMessage,
        isInsufficientCredits,
        isPurchaseRequired,
        httpStatus,
        credits_restants: creditsRestants
      };
    }

    if (
      data &&
      isPurchaseRequiredSignal({
        code: data.code,
        error: data.error,
        message: data.message
      })
    ) {
      return {
        error: 'ACHAT_REQUIS',
        isPurchaseRequired: true,
        credits_restants: typeof data.credits_restants === 'number' ? data.credits_restants : undefined
      };
    }

    if (data && (data.code === 'CREDITS_INSUFFISANTS' || data.error === 'CREDITS_INSUFFISANTS')) {
      return {
        error: 'Crédits insuffisants. Recharger pour continuer.',
        isInsufficientCredits: true,
        credits_restants: typeof data.credits_restants === 'number' ? data.credits_restants : undefined
      };
    }

    if (data && typeof data.error === 'string' && data.error) {
      return {
        error: data.error,
        isInsufficientCredits: String(data.error).toLowerCase().includes('crédit'),
        credits_restants: typeof data.credits_restants === 'number' ? data.credits_restants : undefined
      };
    }

    return {
      type: data?.type || type,
      document: data?.document,
      credits_restants: data?.credits_restants,
      cout: data?.cout
    };
  } catch (err: any) {
    console.error('genererDocumentAdministrative error:', err);
    return {
      error: 'La génération a échoué. Réessaie.'
    };
  }
}

// ============================================================================
// MÉDIA GÉNÉRATEUR (VIDÉO & AUDIO)
// ============================================================================

const SESSION_MEDIA_OPTIONS_KEY = 'visora_media_options';
let inMemoryMediaOptions: MediaOptionsResponse | null = null;

/**
 * Récupère les options et tarifs des modèles vidéo et audio depuis l'Edge Function "media-generer"
 * Ne recopie aucun prix dans le code : tout est dynamique.
 * Garde le résultat en mémoire de session (sessionStorage).
 */
export async function fetchMediaOptions(forceRefresh = false): Promise<{
  data: MediaOptionsResponse | null;
  error: string | null;
}> {
  if (!forceRefresh) {
    if (inMemoryMediaOptions) {
      return { data: inMemoryMediaOptions, error: null };
    }
    try {
      const cached = sessionStorage.getItem(SESSION_MEDIA_OPTIONS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as MediaOptionsResponse;
        if (parsed && Array.isArray(parsed.video) && parsed.audio) {
          inMemoryMediaOptions = parsed;
          return { data: parsed, error: null };
        }
      }
    } catch {
      // ignore parsing error
    }
  }

  const client = getSupabase();
  if (!client) {
    return { data: null, error: 'Tarifs indisponibles, réessaie' };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: { action: 'options' },
      headers
    });

    if (error || !data || !Array.isArray(data.video) || !data.audio) {
      console.warn('fetchMediaOptions invoke error:', error, data);
      return { data: null, error: 'Tarifs indisponibles, réessaie' };
    }

    inMemoryMediaOptions = data as MediaOptionsResponse;
    try {
      sessionStorage.setItem(SESSION_MEDIA_OPTIONS_KEY, JSON.stringify(data));
    } catch {
      // ignore quota error
    }

    return { data: inMemoryMediaOptions, error: null };
  } catch (err: any) {
    console.warn('fetchMediaOptions exception:', err);
    return { data: null, error: 'Tarifs indisponibles, réessaie' };
  }
}

/**
 * Upload d'une image de départ pour la création de vidéo dans le bucket "uploads"
 */
export async function uploadMediaSourceToStorage(
  userId: string,
  file: File
): Promise<string | null> {
  if (!isSupabaseReady() || !supabaseClient) return null;
  try {
    const ext = file.name.split('.').pop() || 'png';
    const uniqueId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).substring(2, 10);
    const filePath = `${userId}/media-src/${uniqueId}.${ext}`;

    const { error: uploadError } = await supabaseClient.storage
      .from('uploads')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      console.warn('Erreur upload source média:', uploadError.message);
      return null;
    }

    return filePath;
  } catch (err) {
    console.warn('Exception upload source média:', err);
    return null;
  }
}

/**
 * Appel de l'Edge Function "media-generer" pour la vidéo ou l'audio
 */
export async function invokeGenerateMedia(
  payload: MediaGeneratePayload
): Promise<{
  data?: any;
  media_id?: string;
  media?: MediaRecord;
  credits_restants?: number;
  cout?: number;
  error?: string;
  isInsufficientCredits?: boolean;
}> {
  const client = getSupabase();
  if (!client) {
    return {
      error: "Service de média non connecté. Merci de te connecter."
    };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: payload,
      headers
    });

    if (error) {
      let errorMessage = 'Une erreur est survenue, réessaie.';
      let isInsufficientCredits = false;
      let creditsRestants: number | undefined = undefined;
      let status: number | undefined = undefined;

      if ('context' in error && (error as any).context) {
        try {
          const resp = (error as any).context as Response;
          status = resp.status;
          let detail: any = null;
          if (typeof resp.json === 'function') {
            detail = await resp.json().catch(() => null);
          } else if (typeof resp.clone === 'function') {
            detail = await resp.clone().json().catch(() => null);
          }

          if (
            resp.status === 402 ||
            detail?.code === 'CREDITS_INSUFFISANTS' ||
            detail?.error === 'CREDITS_INSUFFISANTS'
          ) {
            isInsufficientCredits = true;
            const requis = detail?.credits_requis || detail?.cout || (payload as any).cout;
            errorMessage =
              (typeof detail?.error === 'string' && detail.error !== 'CREDITS_INSUFFISANTS' && detail.error) ||
              (requis
                ? `Crédits insuffisants (${requis} crédits requis).`
                : 'Crédits insuffisants. Recharger pour continuer.');
          } else if (resp.status === 409) {
            errorMessage =
              (typeof detail?.error === 'string' && detail.error) ||
              (typeof detail?.message === 'string' && detail.message) ||
              'Une génération est déjà en cours.';
          } else if (resp.status === 429) {
            errorMessage =
              (typeof detail?.error === 'string' && detail.error) ||
              (typeof detail?.message === 'string' && detail.message) ||
              'Limite atteinte, patiente un instant.';
          } else if (detail) {
            if (typeof detail.error === 'string' && detail.error) {
              errorMessage = detail.error;
            } else if (typeof detail.message === 'string' && detail.message) {
              errorMessage = detail.message;
            }
          }

          if (typeof detail?.credits_restants === 'number') {
            creditsRestants = detail.credits_restants;
          }
        } catch {
          // ignore parsing error
        }
      }

      return {
        error: errorMessage,
        status,
        isInsufficientCredits,
        credits_restants: creditsRestants
      } as any;
    }

    if (data && typeof data.error === 'string' && data.error) {
      return {
        data,
        error: data.error,
        isInsufficientCredits:
          data.code === 'CREDITS_INSUFFISANTS' || data.error === 'CREDITS_INSUFFISANTS',
        credits_restants:
          typeof data.credits_restants === 'number' ? data.credits_restants : undefined
      };
    }

    const mediaId = data?.media_id || data?.id || data?.media?.id;

    return {
      data,
      media_id: mediaId,
      media: data?.media,
      credits_restants: data?.credits_restants,
      cout: data?.cout
    };
  } catch (err: any) {
    console.error('invokeGenerateMedia error:', err);
    return {
      error: 'Une erreur est survenue, réessaie.'
    };
  }
}

/**
 * Suivi du statut d'un média unique via supabase.functions.invoke("media-generer", { body: { action: "statut", media_id } })
 */
export async function fetchMediaStatus(mediaId: string): Promise<{
  statut: 'en_cours' | 'termine' | 'echec' | string;
  url?: string;
  url_2?: string;
  fichier?: string;
  fichier_2?: string;
  error?: string;
  credits_restants?: number;
  data?: any;
}> {
  const client = getSupabase();
  if (!client || !mediaId) {
    return { statut: 'echec', error: 'Service média non connecté.' };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: { action: 'statut', media_id: mediaId },
      headers
    });

    if (error || !data) {
      throw new Error(error?.message || 'Erreur réseau');
    }

    let statut = data.statut;
    if (!statut) {
      if (data.status === 'completed' || data.status === 'termine') statut = 'termine';
      else if (data.status === 'failed' || data.status === 'echec' || data.status === 'error') statut = 'echec';
      else statut = 'en_cours';
    } else if (statut === 'erreur' || statut === 'failed') {
      statut = 'echec';
    }

    let finalUrl = data.url;
    let finalUrl2 = data.url_2;
    const fichier = data.fichier || data.chemin || data.options?.fichier;
    const fichier2 = data.fichier_2 || data.chemin_2 || data.options?.fichier_2;

    if (fichier && (!finalUrl || !finalUrl.startsWith('http'))) {
      try {
        const { data: signData } = await client.storage
          .from('medias')
          .createSignedUrl(fichier.replace(/^\/+/, ''), 3600);
        if (signData?.signedUrl) {
          finalUrl = signData.signedUrl;
        }
      } catch {
        // ignore
      }
    }

    if (fichier2 && (!finalUrl2 || !finalUrl2.startsWith('http'))) {
      try {
        const { data: signData2 } = await client.storage
          .from('medias')
          .createSignedUrl(fichier2.replace(/^\/+/, ''), 3600);
        if (signData2?.signedUrl) {
          finalUrl2 = signData2.signedUrl;
        }
      } catch {
        // ignore
      }
    }

    return {
      statut,
      url: finalUrl,
      url_2: finalUrl2,
      fichier,
      fichier_2: fichier2,
      error:
        data.error ||
        (statut === 'echec'
          ? data.message || 'La création a échoué. Tes crédits ont été rendus.'
          : undefined),
      credits_restants: data.credits_restants,
      data
    };
  } catch (err: any) {
    throw err;
  }
}

/**
 * Relit la table "medias" (id, type, statut, fichier, created_at ; order by created_at desc ; limit 30)
 * Reprend le suivi pour les lignes "en_cours" de moins de 15 minutes,
 * et génère une URL fraîche avec supabase.storage.from("medias").createSignedUrl(fichier, 3600) pour celles à "termine".
 */
export async function fetchRecentUserMedias(userId?: string): Promise<MediaRecord[]> {
  const client = getSupabase();
  if (!client) return [];

  try {
    let query = client
      .from('medias')
      .select('id,type,statut,prompt,fichier,projet_id,scene_num,scene_nom,created_at,cout,options')
      .in('type', ['video', 'audio', 'musique'])
      .order('created_at', { ascending: false })
      .limit(30);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error || !data || !Array.isArray(data)) {
      return [];
    }

    const lignes = data as MediaRecord[];
    return lignes;
  } catch (err) {
    console.warn('fetchRecentUserMedias error:', err);
    return [];
  }
}

/**
 * Récupère les enregistrements de la table "medias" pour l'historique (limit 100)
 */
export async function fetchUserMedias(userId?: string): Promise<{
  data: MediaRecord[];
  error: string | null;
}> {
  const client = getSupabase();
  if (!client) {
    return { data: [], error: null };
  }

  try {
    let query = client
      .from('medias')
      .select('id,type,statut,prompt,fichier,projet_id,scene_num,scene_nom,created_at,cout,options')
      .in('type', ['video', 'audio', 'musique'])
      .order('created_at', { ascending: false })
      .limit(100);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('fetchUserMedias error:', error.message);
      return { data: [], error: error.message };
    }

    const lignes = (data || []) as MediaRecord[];
    return { data: lignes, error: null };
  } catch (err: any) {
    console.warn('fetchUserMedias exception:', err);
    return { data: [], error: err.message || 'Impossible de charger tes médias.' };
  }
}

/**
 * Supprime un média dans la table "medias" puis ses fichiers dans le bucket "medias"
 */
export async function deleteMediaRecord(
  id: string,
  fichier?: string,
  fichier2?: string,
  userId?: string
): Promise<boolean> {
  const client = getSupabase();
  if (!client || !id) return false;
  try {
    let query = client
      .from('medias')
      .delete()
      .eq('id', id);

    if (userId) {
      query = query.eq('user_id', userId);
    } else {
      const { data: sessionData } = await client.auth.getSession();
      const currentUid = sessionData?.session?.user?.id;
      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }
    }

    const { error: delError } = await query;

    if (delError) {
      console.warn('deleteMediaRecord error:', delError.message);
      return false;
    }

    const pathsToRemove: string[] = [];
    if (fichier) {
      pathsToRemove.push(fichier.replace(/^\/+/, ''));
    }
    if (fichier2) {
      pathsToRemove.push(fichier2.replace(/^\/+/, ''));
    }

    if (pathsToRemove.length > 0) {
      await client.storage.from('medias').remove(pathsToRemove);
    }

    return true;
  } catch (err) {
    console.warn('deleteMediaRecord exception:', err);
    return false;
  }
}

/**
 * Récupère le titre d'un projet vidéo depuis la table "projets_video"
 */
export async function fetchProjectTitle(projetId: string): Promise<string> {
  const client = getSupabase();
  if (!client || !projetId) return 'Projet vidéo';
  try {
    const { data, error } = await client
      .from('projets_video')
      .select('id,titre')
      .eq('id', projetId);

    if (error || !data || data.length === 0) {
      return 'Projet vidéo';
    }
    return data[0]?.titre || 'Projet vidéo';
  } catch {
    return 'Projet vidéo';
  }
}

/**
 * Crée un lien signé frais pour un fichier du bucket privé "medias"
 */
export async function createMediaSignedUrl(fichier: string): Promise<{ signedUrl?: string; error?: any }> {
  const client = getSupabase();
  if (!client || !fichier) return { error: new Error('Fichier manquant ou client indisponible') };
  try {
    const cleanPath = fichier.replace(/^\/+/, '');
    const { data, error } = await client.storage.from('medias').createSignedUrl(cleanPath, 3600);
    if (error || !data?.signedUrl) {
      return { error: error || new Error('URL introuvable') };
    }
    return { signedUrl: data.signedUrl };
  } catch (err) {
    return { error: err };
  }
}

/**
 * Crée un lien signé frais (durée 3600 secondes) pour un fichier du bucket privé "uploads"
 * (image de départ, photo de personnage, etc.) au moment de l'affichage seulement, sans le stocker nulle part.
 */
export async function createUploadSignedUrl(
  chemin: string,
  expiresInSeconds = 3600
): Promise<{ signedUrl?: string; error?: any }> {
  const client = getSupabase();
  if (!client || !chemin) return { error: new Error('Chemin manquant ou client indisponible') };
  try {
    const cleanPath = chemin.replace(/^\/+/, '');
    const { data, error } = await client.storage
      .from('uploads')
      .createSignedUrl(cleanPath, expiresInSeconds);
    if (error || !data?.signedUrl) {
      return { error: error || new Error('URL signée introuvable') };
    }
    return { signedUrl: data.signedUrl };
  } catch (err) {
    return { error: err };
  }
}

/**
 * Récupère un média unique depuis la table "medias" (pour le suivi et rafraîchissement)
 */
export async function fetchSingleMediaRecord(mediaId: string, userId?: string): Promise<MediaRecord | null> {
  if (!isSupabaseReady() || !supabaseClient || !mediaId) return null;
  try {
    let query = supabaseClient
      .from('medias')
      .select('*')
      .eq('id', mediaId);

    if (userId) {
      query = query.eq('user_id', userId);
    } else {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const currentUid = sessionData?.session?.user?.id;
      if (currentUid) {
        query = query.eq('user_id', currentUid);
      }
    }

    const { data, error } = await query.maybeSingle();

    if (!error && data) {
      let finalUrl = data.url;
      if (data.chemin) {
        try {
          const { data: signData } = await supabaseClient.storage
            .from('uploads')
            .createSignedUrl(data.chemin.replace(/^\/+/, ''), 3600);
          if (signData?.signedUrl) {
            finalUrl = signData.signedUrl;
          }
        } catch {
          // ignore
        }
      }

      return {
        id: data.id,
        user_id: data.user_id,
        type: data.type || 'video',
        modele: data.modele,
        prompt: data.prompt,
        texte: data.texte,
        duree: data.duree,
        resolution: data.resolution,
        format: data.format,
        son: data.son,
        voix: data.voix,
        langue: data.langue,
        vitesse: data.vitesse,
        statut: data.statut || 'termine',
        url: finalUrl,
        chemin: data.chemin,
        cout: data.cout,
        error: data.error,
        created_at: data.created_at,
        image_depart: data.image_depart,
        signedUrl: finalUrl
      };
    }
  } catch (e) {
    console.warn('fetchSingleMediaRecord error:', e);
  }
  return null;
}

/**
 * Télécharge un fichier média (vidéo MP4 ou audio MP3)
 */
export async function downloadMediaFile(url: string, filename: string): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Téléchargement direct impossible');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    }, 400);
  } catch {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
    }, 400);
  }
}

/**
 * Upload d'une image de personnage dans le bucket "uploads" à {user_id}/personnages/{uuid}.{ext}
 */
export async function uploadPersonnageImage(
  userId: string,
  file: File
): Promise<string | null> {
  if (!isSupabaseReady() || !supabaseClient) return null;
  try {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const uniqueId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).substring(2, 10);
    const filePath = `${userId}/personnages/${uniqueId}.${ext}`;

    const { error: uploadError } = await supabaseClient.storage
      .from('uploads')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      console.warn('Erreur upload personnage:', uploadError.message);
      return null;
    }

    return filePath;
  } catch (err) {
    console.warn('Exception upload personnage:', err);
    return null;
  }
}

/**
 * Création d'un projet vidéo multi-scènes via l'action "projet"
 */
export async function invokeCreateVideoProject(
  payload: VideoProjectGeneratePayload
): Promise<{
  data?: any;
  error?: string;
  isInsufficientCredits?: boolean;
  credits_restants?: number;
  projet_id?: string;
  cout?: number;
}> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: payload,
      headers
    });

    if (error) {
      let errorMessage = 'La création du projet a échoué. Réessaie.';
      let isInsufficientCredits = false;
      let creditsRestants: number | undefined = undefined;

      if ('context' in error && (error as any).context) {
        try {
          const resp = (error as any).context as Response;
          if (resp.status === 402) {
            isInsufficientCredits = true;
          }
          let detail: any = null;
          if (typeof resp.json === 'function') {
            detail = await resp.json().catch(() => null);
          } else if (typeof resp.clone === 'function') {
            detail = await resp.clone().json().catch(() => null);
          }
          if (detail) {
            if (
              detail.code === 'CREDITS_INSUFFISANTS' ||
              detail.error === 'CREDITS_INSUFFISANTS' ||
              resp.status === 402
            ) {
              isInsufficientCredits = true;
              errorMessage = 'Crédits insuffisants. Recharger pour continuer.';
            } else if (typeof detail.error === 'string' && detail.error) {
              errorMessage = detail.error;
            } else if (typeof detail.message === 'string' && detail.message) {
              errorMessage = detail.message;
            }
            if (typeof detail.credits_restants === 'number') {
              creditsRestants = detail.credits_restants;
            }
          }
        } catch {
          // ignore
        }
      }

      if (isInsufficientCredits) {
        errorMessage = 'Crédits insuffisants. Recharger pour continuer.';
      }

      return {
        error: errorMessage,
        isInsufficientCredits,
        credits_restants: creditsRestants
      };
    }

    return {
      data,
      projet_id: data?.projet_id || data?.id,
      credits_restants: data?.credits_restants,
      cout: data?.cout
    };
  } catch (err: any) {
    console.error('invokeCreateVideoProject exception:', err);
    return { error: 'Une erreur imprévue est survenue lors de la création du projet.' };
  }
}

/**
 * Récupère le statut en direct d'un projet vidéo via l'action "statut_projet"
 * Génère des URL fraîches avec supabase.storage.from("medias").createSignedUrl(fichier, 3600)
 */
export async function fetchProjectStatus(
  projetId: string
): Promise<{
  data?: any;
  error?: string;
  termine?: boolean;
  scenes?: VideoProjectScene[];
}> {
  const client = getSupabase();
  if (!client || !projetId) return { error: 'Client indisponible' };

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: { action: 'statut_projet', projet_id: projetId },
      headers
    });

    if (error || !data) {
      return { error: error?.message || 'Erreur réseau' };
    }

    const rawScenes: any[] = data.scenes || [];
    const formattedScenes: VideoProjectScene[] = [];

    for (const sc of rawScenes) {
      let finalUrl = sc.url;
      const fichier = sc.fichier || sc.chemin;
      if (fichier && (!finalUrl || finalUrl.startsWith('http') === false)) {
        try {
          const { data: signData } = await client.storage
            .from('medias')
            .createSignedUrl(fichier.replace(/^\/+/, ''), 3600);
          if (signData?.signedUrl) {
            finalUrl = signData.signedUrl;
          }
        } catch {
          // fallback
        }
      }

      formattedScenes.push({
        id: sc.id,
        scene_num: sc.scene_num ?? sc.num ?? 1,
        nom: sc.nom || sc.scene_nom,
        scene_nom: sc.scene_nom || sc.nom,
        prompt: sc.prompt,
        duree: sc.duree,
        statut: sc.statut || 'en_cours',
        url: finalUrl,
        fichier: fichier,
        cout: sc.cout,
        error: sc.error,
        personnages: sc.personnages
      });
    }

    return {
      data,
      termine: Boolean(data.termine),
      scenes: formattedScenes
    };
  } catch (err: any) {
    console.warn('fetchProjectStatus exception:', err);
    return { error: 'Erreur réseau lors du suivi du projet.' };
  }
}

/**
 * Upload de la dernière image extraite d'une partie dans le bucket "uploads" à {user_id}/frames/{uuid}.jpg
 */
export async function uploadEditorFrameToStorage(
  userId: string,
  fileOrBlob: Blob | File
): Promise<string | null> {
  if (!isSupabaseReady() || !supabaseClient || !userId) return null;
  try {
    let ext = 'jpg';
    let contentType = fileOrBlob.type || 'image/jpeg';
    if (fileOrBlob instanceof File && fileOrBlob.name.includes('.')) {
      const candidate = fileOrBlob.name.split('.').pop()?.toLowerCase();
      if (candidate === 'png' || candidate === 'webp' || candidate === 'jpeg' || candidate === 'jpg') {
        ext = candidate === 'jpeg' ? 'jpg' : candidate;
      }
    } else if (contentType.includes('png')) {
      ext = 'png';
    } else if (contentType.includes('webp')) {
      ext = 'webp';
    }

    const uniqueId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
    const filePath = `${userId}/frames/${uniqueId}.${ext}`;

    const { error: uploadError } = await supabaseClient.storage
      .from('uploads')
      .upload(filePath, fileOrBlob, {
        cacheControl: '3600',
        contentType,
        upsert: false
      });

    if (uploadError) {
      console.warn('Erreur upload frame éditeur:', uploadError.message);
      return null;
    }

    return filePath;
  } catch (err) {
    console.warn('Exception upload frame éditeur:', err);
    return null;
  }
}

/**
 * Appel générique pour les actions de l'éditeur vidéo unique :
 * editeur_creer, editeur_regenerer, editeur_prolonger, editeur_annuler_derniere
 */
export async function invokeVideoEditorAction(
  payload: Record<string, any>
): Promise<{
  data?: any;
  error?: string;
  status?: number;
  isInsufficientCredits?: boolean;
  credits_restants?: number;
}> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: payload,
      headers
    });

    if (error) {
      let errorMessage = 'Une erreur est survenue, réessaie.';
      let status: number | undefined = undefined;
      let isInsufficientCredits = false;
      let creditsRestants: number | undefined = undefined;

      if ('context' in error && (error as any).context) {
        try {
          const resp = (error as any).context as Response;
          status = resp.status;
          if (resp.status === 402) {
            isInsufficientCredits = true;
          }

          let detail: any = null;
          if (typeof resp.json === 'function') {
            detail = await resp.json().catch(() => null);
          } else if (typeof resp.clone === 'function') {
            detail = await resp.clone().json().catch(() => null);
          }

          if (detail) {
            if (
              detail.code === 'CREDITS_INSUFFISANTS' ||
              detail.error === 'CREDITS_INSUFFISANTS'
            ) {
              isInsufficientCredits = true;
            }
            if (typeof detail.error === 'string' && detail.error) {
              errorMessage = detail.error;
            } else if (typeof detail.message === 'string' && detail.message) {
              errorMessage = detail.message;
            } else if (isInsufficientCredits) {
              errorMessage = 'Crédits insuffisants. Recharger pour continuer.';
            }
            if (typeof detail.credits_restants === 'number') {
              creditsRestants = detail.credits_restants;
            }
          } else if (isInsufficientCredits) {
            errorMessage = 'Crédits insuffisants. Recharger pour continuer.';
          } else if (resp.status === 409) {
            errorMessage = 'Une génération est déjà en cours sur cette vidéo.';
          } else if (resp.status === 429) {
            errorMessage = 'Trop de requêtes, patiente un instant.';
          }
        } catch {
          // ignore parse errors
        }
      } else if (typeof (error as any)?.message === 'string' && (error as any).message) {
        errorMessage = (error as any).message;
      }

      return {
        error: errorMessage,
        status,
        isInsufficientCredits,
        credits_restants: creditsRestants
      };
    }

    if (data && typeof data.error === 'string' && data.error) {
      return {
        data,
        error: data.error,
        isInsufficientCredits:
          data.code === 'CREDITS_INSUFFISANTS' || data.error === 'CREDITS_INSUFFISANTS',
        credits_restants:
          typeof data.credits_restants === 'number' ? data.credits_restants : undefined
      };
    }

    return {
      data,
      credits_restants:
        typeof data?.credits_restants === 'number' ? data.credits_restants : undefined
    };
  } catch (err: any) {
    console.error('invokeVideoEditorAction exception:', err);
    return { error: 'Erreur réseau. Merci de réessayer.' };
  }
}

/**
 * Récupère l'état complet des parties d'une vidéo de l'éditeur via { action: 'statut_projet', projet_id }
 */
export async function fetchEditorProjectStatus(projetId: string): Promise<{
  termine?: boolean;
  parties?: import('../types').EditeurPartie[];
  modele?: string;
  resolution?: string;
  format?: string;
  son?: boolean;
  credits_restants?: number;
  error?: string;
  status?: number;
  data?: any;
}> {
  const client = getSupabase();
  if (!client || !projetId) return { error: 'Client indisponible' };

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await client.functions.invoke('media-generer', {
      body: { action: 'statut_projet', projet_id: projetId },
      headers
    });

    if (error || !data) {
      let status: number | undefined;
      let errMsg = 'Erreur réseau lors du suivi de la vidéo.';
      if (error && 'context' in error && (error as any).context) {
        try {
          const resp = (error as any).context as Response;
          status = resp.status;
          const detail = await resp.json().catch(() => null);
          if (typeof detail?.error === 'string' && detail.error) {
            errMsg = detail.error;
          }
        } catch {
          // ignore
        }
      }
      return { error: errMsg, status };
    }

    if (typeof data.error === 'string' && data.error) {
      return { error: data.error, data };
    }

    const rawScenes: any[] = Array.isArray(data.scenes)
      ? data.scenes
      : Array.isArray(data.parties)
      ? data.parties
      : [];

    const sortedRaw = [...rawScenes].sort(
      (a, b) => Number(a.num ?? a.scene_num ?? 0) - Number(b.num ?? b.scene_num ?? 0)
    );

    const parties: import('../types').EditeurPartie[] = [];

    for (let idx = 0; idx < sortedRaw.length; idx++) {
      const sc = sortedRaw[idx];
      let finalUrl = sc.url;
      const fichier = sc.fichier || sc.chemin;
      if (fichier && (!finalUrl || !String(finalUrl).startsWith('http'))) {
        try {
          const { data: signData } = await client.storage
            .from('medias')
            .createSignedUrl(String(fichier).replace(/^\/+/, ''), 3600);
          if (signData?.signedUrl) {
            finalUrl = signData.signedUrl;
          }
        } catch {
          // ignore
        }
      }

      let statut = sc.statut || 'en_cours';
      if (statut === 'erreur' || statut === 'failed') {
        statut = 'echec';
      } else if (statut === 'completed') {
        statut = 'termine';
      }

      parties.push({
        media_id: sc.media_id || sc.id || `partie_${idx + 1}`,
        num: Number(sc.num ?? sc.scene_num ?? idx + 1),
        statut,
        url: finalUrl,
        fichier,
        prompt: sc.prompt,
        duree: typeof sc.duree === 'number' ? sc.duree : sc.duree ? Number(sc.duree) : undefined,
        cout: typeof sc.cout === 'number' ? sc.cout : sc.cout ? Number(sc.cout) : undefined,
        error: sc.error
      });
    }

    return {
      termine: Boolean(data.termine),
      parties,
      modele: data.modele,
      resolution: data.resolution,
      format: data.format,
      son: typeof data.son === 'boolean' ? data.son : undefined,
      credits_restants:
        typeof data.credits_restants === 'number' ? data.credits_restants : undefined,
      data
    };
  } catch (err) {
    console.warn('fetchEditorProjectStatus exception:', err);
    return { error: 'Erreur réseau lors du suivi de la vidéo.' };
  }
}

/**
 * Relit projets_video (id, titre, created_at, order by created_at desc, limit 20)
 * et pour chaque projet ses scènes depuis medias.
 * Génère des URL fraîches avec supabase.storage.from("medias").createSignedUrl(fichier, 3600).
 * Ne stocke jamais d'URL signée en base.
 */
export async function fetchUserVideoProjects(
  userId?: string
): Promise<VideoProjectRecord[]> {
  if (!isSupabaseReady() || !supabaseClient) return [];

  try {
    let query = supabaseClient
      .from('projets_video')
      .select('id, titre, style, modele, created_at')
      .order('created_at', { ascending: false })
      .limit(20);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data: projectsData, error: pError } = await query;
    if (pError || !projectsData || !Array.isArray(projectsData)) {
      return [];
    }

    const projectRecords: VideoProjectRecord[] = [];

    for (const proj of projectsData) {
      const { data: mediasData } = await supabaseClient
        .from('medias')
        .select('id, scene_num, scene_nom, statut, fichier, cout, duree, prompt')
        .eq('projet_id', proj.id)
        .order('scene_num', { ascending: true });

      const scenes: VideoProjectScene[] = [];
      if (mediasData && Array.isArray(mediasData)) {
        for (const m of mediasData) {
          let signedUrl: string | undefined = undefined;
          if (m.fichier) {
            try {
              const { data: signData } = await supabaseClient.storage
                .from('medias')
                .createSignedUrl(m.fichier.replace(/^\/+/, ''), 3600);
              if (signData?.signedUrl) {
                signedUrl = signData.signedUrl;
              }
            } catch {
              // ignore
            }
          }

          scenes.push({
            id: m.id,
            scene_num: m.scene_num || 1,
            scene_nom: m.scene_nom,
            nom: m.scene_nom,
            statut: m.statut || 'termine',
            fichier: m.fichier,
            cout: m.cout,
            duree: m.duree,
            prompt: m.prompt,
            url: signedUrl
          });
        }
      }

      projectRecords.push({
        id: proj.id,
        titre: proj.titre,
        style: proj.style,
        modele: proj.modele,
        created_at: proj.created_at,
        scenes
      });
    }

    return projectRecords;
  } catch (err) {
    console.warn('fetchUserVideoProjects exception:', err);
    return [];
  }
}

// ============================================================================
// STUDIO EN CONVERSATION (HISTORIQUES & SUPPRESSION)
// ============================================================================

export async function fetchStudioVideoProjects(
  userId?: string
): Promise<import('../types').StudioVideoProjectRow[]> {
  const client = getSupabase();
  if (!client) return [];
  try {
    let query = client
      .from('projets_video')
      .select('id, titre, modele, created_at')
      .order('created_at', { ascending: false });

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as import('../types').StudioVideoProjectRow[];
  } catch (err) {
    console.warn('fetchStudioVideoProjects exception:', err);
    return [];
  }
}

export async function fetchStudioProjectMedias(
  projetId: string
): Promise<import('../types').StudioProjectMediaPromptRow[]> {
  const client = getSupabase();
  if (!client || !projetId) return [];
  try {
    const { data, error } = await client
      .from('medias')
      .select('id, prompt, scene_num, statut, cout')
      .eq('projet_id', projetId)
      .not('scene_num', 'is', null)
      .order('scene_num', { ascending: true });

    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as import('../types').StudioProjectMediaPromptRow[];
  } catch (err) {
    console.warn('fetchStudioProjectMedias exception:', err);
    return [];
  }
}

export async function fetchStudioSingleMedias(
  userId?: string
): Promise<import('../types').StudioSingleMediaRow[]> {
  const client = getSupabase();
  if (!client) return [];
  try {
    let query = client
      .from('medias')
      .select('id, type, prompt, options, statut, cout, created_at')
      .is('projet_id', null)
      .in('type', ['audio', 'musique', 'video'])
      .order('created_at', { ascending: false })
      .limit(100);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as import('../types').StudioSingleMediaRow[];
  } catch (err) {
    console.warn('fetchStudioSingleMedias exception:', err);
    return [];
  }
}

export async function deleteStudioVideoProject(
  projetId: string,
  userId?: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (!client || !projetId) return { ok: false, error: 'Client indisponible' };
  try {
    let query = client.from('projets_video').delete().eq('id', projetId);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Suppression impossible.' };
  }
}

export async function deleteStudioMedia(
  mediaId: string,
  userId?: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (!client || !mediaId) return { ok: false, error: 'Client indisponible' };
  try {
    let query = client.from('medias').delete().eq('id', mediaId);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Suppression impossible.' };
  }
}

export async function deleteImageRecord(
  imageId: string,
  chemin?: string,
  userId?: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (!client || !imageId) return { ok: false, error: 'Client indisponible' };
  try {
    let query = client.from('images').delete().eq('id', imageId);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) {
      return { ok: false, error: error.message };
    }
    if (chemin) {
      try {
        await client.storage.from('images').remove([chemin]);
      } catch {
        // Ignorer si le fichier storage est déjà absent
      }
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Suppression impossible.' };
  }
}

// ============================================================================
// TRANSCRIPTION AUDIO -> TEXTE (Fonction "transcrire", table "transcriptions", bucket "audios")
// ============================================================================

export async function resendConfirmationEmail(
  email: string
): Promise<{ ok: boolean; error?: string; rateLimited?: boolean; networkError?: boolean }> {
  const client = getSupabase();
  if (!client || !email.trim()) {
    return { ok: false, error: 'Adresse e-mail indisponible.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, networkError: true, error: 'Connexion impossible' };
  }
  try {
    const emailRedirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await client.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: emailRedirectTo ? { emailRedirectTo } : undefined
    });
    if (error) {
      if (isNetworkAuthError(error)) {
        return { ok: false, networkError: true, error: 'Connexion impossible' };
      }
      if (isRateLimitAuthError(error)) {
        return {
          ok: false,
          rateLimited: true,
          error: 'Trop de demandes. Réessaie dans quelques minutes.'
        };
      }
      return { ok: false, error: formatSupabaseAuthError(error) };
    }
    return { ok: true };
  } catch (err: any) {
    if (isNetworkAuthError(err)) {
      return { ok: false, networkError: true, error: 'Connexion impossible' };
    }
    if (isRateLimitAuthError(err)) {
      return {
        ok: false,
        rateLimited: true,
        error: 'Trop de demandes. Réessaie dans quelques minutes.'
      };
    }
    return { ok: false, error: formatSupabaseAuthError(err) };
  }
}

async function getAuthHeaders(client: NonNullable<ReturnType<typeof getSupabase>>): Promise<Record<string, string>> {
  const { data: sessionData } = await client.auth.getSession();
  const token = sessionData?.session?.access_token;
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseEdgeErrorResponse(
  error: any,
  fallbackMessage: string
): Promise<{ error: string; code?: string; status?: number; credits_restants?: number }> {
  let errorMessage = fallbackMessage;
  let errorCode: string | undefined;
  let status: number | undefined;
  let creditsRestants: number | undefined;

  if (error && typeof error === 'object' && 'context' in error && error.context) {
    try {
      const resp = error.context as Response;
      status = resp.status;
      let detail: any = null;
      if (typeof resp.json === 'function') {
        detail = await resp.clone().json().catch(() => null);
      }
      if (!detail && typeof resp.text === 'function') {
        const txt = await resp.text().catch(() => '');
        if (txt) {
          try {
            detail = JSON.parse(txt);
          } catch {
            errorMessage = txt;
          }
        }
      }
      if (detail && typeof detail === 'object') {
        if (typeof detail.code === 'string' && detail.code) {
          errorCode = detail.code;
        }
        if (typeof detail.error === 'string' && detail.error) {
          errorMessage = detail.error;
        } else if (typeof detail.message === 'string' && detail.message) {
          errorMessage = detail.message;
        }
        if (typeof detail.credits_restants === 'number') {
          creditsRestants = detail.credits_restants;
        }
      }
    } catch {
      // ignore parse failures
    }
  } else if (typeof error?.message === 'string' && error.message) {
    errorMessage = error.message;
  }

  if (!errorCode && status === 402) errorCode = 'CREDITS_INSUFFISANTS';
  if (!errorCode && status === 403) errorCode = 'EMAIL_NON_CONFIRME';

  return {
    error: errorMessage,
    code: errorCode,
    status,
    credits_restants: creditsRestants
  };
}

export async function fetchTranscriptionOptions(): Promise<{
  options?: import('../types').TranscriptionOptions;
  error?: string;
}> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }
  try {
    const headers = await getAuthHeaders(client);
    const { data, error } = await client.functions.invoke('transcrire', {
      body: { action: 'options' },
      headers
    });

    if (error) {
      const parsed = await parseEdgeErrorResponse(
        error,
        'Impossible de charger les options de transcription.'
      );
      return { error: parsed.error };
    }

    if (data && typeof data.error === 'string' && data.error) {
      return { error: data.error };
    }

    if (
      !data ||
      typeof data.cout_par_minute !== 'number' ||
      typeof data.duree_max_s !== 'number'
    ) {
      return { error: 'Configuration de transcription invalide.' };
    }

    return {
      options: {
        cout_par_minute: data.cout_par_minute,
        duree_max_s: data.duree_max_s,
        langues: Array.isArray(data.langues) ? data.langues : [],
        format: data.format || 'wav'
      }
    };
  } catch (err: any) {
    return { error: err?.message || 'Erreur réseau lors du chargement des options.' };
  }
}

export async function uploadTranscriptionAudio(
  userId: string,
  wavBlob: Blob
): Promise<{ path?: string; error?: string }> {
  const client = getSupabase();
  if (!client || !userId) {
    return { error: 'Service non connecté.' };
  }
  try {
    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const filePath = `${userId}/${uuid}.wav`;

    const { error } = await client.storage.from('audios').upload(filePath, wavBlob, {
      contentType: 'audio/wav',
      upsert: false
    });

    if (error) {
      return { error: error.message || "L'envoi du fichier audio a échoué." };
    }
    return { path: filePath };
  } catch (err: any) {
    return { error: err?.message || "L'envoi du fichier audio a échoué." };
  }
}

export async function startTranscription(params: {
  audio_chemin: string;
  langue?: string;
  locuteurs?: boolean;
  nom?: string;
}): Promise<{
  data?: {
    id: string;
    statut: import('../types').TranscriptionStatus;
    cout: number;
    duree_s: number;
    credits_restants: number;
  };
  error?: string;
  errorCode?: string;
  status?: number;
  credits_restants?: number;
}> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }

  try {
    const headers = await getAuthHeaders(client);
    const body: Record<string, any> = {
      action: 'demarrer',
      audio_chemin: params.audio_chemin,
      locuteurs: Boolean(params.locuteurs)
    };
    if (params.langue && params.langue.trim()) {
      body.langue = params.langue.trim();
    }
    if (params.nom && params.nom.trim()) {
      body.nom = params.nom.trim();
    }

    const { data, error } = await client.functions.invoke('transcrire', {
      body,
      headers
    });

    if (error) {
      const parsed = await parseEdgeErrorResponse(
        error,
        'Impossible de démarrer la transcription.'
      );
      return {
        error: parsed.error,
        errorCode: parsed.code,
        status: parsed.status,
        credits_restants: parsed.credits_restants
      };
    }

    if (data && typeof data.error === 'string' && data.error) {
      return {
        error: data.error,
        errorCode: typeof data.code === 'string' ? data.code : undefined,
        credits_restants:
          typeof data.credits_restants === 'number' ? data.credits_restants : undefined
      };
    }

    return { data };
  } catch (err: any) {
    return { error: err?.message || 'Erreur réseau lors du démarrage.' };
  }
}

export async function fetchTranscriptionStatus(id: string): Promise<{
  data?: {
    statut: import('../types').TranscriptionStatus;
    texte: string | null;
    segments: import('../types').TranscriptionSegment[] | null;
    duree_s: number;
    cout: number;
    langue?: string | null;
    nom?: string;
    created_at?: string;
    error?: string | null;
  };
  error?: string;
}> {
  const client = getSupabase();
  if (!client || !id) {
    return { error: 'Client indisponible' };
  }
  try {
    const headers = await getAuthHeaders(client);
    const { data, error } = await client.functions.invoke('transcrire', {
      body: { action: 'statut', id },
      headers
    });

    if (error) {
      const parsed = await parseEdgeErrorResponse(error, 'Erreur lors du suivi.');
      return { error: parsed.error };
    }

    if (!data) {
      return { error: 'Réponse vide du serveur.' };
    }

    return { data };
  } catch (err: any) {
    return { error: err?.message || 'Erreur réseau lors du suivi.' };
  }
}

export async function fetchTranscriptionsHistory(
  offset: number = 0,
  pageSize: number = 20
): Promise<{
  data: import('../types').TranscriptionRecord[];
  hasMore: boolean;
  error?: string;
}> {
  const client = getSupabase();
  if (!client) {
    return { data: [], hasMore: false, error: 'Service non connecté.' };
  }
  try {
    const start = Math.max(0, offset);
    const end = start + pageSize - 1;
    const { data, error } = await client
      .from('transcriptions')
      .select(
        'id, statut, nom, duree_s, cout, langue, locuteurs, texte, segments, audio_chemin, created_at'
      )
      .order('created_at', { ascending: false })
      .range(start, end);

    if (error) {
      return { data: [], hasMore: false, error: error.message };
    }

    const rows = Array.isArray(data)
      ? (data as import('../types').TranscriptionRecord[])
      : [];
    return {
      data: rows,
      hasMore: rows.length === pageSize
    };
  } catch (err: any) {
    return {
      data: [],
      hasMore: false,
      error: err?.message || 'Impossible de charger les transcriptions.'
    };
  }
}

export async function createTranscriptionAudioSignedUrl(
  audioPath: string
): Promise<{ signedUrl?: string; error?: string }> {
  const client = getSupabase();
  if (!client || !audioPath) {
    return { error: 'Fichier audio introuvable.' };
  }
  try {
    const cleanPath = audioPath.replace(/^\/+/, '');
    const { data, error } = await client.storage
      .from('audios')
      .createSignedUrl(cleanPath, 3600);
    if (error || !data?.signedUrl) {
      return { error: error?.message || "Impossible de lire l'audio." };
    }
    return { signedUrl: data.signedUrl };
  } catch (err: any) {
    return { error: err?.message || "Impossible de lire l'audio." };
  }
}

export async function deleteTranscriptionRecord(
  id: string,
  audioPath?: string | null
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (!client || !id) {
    return { ok: false, error: 'Client indisponible.' };
  }
  try {
    const { error } = await client.from('transcriptions').delete().eq('id', id);
    if (error) {
      return { ok: false, error: error.message };
    }
    if (audioPath) {
      try {
        await client.storage.from('audios').remove([audioPath.replace(/^\/+/, '')]);
      } catch {
        // Ignorer si déjà absent du stockage
      }
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Suppression impossible.' };
  }
}

export async function fetchUserSons(
  genre?: import('../types').UserSonGenre
): Promise<{ data: import('../types').UserSonRecord[]; error?: string }> {
  const client = getSupabase();
  if (!client) {
    return { data: [], error: 'Service non connecté. Merci de te connecter.' };
  }
  const { listerSons } = await import('../spot/sons.js');
  return listerSons(client, genre);
}

export async function getUserSonSignedUrl(
  chemin: string
): Promise<{ url: string | null; error?: string }> {
  const client = getSupabase();
  if (!client) {
    return { url: null, error: 'Service non connecté. Merci de te connecter.' };
  }
  const { urlSon } = await import('../spot/sons.js');
  return urlSon(client, chemin);
}

export async function uploadUserSon(
  userId: string,
  fichier: File,
  opts: {
    genre: import('../types').UserSonGenre;
    nom: string;
    droitsConfirmes: boolean;
    duree_s: number;
  }
): Promise<{ son?: import('../types').UserSonRecord; error?: string }> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }
  const { importerSon } = await import('../spot/sons.js');
  return importerSon(client, userId, fichier, opts);
}

export async function deleteUserSon(
  son: import('../types').UserSonRecord
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (!client) {
    return { ok: false, error: 'Service non connecté. Merci de te connecter.' };
  }
  const { supprimerSon } = await import('../spot/sons.js');
  return supprimerSon(client, son);
}

// ============================================================================
// SPOTS PUBLICITAIRES (TABLE `spots` + RÉSOLUTION DES MÉDIAS ASSOCIÉS)
// ============================================================================

export const SPOT_FINIS_BUCKET = 'spots_finis';
export const SPOT_FINIS_MAX_BYTES = 40 * 1024 * 1024;
export const SPOT_FINIS_MAX_FILES = 30;
const SPOT_COLUMNS =
  'id,type,titre,script,voix_media_id,musique_media_id,musique_son_id,video_media_id,config,fichier_chemin,fichier_taille_octets,format,created_at';

export function sanitizeSpotConfigForDb(
  raw: Partial<import('../types').SpotConfig> | undefined,
  spotType: 'audio' | 'video'
): import('../types').SpotConfig {
  const cleanEffets = Array.isArray(raw?.effets)
    ? raw.effets.slice(0, 8).map((ef) => ({
        son_id: ef.son_id,
        debut_s: ef.debut_s === 'apres_voix' ? ('apres_voix' as const) : Number(ef.debut_s) || 0,
        niveau: Number(ef.niveau ?? 1)
      }))
    : [];

  const cleanBuiltinEffets = Array.isArray(raw?.effets_integres)
    ? raw.effets_integres
        .slice(0, 8)
        .map((ef) => ({
          effet_id: String(ef.effet_id || ''),
          debut_s: ef.debut_s === 'apres_voix' ? ('apres_voix' as const) : Number(ef.debut_s) || 0,
          niveau: Number(ef.niveau ?? 1.2)
        }))
        .filter((ef) => Boolean(ef.effet_id))
    : [];

  const cleanSceneClips = Array.isArray(raw?.scene_clips)
    ? raw.scene_clips
        .filter((sc) => Boolean(sc?.media_id))
        .map((sc) => ({
          media_id: String(sc.media_id),
          duree_voix_s: Number(sc.duree_voix_s) || 5,
          duree_clip_s: Number(sc.duree_clip_s) || 5
        }))
    : [];

  const cleanDico = Array.isArray(raw?.dico)
    ? raw.dico
        .filter((pair) => Array.isArray(pair) && pair[0] && pair[1])
        .slice(0, 60)
        .map(([m, p]) => [String(m).slice(0, 60), String(p).slice(0, 80)] as [string, string])
    : [];

  const built: import('../types').SpotConfig = {
    musique_niveau: raw?.musique_niveau ?? 0.9,
    intro_s: raw?.intro_s ?? (spotType === 'audio' ? 2 : 0.6),
    version: raw?.version === 'B' ? 'B' : 'A',
    ...(typeof raw?.cible_lufs === 'number' ? { cible_lufs: raw.cible_lufs } : {}),
    ...(typeof raw?.duree_cible_s === 'number' ? { duree_cible_s: raw.duree_cible_s } : {}),
    ...(typeof raw?.duree_visee === 'number' ? { duree_visee: raw.duree_visee } : {}),
    ...(typeof raw?.musique_decalage_s === 'number'
      ? { musique_decalage_s: raw.musique_decalage_s }
      : {}),
    ...(typeof raw?.voix === 'string' && raw.voix.trim()
      ? { voix: raw.voix.trim().slice(0, 60) }
      : {}),
    ...(typeof raw?.style_musical === 'string' && raw.style_musical.trim()
      ? { style_musical: raw.style_musical.trim().slice(0, 60) }
      : {}),
    ...(cleanDico.length > 0 ? { dico: cleanDico } : {}),
    ...(cleanEffets.length > 0 ? { effets: cleanEffets } : {}),
    ...(cleanBuiltinEffets.length > 0 ? { effets_integres: cleanBuiltinEffets } : {}),
    ...(cleanSceneClips.length > 0 ? { scene_clips: cleanSceneClips } : {}),
    ...(raw?.format_source ? { format_source: raw.format_source } : {}),
    ...(raw?.finition ? { finition: raw.finition } : {})
  };

  // Respect strict du plafond de 5000 caractères sur `config` JSON
  if (JSON.stringify(built).length > 4950 && built.dico) {
    const trimmed = [...built.dico];
    while (trimmed.length > 0 && JSON.stringify({ ...built, dico: trimmed }).length > 4950) {
      trimmed.pop();
    }
    if (trimmed.length > 0) built.dico = trimmed;
    else delete built.dico;
  }

  return built;
}

export async function insertSpotRecord(input: {
  type: 'audio' | 'video';
  titre: string;
  script: string;
  voix_media_id: string;
  musique_media_id?: string | null;
  musique_son_id?: string | null;
  video_media_id?: string | null;
  format?: import('../types').SpotStoredFormat | null;
  config: import('../types').SpotConfig;
}): Promise<{ spot?: import('../types').SpotRecord; error?: string }> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }

  const hasMediaMusic = Boolean(input.musique_media_id);
  const hasSonMusic = Boolean(input.musique_son_id);
  if (hasMediaMusic === hasSonMusic) {
    return {
      error:
        'Un spot doit utiliser exactement une source de musique (IA ou importée).'
    };
  }

  const cleanTitre = input.titre.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Mon spot';
  const cleanScript = input.script.trim().slice(0, 5000);

  if (input.type === 'video' && !input.video_media_id) {
    return { error: 'Identifiant vidéo manquant pour le spot vidéo.' };
  }

  try {
    const cleanConfig = sanitizeSpotConfigForDb(input.config, input.type);
    const resolvedFormat: import('../types').SpotStoredFormat =
      input.format ||
      (input.type === 'audio'
        ? 'audio'
        : cleanConfig.finition?.format || cleanConfig.format_source || '9:16');

    const payload: Record<string, any> = {
      type: input.type,
      titre: cleanTitre,
      script: cleanScript,
      voix_media_id: input.voix_media_id,
      ...(hasMediaMusic
        ? { musique_media_id: input.musique_media_id }
        : { musique_son_id: input.musique_son_id }),
      format: resolvedFormat,
      config: cleanConfig
    };

    if (input.type === 'video' && input.video_media_id) {
      payload.video_media_id = input.video_media_id;
    }

    const { data, error } = await client
      .from('spots')
      .insert(payload)
      .select(SPOT_COLUMNS)
      .single();

    if (error || !data) {
      return { error: "Impossible d'enregistrer le spot." };
    }

    return { spot: data as import('../types').SpotRecord };
  } catch {
    return { error: "Impossible d'enregistrer le spot." };
  }
}

export async function fetchSpotsHistory(
  offset = 0,
  limit = 30
): Promise<{
  data: import('../types').SpotRecord[];
  hasMore: boolean;
  error?: string;
}> {
  const client = getSupabase();
  if (!client) {
    return { data: [], hasMore: false };
  }

  try {
    const start = Math.max(0, offset);
    const end = start + Math.max(1, limit) - 1;

    const { data, error } = await client
      .from('spots')
      .select(SPOT_COLUMNS)
      .order('created_at', { ascending: false })
      .range(start, end);

    if (error) {
      return { data: [], hasMore: false, error: 'Impossible de charger tes spots.' };
    }

    const rows = Array.isArray(data)
      ? (data as import('../types').SpotRecord[])
      : [];

    return {
      data: rows,
      hasMore: rows.length === limit
    };
  } catch {
    return {
      data: [],
      hasMore: false,
      error: 'Impossible de charger tes spots.'
    };
  }
}

export async function fetchSavedSpotsCount(): Promise<number> {
  const client = getSupabase();
  if (!client) return 0;

  try {
    const { count, error } = await client
      .from('spots')
      .select('id', { count: 'exact', head: true })
      .not('fichier_chemin', 'is', null);

    if (error || typeof count !== 'number') return 0;
    return count;
  } catch {
    return 0;
  }
}

export async function updateSpotRecord(
  spotId: string,
  spotType: 'audio' | 'video',
  patch: {
    titre?: string;
    script?: string;
    config?: import('../types').SpotConfig;
    fichier_chemin?: string | null;
    fichier_taille_octets?: number | null;
    format?: import('../types').SpotStoredFormat;
  }
): Promise<{ spot?: import('../types').SpotRecord; error?: string }> {
  const client = getSupabase();
  if (!client || !spotId) {
    return { error: 'Client indisponible.' };
  }

  try {
    // Seuls ces champs sont modifiables côté serveur (jamais type ni *_media_id)
    const updatePayload: Record<string, any> = {};
    if (typeof patch.titre === 'string') {
      const clean = patch.titre.replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!clean) return { error: 'Le titre ne peut pas être vide.' };
      updatePayload.titre = clean;
    }
    if (typeof patch.script === 'string') {
      updatePayload.script = patch.script.trim().slice(0, 5000);
    }
    if (patch.config) {
      updatePayload.config = sanitizeSpotConfigForDb(patch.config, spotType);
    }
    if (patch.fichier_chemin !== undefined) {
      updatePayload.fichier_chemin = patch.fichier_chemin;
    }
    if (patch.fichier_taille_octets !== undefined) {
      updatePayload.fichier_taille_octets = patch.fichier_taille_octets;
    }
    if (patch.format !== undefined) {
      updatePayload.format = patch.format;
    }

    const { data, error } = await client
      .from('spots')
      .update(updatePayload)
      .eq('id', spotId)
      .select(SPOT_COLUMNS)
      .single();

    if (error || !data) {
      return { error: 'Impossible de mettre à jour ce spot.' };
    }

    return { spot: data as import('../types').SpotRecord };
  } catch {
    return { error: 'Impossible de mettre à jour ce spot.' };
  }
}

export async function saveSpotFinishedFile(input: {
  spotId: string;
  spotType: 'audio' | 'video';
  userId: string;
  fileBlob: Blob;
  ext: 'mp3' | 'wav' | 'mp4';
  format: import('../types').SpotStoredFormat;
  titre?: string;
  config?: import('../types').SpotConfig;
  previousPath?: string | null;
}): Promise<{
  spot?: import('../types').SpotRecord;
  quotaExceeded?: boolean;
  error?: string;
}> {
  const client = getSupabase();
  if (!client || !input.spotId || !input.userId) {
    return { error: 'Session utilisateur requise pour enregistrer ce spot.' };
  }

  if (input.fileBlob.size <= 0) {
    return { error: 'Le fichier généré est vide.' };
  }

  if (input.fileBlob.size > SPOT_FINIS_MAX_BYTES) {
    return {
      error:
        'Le fichier dépasse 40 Mo. Choisis la qualité légère ou le format MP3 avant d’enregistrer.'
    };
  }

  const contentType =
    input.ext === 'mp4'
      ? 'video/mp4'
      : input.ext === 'wav'
      ? 'audio/wav'
      : 'audio/mpeg';

  try {
    // Vérification préventive du quota de 30 spots enregistrés
    if (!input.previousPath) {
      const savedCount = await fetchSavedSpotsCount();
      if (savedCount >= SPOT_FINIS_MAX_FILES) {
        return {
          quotaExceeded: true,
          error: 'Tu gardes déjà 30 spots. Supprime-en un pour en ajouter un autre.'
        };
      }
    }

    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const storagePath = `${input.userId}/${uuid}.${input.ext}`;

    const { error: uploadError } = await client.storage
      .from(SPOT_FINIS_BUCKET)
      .upload(storagePath, input.fileBlob, {
        contentType,
        upsert: false
      });

    if (uploadError) {
      const rawMsg = String(uploadError.message || '').toLowerCase();
      const statusCode = (uploadError as any).statusCode || (uploadError as any).status;
      const savedCount = await fetchSavedSpotsCount();
      if (
        savedCount >= SPOT_FINIS_MAX_FILES ||
        rawMsg.includes('quota') ||
        rawMsg.includes('30') ||
        rawMsg.includes('limit') ||
        rawMsg.includes('maximum') ||
        statusCode === 403 ||
        statusCode === '403'
      ) {
        return {
          quotaExceeded: true,
          error: 'Tu gardes déjà 30 spots. Supprime-en un pour en ajouter un autre.'
        };
      }
      return { error: "Impossible d'enregistrer le fichier dans ton historique." };
    }

    const updateRes = await updateSpotRecord(input.spotId, input.spotType, {
      ...(input.titre ? { titre: input.titre } : {}),
      ...(input.config ? { config: input.config } : {}),
      fichier_chemin: storagePath,
      fichier_taille_octets: input.fileBlob.size,
      format: input.format
    });

    if (updateRes.error || !updateRes.spot) {
      await client.storage.from(SPOT_FINIS_BUCKET).remove([storagePath]).catch(() => {});
      return { error: updateRes.error || "Impossible d'enregistrer le spot dans l'historique." };
    }

    if (input.previousPath && input.previousPath !== storagePath) {
      await client.storage.from(SPOT_FINIS_BUCKET).remove([input.previousPath]).catch(() => {});
    }

    return { spot: updateRes.spot };
  } catch {
    return { error: "Impossible d'enregistrer le spot dans ton historique." };
  }
}

export async function createSpotFinishedSignedUrl(
  fichierChemin: string,
  expiresInSeconds: number
): Promise<{ signedUrl?: string; error?: string }> {
  const client = getSupabase();
  if (!client || !fichierChemin) {
    return { error: 'Fichier introuvable.' };
  }

  try {
    const { data, error } = await client.storage
      .from(SPOT_FINIS_BUCKET)
      .createSignedUrl(fichierChemin, expiresInSeconds);

    if (error || !data?.signedUrl) {
      return { error: 'Impossible de préparer la lecture de ce spot.' };
    }

    return { signedUrl: data.signedUrl };
  } catch {
    return { error: 'Impossible de préparer la lecture de ce spot.' };
  }
}

export async function deleteSpotRecord(
  id: string,
  fichierChemin?: string | null
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (!client || !id) {
    return { ok: false, error: 'Client indisponible.' };
  }

  try {
    if (fichierChemin) {
      try {
        await client.storage.from(SPOT_FINIS_BUCKET).remove([fichierChemin]);
      } catch {
        // Si le fichier n'existe plus, on supprime quand même la ligne
      }
    }

    const { error } = await client.from('spots').delete().eq('id', id);
    if (error) {
      return { ok: false, error: 'Suppression impossible.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Suppression impossible.' };
  }
}

export async function fetchSpotMediaSignedAssets(
  spot: import('../types').SpotRecord
): Promise<{
  voixUrl?: string;
  musiqueUrlA?: string;
  musiqueUrlB?: string;
  musiqueDurationS?: number;
  videoUrl?: string;
  videoClips?: import('../types').SpotVideoClip[];
  effetsAssets?: import('../types').SpotEffectAsset[];
  hasMissingEffect?: boolean;
  error?: string;
}> {
  const client = getSupabase();
  if (!client) {
    return { error: 'Service non connecté. Merci de te connecter.' };
  }

  try {
    const { urlSon } = await import('../spot/sons.js');
    const { EFFETS } = await import('../spot/effets.js');
    const mediaIds = [spot.voix_media_id];
    if (spot.musique_media_id) {
      mediaIds.push(spot.musique_media_id);
    }
    if (spot.type === 'video' && spot.video_media_id) {
      mediaIds.push(spot.video_media_id);
    }
    const sceneClipConfigs =
      spot.type === 'video' && Array.isArray(spot.config?.scene_clips)
        ? spot.config.scene_clips
        : [];
    sceneClipConfigs.forEach((sc) => {
      if (sc?.media_id && !mediaIds.includes(sc.media_id)) {
        mediaIds.push(sc.media_id);
      }
    });

    const { data, error } = await client
      .from('medias')
      .select('id,type,statut,fichier,options')
      .in('id', mediaIds);

    if (error) {
      return { error: error.message || 'Impossible de retrouver les fichiers du spot.' };
    }

    const rows = Array.isArray(data) ? data : [];
    const byId = new Map<string, any>(rows.map((r: any) => [r.id, r]));

    const resolveSigned = async (mediaId: string): Promise<{ u1?: string; u2?: string }> => {
      const row = byId.get(mediaId);
      const fichier1 = row?.fichier || row?.options?.fichier;
      const fichier2 = row?.options?.fichier_2;

      let u1: string | undefined;
      let u2: string | undefined;

      if (fichier1) {
        const res1 = await createMediaSignedUrl(String(fichier1));
        u1 = res1.signedUrl;
      }
      if (fichier2) {
        const res2 = await createMediaSignedUrl(String(fichier2));
        u2 = res2.signedUrl;
      }

      if (!u1) {
        const statusRes = await fetchMediaStatus(mediaId).catch(() => null);
        if (statusRes?.url) u1 = statusRes.url;
        if (!u2 && statusRes?.url_2) u2 = statusRes.url_2;
      }

      return { u1, u2 };
    };

    const sonIdsToFetch: string[] = [];
    if (spot.musique_son_id) {
      sonIdsToFetch.push(spot.musique_son_id);
    }
    const configEffects = Array.isArray(spot.config?.effets) ? spot.config.effets : [];
    configEffects.forEach((ef) => {
      if (ef?.son_id && !sonIdsToFetch.includes(ef.son_id)) {
        sonIdsToFetch.push(ef.son_id);
      }
    });

    const sonsMap = new Map<string, any>();
    if (sonIdsToFetch.length > 0) {
      const { data: sonsRows } = await client
        .from('sons_utilisateur')
        .select('id,nom,chemin,duree_s,genre')
        .in('id', sonIdsToFetch);
      if (Array.isArray(sonsRows)) {
        sonsRows.forEach((row: any) => sonsMap.set(row.id, row));
      }
    }

    const resolveCustomMusic = async (): Promise<{ u1?: string; dureeS?: number }> => {
      if (!spot.musique_son_id) return {};
      const sonRow = sonsMap.get(spot.musique_son_id);
      if (!sonRow?.chemin) return {};
      const signed = await urlSon(client, sonRow.chemin);
      return {
        u1: signed.url || undefined,
        dureeS: typeof sonRow.duree_s === 'number' ? sonRow.duree_s : undefined
      };
    };

    const [voixRes, musiqueAiRes, customMusicRes, videoRes, ...sceneVideoResList] =
      await Promise.all([
        resolveSigned(spot.voix_media_id),
        spot.musique_media_id
          ? resolveSigned(spot.musique_media_id)
          : Promise.resolve({ u1: undefined, u2: undefined }),
        spot.musique_son_id
          ? resolveCustomMusic()
          : Promise.resolve({ u1: undefined, dureeS: undefined }),
        spot.type === 'video' && spot.video_media_id
          ? resolveSigned(spot.video_media_id)
          : Promise.resolve({ u1: undefined }),
        ...sceneClipConfigs.map((sc) => resolveSigned(sc.media_id))
      ]);

    if (!voixRes.u1) {
      return { error: 'Les médias de ce spot ont expiré, refais-le depuis le début' };
    }

    const finalMusiqueA = spot.musique_son_id ? customMusicRes.u1 : musiqueAiRes.u1;
    const finalMusiqueB = spot.musique_son_id ? undefined : musiqueAiRes.u2;

    if (!finalMusiqueA) {
      return {
        error: 'Les médias de ce spot ont expiré, refais-le depuis le début'
      };
    }

    let resolvedVideoClips: import('../types').SpotVideoClip[] | undefined;
    if (spot.type === 'video' && sceneClipConfigs.length > 0) {
      const clips: import('../types').SpotVideoClip[] = [];
      for (let i = 0; i < sceneClipConfigs.length; i++) {
        const signedUrl = sceneVideoResList[i]?.u1;
        if (!signedUrl) {
          return { error: 'Les médias de ce spot ont expiré, refais-le depuis le début' };
        }
        clips.push({
          url: signedUrl,
          duree_voix_s: Number(sceneClipConfigs[i].duree_voix_s) || 5,
          duree_clip_s: Number(sceneClipConfigs[i].duree_clip_s) || 5,
          label: `Scène ${i + 1}`
        });
      }
      resolvedVideoClips = clips;
    }

    if (spot.type === 'video' && !videoRes.u1 && (!resolvedVideoClips || resolvedVideoClips.length === 0)) {
      return { error: 'Les médias de ce spot ont expiré, refais-le depuis le début' };
    }

    let hasMissingEffect = false;
    const effetsAssets: import('../types').SpotEffectAsset[] = [];

    const builtinEffects = Array.isArray(spot.config?.effets_integres)
      ? spot.config.effets_integres
      : [];
    builtinEffects.forEach((ef, idx) => {
      const meta = EFFETS.find((x) => x.id === ef.effet_id);
      if (!meta) return;
      effetsAssets.push({
        id: `builtin-${ef.effet_id}-${idx}`,
        son_id: `builtin:${ef.effet_id}`,
        effet_id: ef.effet_id,
        nom: meta.nom,
        url: '',
        debut_s: ef.debut_s,
        apres_voix: ef.debut_s === 'apres_voix',
        niveau: typeof ef.niveau === 'number' ? ef.niveau : 1.2
      });
    });

    if (configEffects.length > 0) {
      const signedEffects = await Promise.all(
        configEffects.map(async (ef, idx) => {
          const sonRow = ef?.son_id ? sonsMap.get(ef.son_id) : null;
          if (!sonRow?.chemin) {
            return null;
          }
          const signed = await urlSon(client, sonRow.chemin);
          if (!signed.url) {
            return null;
          }
          return {
            id: `${ef.son_id}-${idx}`,
            son_id: ef.son_id,
            nom: String(sonRow.nom || 'Effet sonore'),
            url: signed.url,
            debut_s: ef.debut_s,
            apres_voix: ef.debut_s === 'apres_voix',
            niveau: typeof ef.niveau === 'number' ? ef.niveau : 1
          } as import('../types').SpotEffectAsset;
        })
      );

      for (const item of signedEffects) {
        if (item) {
          effetsAssets.push(item);
        } else {
          hasMissingEffect = true;
        }
      }
    }

    return {
      voixUrl: voixRes.u1,
      musiqueUrlA: finalMusiqueA,
      musiqueUrlB: finalMusiqueB,
      musiqueDurationS: customMusicRes.dureeS,
      videoUrl: videoRes.u1 || resolvedVideoClips?.[0]?.url,
      videoClips: resolvedVideoClips,
      effetsAssets: effetsAssets.slice(0, 8),
      hasMissingEffect
    };
  } catch (err: any) {
    return {
      error: err?.message || 'Impossible de préparer les fichiers du spot.'
    };
  }
}

// ============================================================================
// NOUVEL ÉCRAN D'ACCUEIL « APPLI MOBILE » + SUIVI DE CONSOMMATION
// ============================================================================

const PACK_PRICES_SESSION_KEY = 'visorax_pack_prices_fcfa_v2';
const PACK_BONUSES_SESSION_KEY = 'visorax_pack_bonuses_v1';
let inMemoryPackPrices: Record<number, number> = {};
let inMemoryPackBonuses: Record<number, number> = {};

function isAuthSessionError(err: any): boolean {
  if (!err) return false;
  const status = err.status || err.code;
  const msg = String(err.message || err).toLowerCase();
  return (
    status === 401 ||
    status === 'PGRST301' ||
    msg.includes('jwt') ||
    msg.includes('expired') ||
    msg.includes('not authenticated') ||
    msg.includes('invalid token')
  );
}

/**
 * Lit strictement le solde depuis Supabase via rpc('mes_credits').
 * Ne renvoie jamais de valeur inventée ou mise en cache en cas d'échec.
 */
export async function fetchStrictUserCredits(): Promise<{
  credits: number | null;
  error: string | null;
  sessionExpired?: boolean;
}> {
  const client = getSupabase();
  if (!client) {
    return { credits: null, error: 'Service indisponible.' };
  }

  try {
    const { data, error } = await client.rpc('mes_credits');
    if (error) {
      return {
        credits: null,
        error: 'Impossible de mettre à jour le solde.',
        sessionExpired: isAuthSessionError(error)
      };
    }
    if (typeof data === 'number' && Number.isFinite(data)) {
      return { credits: Math.max(0, data), error: null };
    }
    return { credits: null, error: 'Solde indisponible.' };
  } catch (err: any) {
    return {
      credits: null,
      error: 'Impossible de mettre à jour le solde.',
      sessionExpired: isAuthSessionError(err)
    };
  }
}

/**
 * Lit le solde et les dates d'expiration de l'utilisateur connecté :
 * supabase.from('credits').select('solde, solde_essai, expire_le, essai_expire_le').single()
 * Repli propre sur rpc('mes_credits') si la migration d'expiration n'est pas encore déployée.
 */
export async function fetchCreditsAccountInfo(userId: string): Promise<{
  info: import('../types').CreditsAccountInfo | null;
  error: string | null;
  sessionExpired?: boolean;
}> {
  const client = getSupabase();
  if (!client || !userId) {
    return { info: null, error: 'Service indisponible.' };
  }

  try {
    const { data, error } = await client
      .from('credits')
      .select('solde, solde_essai, expire_le, essai_expire_le')
      .eq('user_id', userId)
      .single();

    if (!error && data && typeof (data as any).solde === 'number') {
      const row = data as any;
      return {
        info: {
          solde: Math.max(0, Number(row.solde) || 0),
          solde_essai: Math.max(0, Number(row.solde_essai) || 0),
          expire_le: typeof row.expire_le === 'string' && row.expire_le ? row.expire_le : null,
          essai_expire_le:
            typeof row.essai_expire_le === 'string' && row.essai_expire_le
              ? row.essai_expire_le
              : null
        },
        error: null
      };
    }

    if (error && isAuthSessionError(error)) {
      return { info: null, error: 'Session expirée.', sessionExpired: true };
    }
  } catch (err: any) {
    if (isAuthSessionError(err)) {
      return { info: null, error: 'Session expirée.', sessionExpired: true };
    }
  }

  // Repli si colonnes absentes avant migration ou ligne créée via RPC
  const strict = await fetchStrictUserCredits();
  if (strict.credits !== null) {
    return {
      info: {
        solde: strict.credits,
        solde_essai: 0,
        expire_le: null,
        essai_expire_le: null
      },
      error: null,
      sessionExpired: strict.sessionExpired
    };
  }

  return {
    info: null,
    error: strict.error || 'Solde indisponible.',
    sessionExpired: strict.sessionExpired
  };
}

/**
 * Récupère les prix exacts en FCFA côté serveur via rpc('prix_credits_fcfa', { p_credits })
 * en parallèle et avec mise en cache par session. Aucune valeur n'est inventée si un appel échoue.
 */
export async function fetchPackPricesFcfa(
  packs: readonly number[]
): Promise<Record<number, number | null>> {
  const result: Record<number, number | null> = {};

  if (Object.keys(inMemoryPackPrices).length === 0 && typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(PACK_PRICES_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            const numK = Number(k);
            if (Number.isFinite(numK) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
              inMemoryPackPrices[numK] = v;
            }
          }
        }
      }
    } catch {
      // ignore sessionStorage error
    }
  }

  const missingPacks: number[] = [];
  for (const c of packs) {
    if (typeof inMemoryPackPrices[c] === 'number' && inMemoryPackPrices[c] > 0) {
      result[c] = inMemoryPackPrices[c];
    } else {
      result[c] = null;
      missingPacks.push(c);
    }
  }

  if (missingPacks.length === 0) {
    return result;
  }

  const client = getSupabase();
  if (!client) {
    return result;
  }

  const settled = await Promise.allSettled(
    missingPacks.map(async (c) => {
      const { data, error } = await client.rpc('prix_credits_fcfa', { p_credits: c });
      if (error || typeof data !== 'number' || !Number.isFinite(data) || data <= 0) {
        return { c, price: null };
      }
      return { c, price: data };
    })
  );

  let updatedCache = false;
  for (const item of settled) {
    if (item.status === 'fulfilled') {
      const { c, price } = item.value;
      result[c] = price;
      if (typeof price === 'number' && price > 0) {
        inMemoryPackPrices[c] = price;
        updatedCache = true;
      }
    }
  }

  if (updatedCache && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(PACK_PRICES_SESSION_KEY, JSON.stringify(inMemoryPackPrices));
    } catch {
      // ignore quota
    }
  }

  return result;
}

/**
 * Récupère les bonus de packs côté serveur via rpc('bonus_credits_pack', { p_credits })
 * en parallèle et avec mise en cache. Ne calcule jamais de bonus en local.
 */
export async function fetchPackBonuses(
  packs: readonly number[]
): Promise<Record<number, number | null>> {
  const result: Record<number, number | null> = {};

  if (Object.keys(inMemoryPackBonuses).length === 0 && typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(PACK_BONUSES_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            const numK = Number(k);
            if (Number.isFinite(numK) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
              inMemoryPackBonuses[numK] = Math.trunc(v);
            }
          }
        }
      }
    } catch {
      // ignore sessionStorage error
    }
  }

  const missingPacks: number[] = [];
  for (const c of packs) {
    if (typeof inMemoryPackBonuses[c] === 'number' && inMemoryPackBonuses[c] >= 0) {
      result[c] = inMemoryPackBonuses[c];
    } else {
      result[c] = null;
      missingPacks.push(c);
    }
  }

  if (missingPacks.length === 0) {
    return result;
  }

  const client = getSupabase();
  if (!client) {
    return result;
  }

  const settled = await Promise.allSettled(
    missingPacks.map(async (c) => {
      const { data, error } = await client.rpc('bonus_credits_pack', { p_credits: c });
      if (error || typeof data !== 'number' || !Number.isFinite(data) || data < 0) {
        return { c, bonus: null };
      }
      return { c, bonus: Math.trunc(data) };
    })
  );

  let updatedCache = false;
  for (const item of settled) {
    if (item.status === 'fulfilled') {
      const { c, bonus } = item.value;
      result[c] = bonus;
      if (typeof bonus === 'number' && bonus >= 0) {
        inMemoryPackBonuses[c] = bonus;
        updatedCache = true;
      }
    }
  }

  if (updatedCache && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(PACK_BONUSES_SESSION_KEY, JSON.stringify(inMemoryPackBonuses));
    } catch {
      // ignore quota
    }
  }

  return result;
}

export interface HomeDashboardDataResult {
  credits: number | null;
  creditsInfo: import('../types').CreditsAccountInfo | null;
  creditsError: string | null;
  sessionExpired: boolean;
  consumption: import('../types').ConsumptionBreakdown30d | null;
  consumptionError: boolean;
  recentCreations: import('../types').RecentCreationItem[];
  recentError: boolean;
  notifications: import('../types').DashboardNotificationItem[];
  commandes: import('./paiementService').CommandeCredit[];
  lastUpdatedAt: number;
}

/**
 * Charge en parallèle toutes les données de l'écran d'accueil Visorax.
 * Strictement lu avec les droits RLS du compte connecté.
 */
export async function fetchHomeDashboardData(userId: string): Promise<HomeDashboardDataResult> {
  const client = getSupabase();
  if (!client || !userId) {
    return {
      credits: null,
      creditsInfo: null,
      creditsError: 'Connexion requise.',
      sessionExpired: false,
      consumption: null,
      consumptionError: true,
      recentCreations: [],
      recentError: true,
      notifications: [],
      commandes: [],
      lastUpdatedAt: Date.now()
    };
  }

  const {
    computeConsumption30Days,
    buildDashboardNotifications,
    buildRecentCreationsList
  } = await import('./homeStats');

  const cutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [creditsRes, txRes, mediasRes, spotsRes, imagesRes, commandesRes, mesDocsRes, docsRes] = await Promise.allSettled([
    fetchCreditsAccountInfo(userId),
    client
      .from('credit_transactions')
      .select('delta, motif, created_at')
      .eq('user_id', userId)
      .gte('created_at', cutoffIso)
      .order('created_at', { ascending: false })
      .limit(1000),
    client
      .from('medias')
      .select('id, type, statut, prompt, options, cout, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(15),
    client
      .from('spots')
      .select(
        'id, user_id, type, titre, script, voix_media_id, musique_media_id, musique_son_id, video_media_id, config, fichier_chemin, fichier_taille_octets, format, created_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(6),
    client
      .from('images')
      .select('id, mode, prompt, modele, resolution, cout, statut, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(6),
    client
      .from('commandes_credits')
      .select('id, user_id, credits, montant_fcfa, statut, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10),
    client
      .from('mes_documents')
      .select('id, type, nom, created_at, updated_at, modele_id')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(6),
    client
      .from('documents')
      .select('id, nom_fichier, statut, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(6)
  ]);

  let credits: number | null = null;
  let creditsInfo: import('../types').CreditsAccountInfo | null = null;
  let creditsError: string | null = null;
  let sessionExpired = false;

  if (creditsRes.status === 'fulfilled') {
    creditsInfo = creditsRes.value.info;
    credits = creditsInfo ? creditsInfo.solde : null;
    creditsError = creditsRes.value.error;
    sessionExpired = Boolean(creditsRes.value.sessionExpired);
  } else {
    creditsError = 'Impossible de mettre à jour le solde.';
  }

  let rawTransactions: Array<{ delta: number; motif: string; created_at: string }> = [];
  let consumptionError = false;
  let hasAnyTransactions = false;

  if (txRes.status === 'fulfilled' && !txRes.value.error && Array.isArray(txRes.value.data)) {
    rawTransactions = txRes.value.data as Array<{ delta: number; motif: string; created_at: string }>;
    if (rawTransactions.length > 0) {
      hasAnyTransactions = true;
    } else {
      try {
        const { data: anyRow } = await client
          .from('credit_transactions')
          .select('id')
          .eq('user_id', userId)
          .limit(1);
        hasAnyTransactions = Array.isArray(anyRow) && anyRow.length > 0;
      } catch {
        hasAnyTransactions = false;
      }
    }
  } else {
    consumptionError = true;
    if (txRes.status === 'fulfilled' && isAuthSessionError(txRes.value.error)) {
      sessionExpired = true;
    }
  }

  const consumptionCalc = computeConsumption30Days(rawTransactions);
  const consumption: import('../types').ConsumptionBreakdown30d | null = consumptionError
    ? null
    : {
        ...consumptionCalc,
        hasAnyTransactions
      };

  const mediasList =
    mediasRes.status === 'fulfilled' && !mediasRes.value.error && Array.isArray(mediasRes.value.data)
      ? (mediasRes.value.data as any[])
      : [];
  const spotsList =
    spotsRes.status === 'fulfilled' && !spotsRes.value.error && Array.isArray(spotsRes.value.data)
      ? (spotsRes.value.data as import('../types').SpotRecord[])
      : [];
  const imagesList =
    imagesRes.status === 'fulfilled' && !imagesRes.value.error && Array.isArray(imagesRes.value.data)
      ? (imagesRes.value.data as any[])
      : [];
  const commandesList =
    commandesRes.status === 'fulfilled' &&
    !commandesRes.value.error &&
    Array.isArray(commandesRes.value.data)
      ? (commandesRes.value.data as import('./paiementService').CommandeCredit[])
      : [];
  const mesDocsList =
    mesDocsRes.status === 'fulfilled' && !mesDocsRes.value.error && Array.isArray(mesDocsRes.value.data)
      ? (mesDocsRes.value.data as import('../types').MesDocumentSummary[])
      : [];
  const docsList =
    docsRes.status === 'fulfilled' && !docsRes.value.error && Array.isArray(docsRes.value.data)
      ? (docsRes.value.data as import('../types').DocumentSummary[])
      : [];

  const recentError =
    (mediasRes.status === 'rejected' || Boolean(mediasRes.value?.error)) &&
    (spotsRes.status === 'rejected' || Boolean(spotsRes.value?.error)) &&
    (imagesRes.status === 'rejected' || Boolean(imagesRes.value?.error)) &&
    (mesDocsRes.status === 'rejected' || Boolean(mesDocsRes.value?.error)) &&
    (docsRes.status === 'rejected' || Boolean(docsRes.value?.error));

  const recentCreations = buildRecentCreationsList({
    spots: spotsList,
    medias: mediasList,
    images: imagesList,
    mesDocuments: mesDocsList,
    documents: docsList
  });

  const notifications = buildDashboardNotifications({
    solde: credits,
    medias: mediasList,
    transactions: rawTransactions
  });

  return {
    credits,
    creditsInfo,
    creditsError,
    sessionExpired,
    consumption,
    consumptionError,
    recentCreations,
    recentError,
    notifications,
    commandes: commandesList,
    lastUpdatedAt: Date.now()
  };
}

/**
 * Interroge Supabase pour vérifier si l'utilisateur a débloqué les devis et factures.
 * Aucun cache local : la réponse serveur fait toujours foi.
 */
export async function fetchDevisFacturesAccess(): Promise<{
  info: DevisFacturesAccessInfo | null;
  error: string | null;
  sessionExpired?: boolean;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { info: null, error: 'Hors ligne' };
  }

  const client = getSupabase();
  if (!client) {
    return { info: null, error: 'Service indisponible' };
  }

  try {
    const { data, error } = await client.rpc('mon_acces_devis_factures');
    if (error) {
      if (isAuthSessionError(error)) {
        return { info: null, error: 'Session expirée', sessionExpired: true };
      }
      return { info: null, error: error.message || 'Vérification impossible' };
    }

    const parsed = parseDevisFacturesAccessPayload(data);
    if (!parsed) {
      return { info: null, error: 'Réponse invalide' };
    }

    return { info: parsed, error: null };
  } catch (err: any) {
    if (isAuthSessionError(err)) {
      return { info: null, error: 'Session expirée', sessionExpired: true };
    }
    return { info: null, error: err?.message || 'Vérification impossible' };
  }
}










