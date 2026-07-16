import { defineWorkflow } from "../../../src/types";
import type { CurrentSessionApi } from "../../session/helpers/current";
import type { AccessApi } from "../helpers/access";
import { resolveDbEnv } from "../helpers/client";

export default defineWorkflow({
  id: "database_access.meu_acesso",
  description: "Roles e permissoes por bundle do usuario logado",
  initial: "start",
  final: "done",
  failedState: "failed",
  errorTransition: "fail",
  transitions: [
    { name: "inspect", from: "start", to: "done" },
    { name: "fail", from: "*", to: "failed" },
  ],
  steps: {
    async inspect(context) {
      const current = context.helpers.session.current as unknown as CurrentSessionApi;
      const access = context.helpers.database_access.access as unknown as AccessApi;
      const config = resolveDbEnv(context.env);

      const { token } = await current.requireModelToken(context.env, context.headers.cookie);
      const userAccess = await access.getUserAccess(context.env, token);
      if (!userAccess) {
        throw new Error("Token da sessao invalido no Yamato Database Runtime; refaca o login");
      }

      const bundle = String(context.query.bundle ?? config.defaultBundle);
      context.output.uid = userAccess.uid;
      context.output.username = userAccess.username;
      context.output.roles = userAccess.roles;
      context.output.permissions = userAccess.permissions;
      context.output.bundle = bundle;
      context.output.can = {
        view: access.hasPermission(userAccess, access.contentPermission("view", bundle)),
        create: access.hasPermission(userAccess, access.contentPermission("create", bundle)),
        modify: access.hasPermission(userAccess, access.contentPermission("modify", bundle)),
        delete: access.hasPermission(userAccess, access.contentPermission("delete", bundle)),
      };
    },
  },
});
