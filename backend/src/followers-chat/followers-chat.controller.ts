import { All, Controller, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AccessService } from "../access/access.service";
import { verifyCsrf, verifySameOrigin } from "../common/csrf";
import { forbidden, jsonResponse, methodNotAllowed, send } from "../common/http/response";
import { FollowersChatService } from "./followers-chat.service";

@Controller("api/chat/followers")
export class FollowersChatController {
  constructor(
    private readonly access: AccessService,
    private readonly chat: FollowersChatService,
  ) {}

  @All()
  async root(@Req() req: Request, @Res() res: Response): Promise<void> {
    const m = req.method.toUpperCase();
    if (m === "GET" || m === "HEAD") {
      const result = await this.chat.handleGetChat(req);
      send(res, m === "HEAD" ? { ...result, body: null } : result);
      return;
    }
    if (m === "POST") {
      send(res, await this.chat.handlePostMessage(req));
      return;
    }
    send(res, methodNotAllowed(req.method));
  }

  @All(":id")
  async byId(
    @Param("id") id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const m = req.method.toUpperCase();
    if (m !== "DELETE" && m !== "PATCH") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    const gate = await this.access.requireAnyPermission(req, ["chat_moderate", "chat_studio"]);
    if (!gate.ok) {
      send(res, jsonResponse({ error: gate.error }, gate.status));
      return;
    }
    const csrf = verifyCsrf(req);
    if (!csrf.ok) {
      send(res, forbidden(csrf.error));
      return;
    }
    if (!verifySameOrigin(req)) {
      send(res, forbidden("origin"));
      return;
    }
    if (m === "PATCH") {
      send(res, await this.chat.handlePublicModerateUpdate(req, id, gate.actor));
      return;
    }
    send(res, await this.chat.handlePublicAdminDelete(id, gate.actor));
  }
}
