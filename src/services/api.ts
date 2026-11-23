export interface ServerConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export async function fetchServerConfig(): Promise<ServerConfig> {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (envUrl && envKey) {
    return {
      supabaseUrl: envUrl,
      supabaseAnonKey: envKey
    };
  }

  // Repli local uniquement si un serveur backend JSON (/api/config) est actif
  try {
    const res = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      return {
        supabaseUrl: (data?.supabaseUrl || envUrl || '').trim(),
        supabaseAnonKey: (data?.supabaseAnonKey || envKey || '').trim()
      };
    }
  } catch {
    // Repli silencieux sur les variables Vite si absentes
  }

  return {
    supabaseUrl: envUrl,
    supabaseAnonKey: envKey
  };
}
