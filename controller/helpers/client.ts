// Cliente HTTP base para o DrupalPascal (Model). Todos os acessos ao banco
// passam por aqui — os demais helpers deste modulo (nodes, access) e
// qualquer modulo consumidor usam este request em vez de fetch direto.
function asObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export interface DbEnv {
  baseUrl: string;
  defaultBundle: string;
  templateWizardUrl: string;
  templateRoute: string;
}

export interface DbResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string;
}

export function resolveDbEnv(env: Record<string, unknown>): DbEnv {
  const config = asObject(env.databaseAccess);
  return {
    baseUrl: String(config.baseUrl ?? "") || process.env.DRUPALPASCAL_URL || "http://127.0.0.1:8080",
    defaultBundle: String(config.defaultBundle ?? "article"),
    templateWizardUrl:
      String(config.templateWizardUrl ?? "") || process.env.TEMPLATEWIZARD_URL || "http://127.0.0.1:8080",
    templateRoute: String(config.templateRoute ?? "/drupal-content/lista"),
  };
}

// Request autenticado com o JWT do usuario (vindo da sessao). Nunca lanca
// por status HTTP: devolve {ok, status, data, error} para o chamador decidir.
export async function dbRequest<T = unknown>(
  env: Record<string, unknown>,
  token: string,
  method: string,
  path: string,
  body?: unknown
): Promise<DbResponse<T>> {
  const config = resolveDbEnv(env);

  const response = await fetch(`${config.baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let data: T | null = null;
  let error = "";

  if (text) {
    try {
      const parsed = JSON.parse(text) as T;
      if (response.ok) {
        data = parsed;
      } else {
        const err = asObject(parsed);
        error = String(err.message ?? err.error ?? text);
      }
    } catch {
      if (!response.ok) error = text;
    }
  }
  if (!response.ok && !error) error = `HTTP ${response.status}`;

  return { ok: response.ok, status: response.status, data, error };
}
