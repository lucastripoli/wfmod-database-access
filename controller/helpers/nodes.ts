// CRUD de nodes por bundle + utilitarios que entendem o formato de node do
// Yamato Database Runtime. Uso por outros modulos (declare dependencies: [database-access]):
//
//   import type { NodesApi } from "../../database-access/helpers/nodes";
//   const nodes = context.helpers.database_access.nodes as unknown as NodesApi;
//   const lista = await nodes.listNodes(context.env, token, "article");
//   const plano = lista.data!.map(nodes.toPlain);
//
// Formato de node do Yamato Database Runtime:
//   { id, uuid, type, title, author_uid, created, changed, status, language,
//     fields: { <campo>: [valores...] } }   (todo campo e um array — cardinality)
// Escrita: { title, status, fields: { <campo>: <valor> } }
import type { DbResponse } from "./client";
import { dbRequest } from "./client";

export interface DrupalNode {
  id: number;
  uuid: string;
  type: string;
  title: string;
  author_uid: number;
  created: string;
  changed: string;
  status: number;
  language: string;
  fields: Record<string, unknown[]>;
}

export interface NodeInput {
  title: string;
  status?: number;
  fields?: Record<string, unknown>;
}

export interface BundleField {
  name: string;
  type: string;
  label: string;
  required: boolean;
  cardinality: number;
  settings: Record<string, unknown>;
}

export interface BundleSchema {
  machine_name: string;
  label: string;
  description: string;
  fields: BundleField[];
}

export interface NodesApi {
  listNodes(env: Record<string, unknown>, token: string, bundle: string): Promise<DbResponse<DrupalNode[]>>;
  getNode(env: Record<string, unknown>, token: string, bundle: string, id: number | string): Promise<DbResponse<DrupalNode>>;
  createNode(env: Record<string, unknown>, token: string, bundle: string, input: NodeInput): Promise<DbResponse<DrupalNode>>;
  updateNode(
    env: Record<string, unknown>,
    token: string,
    bundle: string,
    id: number | string,
    input: Partial<NodeInput>
  ): Promise<DbResponse<DrupalNode>>;
  deleteNode(env: Record<string, unknown>, token: string, bundle: string, id: number | string): Promise<DbResponse<{ deleted: boolean }>>;
  getBundleSchema(env: Record<string, unknown>, token: string, bundle: string): Promise<DbResponse<BundleSchema>>;
  listBundles(env: Record<string, unknown>, token: string): Promise<DbResponse<BundleSchema[]>>;
  fieldValue(node: DrupalNode, name: string): string;
  fieldValues(node: DrupalNode, name: string): unknown[];
  toPlain(node: DrupalNode): Record<string, unknown>;
}

// --- CRUD ------------------------------------------------------------------

export function listNodes(env: Record<string, unknown>, token: string, bundle: string) {
  return dbRequest<DrupalNode[]>(env, token, "GET", `/api/${encodeURIComponent(bundle)}`);
}

export function getNode(env: Record<string, unknown>, token: string, bundle: string, id: number | string) {
  return dbRequest<DrupalNode>(env, token, "GET", `/api/${encodeURIComponent(bundle)}/${encodeURIComponent(String(id))}`);
}

export function createNode(env: Record<string, unknown>, token: string, bundle: string, input: NodeInput) {
  return dbRequest<DrupalNode>(env, token, "POST", `/api/${encodeURIComponent(bundle)}`, {
    title: input.title,
    status: input.status ?? 1,
    fields: input.fields ?? {},
  });
}

export function updateNode(
  env: Record<string, unknown>,
  token: string,
  bundle: string,
  id: number | string,
  input: Partial<NodeInput>
) {
  return dbRequest<DrupalNode>(
    env,
    token,
    "PATCH",
    `/api/${encodeURIComponent(bundle)}/${encodeURIComponent(String(id))}`,
    input
  );
}

export function deleteNode(env: Record<string, unknown>, token: string, bundle: string, id: number | string) {
  return dbRequest<{ deleted: boolean }>(
    env,
    token,
    "DELETE",
    `/api/${encodeURIComponent(bundle)}/${encodeURIComponent(String(id))}`
  );
}

// --- schema ----------------------------------------------------------------

export function getBundleSchema(env: Record<string, unknown>, token: string, bundle: string) {
  return dbRequest<BundleSchema>(env, token, "GET", `/api/_schema/${encodeURIComponent(bundle)}`);
}

export function listBundles(env: Record<string, unknown>, token: string) {
  return dbRequest<BundleSchema[]>(env, token, "GET", "/api/_schema");
}

// --- formato de node --------------------------------------------------------

// Primeiro valor de um campo, como string ("" se vazio)
export function fieldValue(node: DrupalNode, name: string): string {
  const values = node.fields?.[name];
  return Array.isArray(values) && values.length > 0 ? String(values[0]) : "";
}

// Todos os valores de um campo (cardinality > 1)
export function fieldValues(node: DrupalNode, name: string): unknown[] {
  const values = node.fields?.[name];
  return Array.isArray(values) ? values : [];
}

// Achata o node num objeto simples: campos de cardinality 1 viram valor
// unico; os demais permanecem arrays. Bom para templates.
export function toPlain(node: DrupalNode): Record<string, unknown> {
  const plain: Record<string, unknown> = {
    id: node.id,
    uuid: node.uuid,
    type: node.type,
    title: node.title,
    author_uid: node.author_uid,
    created: node.created,
    changed: node.changed,
    status: node.status,
    published: node.status === 1,
  };
  for (const [name, values] of Object.entries(node.fields ?? {})) {
    plain[name] = Array.isArray(values) && values.length <= 1 ? (values[0] ?? null) : values;
  }
  return plain;
}
