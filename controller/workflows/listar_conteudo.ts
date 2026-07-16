import { defineWorkflow } from "../../../src/types";
import type { CurrentSessionApi } from "../../session/helpers/current";
import type { NodesApi, DrupalNode } from "../helpers/nodes";
import { resolveDbEnv } from "../helpers/client";

export default defineWorkflow({
  id: "database_access.listar",
  description: "Lista conteudo de um bundle usando os helpers do database-access",
  initial: "start",
  final: "done",
  failedState: "failed",
  errorTransition: "fail",
  transitions: [
    { name: "loadSession", from: "start", to: "authenticated" },
    { name: "fetchContent", from: "authenticated", to: "content_loaded" },
    { name: "render", from: "content_loaded", to: "done" },
    { name: "fail", from: "*", to: "failed" },
  ],
  steps: {
    async loadSession(context) {
      // Rota protegida pelo guard; aqui so recuperamos o JWT do usuario —
      // o acesso ao Model acontece com a identidade dele.
      const current = context.helpers.session.current as unknown as CurrentSessionApi;
      const { token, username } = await current.requireModelToken(context.env, context.headers.cookie);
      context.state.drupalToken = token;
      context.state.sessionUser = username;
    },

    async fetchContent(context) {
      const config = resolveDbEnv(context.env);
      const nodes = context.helpers.database_access.nodes as unknown as NodesApi;
      const bundle = String(context.query.bundle ?? config.defaultBundle);
      const token = String(context.state.drupalToken);

      const result = await nodes.listNodes(context.env, token, bundle);
      if (result.status === 401) {
        throw new Error("Token da sessao expirado ou invalido no Yamato Database Runtime; refaca o login");
      }
      if (!result.ok || !result.data) {
        throw new Error(`Listagem de "${bundle}" falhou: ${result.error} (HTTP ${result.status})`);
      }

      context.state.bundle = bundle;
      context.state.nodes = result.data;
    },

    async render(context) {
      const config = resolveDbEnv(context.env);
      const nodesApi = context.helpers.database_access.nodes as unknown as NodesApi;
      const bundle = String(context.state.bundle);
      const nodes = (context.state.nodes as DrupalNode[]) ?? [];
      const wantsHtml = context.route?.response?.contentType === "text/html";

      const items = nodes.map((node) => ({
        id: node.id,
        title: node.title,
        status: node.status,
        status_label: node.status === 1 ? "publicado" : "rascunho",
        created: node.created,
        changed: node.changed,
        body: nodesApi.fieldValue(node, "body"),
      }));

      if (!wantsHtml) {
        context.output.bundle = bundle;
        context.output.total = items.length;
        context.output.items = items;
        return;
      }

      // View: Yamato Template Wizard renderiza (POST /render)
      const response = await fetch(`${config.templateUrl}/render`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          route: config.templateRoute,
          data: {
            bundle,
            total: items.length,
            has_items: items.length > 0,
            items,
          },
        }),
      });
      if (!response.ok) {
        throw new Error(`Yamato Template Wizard /render falhou: HTTP ${response.status} (${await response.text()})`);
      }

      context.output.html = await response.text();
    },
  },
});
