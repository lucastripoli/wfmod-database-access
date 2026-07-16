// Roles e permissoes por bundle do Yamato Database Runtime.
//
// O Yamato Database Runtime nomeia permissoes de conteudo assim (uBundleService.pas):
//   "<op> <bundle> content"        ex.: "view article content"
//   "<op> own <bundle> content"    ex.: "modify own article content"
// com op em: view | create | modify | delete (create nao tem variante own).
//
// Uso por outros modulos:
//   import type { AccessApi } from "../../database-access/helpers/access";
//   const access = context.helpers.database_access.access as unknown as AccessApi;
//   if (await access.can(context.env, token, "create", "article")) { ... }
import type { DbResponse } from "./client";
import { dbRequest } from "./client";

export type ContentOperation = "view" | "create" | "modify" | "delete";

export interface UserAccess {
  uid: number;
  username: string;
  roles: string[];
  permissions: string[];
}

export interface AccessApi {
  contentPermission(op: ContentOperation, bundle: string, own?: boolean): string;
  myUser(env: Record<string, unknown>, token: string): Promise<DbResponse<{ uid: number; username: string; roles: string[] }>>;
  getUserAccess(env: Record<string, unknown>, token: string): Promise<UserAccess | null>;
  hasRole(access: UserAccess | null, role: string): boolean;
  hasPermission(access: UserAccess | null, permission: string): boolean;
  can(env: Record<string, unknown>, token: string, op: ContentOperation, bundle: string): Promise<boolean>;
  canOwn(env: Record<string, unknown>, token: string, op: ContentOperation, bundle: string): Promise<boolean>;
}

// Nome canonico da permissao de conteudo por bundle
export function contentPermission(op: ContentOperation, bundle: string, own = false): string {
  return own ? `${op} own ${bundle} content` : `${op} ${bundle} content`;
}

interface MyUserResponse {
  uid: number;
  username: string;
  roles: string[];
  permissions: string[];
}

interface EffectiveResponse {
  uid: number;
  username: string;
  roles: string[];
  direct_permissions: string[];
  role_permissions: string[];
}

export function myUser(env: Record<string, unknown>, token: string) {
  return dbRequest<MyUserResponse>(env, token, "GET", "/my-user");
}

// Identidade + permissoes efetivas (diretas + herdadas das roles) do
// usuario dono do token. null se o token for invalido/expirado.
export async function getUserAccess(env: Record<string, unknown>, token: string): Promise<UserAccess | null> {
  const me = await myUser(env, token);
  if (!me.ok || !me.data) return null;

  const permissions = new Set<string>(me.data.permissions ?? []);
  const effective = await dbRequest<EffectiveResponse>(
    env,
    token,
    "GET",
    `/user/${encodeURIComponent(String(me.data.uid))}/permissions/effective`
  );
  if (effective.ok && effective.data) {
    for (const p of effective.data.direct_permissions ?? []) permissions.add(p);
    for (const p of effective.data.role_permissions ?? []) permissions.add(p);
  }

  return {
    uid: me.data.uid,
    username: me.data.username,
    roles: me.data.roles ?? [],
    permissions: [...permissions],
  };
}

export function hasRole(access: UserAccess | null, role: string): boolean {
  return access !== null && access.roles.includes(role);
}

export function hasPermission(access: UserAccess | null, permission: string): boolean {
  return access !== null && access.permissions.includes(permission);
}

// O usuario do token pode executar op no bundle? (permissao global ou "own")
export async function can(
  env: Record<string, unknown>,
  token: string,
  op: ContentOperation,
  bundle: string
): Promise<boolean> {
  const access = await getUserAccess(env, token);
  return hasPermission(access, contentPermission(op, bundle));
}

export async function canOwn(
  env: Record<string, unknown>,
  token: string,
  op: ContentOperation,
  bundle: string
): Promise<boolean> {
  const access = await getUserAccess(env, token);
  return (
    hasPermission(access, contentPermission(op, bundle)) ||
    hasPermission(access, contentPermission(op, bundle, true))
  );
}
