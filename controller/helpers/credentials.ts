// Autenticacao de credenciais no Yamato Database Runtime (POST /login).
// Unico ponto da stack que troca usuario/senha por JWT do Model — o modulo
// login (e qualquer outro fluxo de autenticacao) consome daqui.
//
//   import type { CredentialsApi } from "../../database-access/helpers/credentials";
//   const credentials = context.helpers.database_access.credentials as unknown as CredentialsApi;
//   const result = await credentials.login(context.env, { username, password });
//   if (result.ok && result.data) { result.data.token ... }
import type { DbResponse } from "./client";
import { dbRequest } from "./client";

export interface LoginResult {
  token: string;
  uid: number;
  username: string;
  expires_in: number;
}

export interface CredentialsApi {
  login(
    env: Record<string, unknown>,
    credentials: { username: string; password: string }
  ): Promise<DbResponse<LoginResult>>;
}

export function login(
  env: Record<string, unknown>,
  credentials: { username: string; password: string }
): Promise<DbResponse<LoginResult>> {
  // sem token: rota publica do Model
  return dbRequest<LoginResult>(env, "", "POST", "/login", {
    username: credentials.username,
    password: credentials.password,
  });
}
