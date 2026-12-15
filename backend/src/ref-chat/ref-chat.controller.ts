import { All, Controller, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AccessService } from "../access/access.service";
import { verifyCsrf, verifySameOrigin } from "../common/csrf";
import { forbidden, jsonResponse, methodNotAllowed, send } from "../common/http/response";
import { RefChatService } from "./ref-chat.service";

@Controller("api/chat/ref")
export class RefChatController {
  constructor(
    private readonly access: AccessService,
    private readonly chat: RefChatService,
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

  @All("gifs")
  async gifs(@Req() req: Request, @Res() res: Response): Promise<void> {
    const m = req.method.toUpperCase();
    if (m !== "GET" && m !== "HEAD") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    const result = await this.chat.handleGetGifs(req);
    send(res, m === "HEAD" ? { ...result, body: null } : result);
  }

  @All("stickers")
  async stickers(@Req() req: Request, @Res() res: Response): Promise<void> {
    const m = req.method.toUpperCase();
    if (m !== "GET" && m !== "HEAD") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    const result = await this.chat.handleGetStickers(req);
    send(res, m === "HEAD" ? { ...result, body: null } : result);
  }

  @All("media")
  async uploadMedia(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (req.method.toUpperCase() !== "POST") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    send(res, await this.chat.handleUploadMedia(req));
  }

  @All("media/:mediaId")
  async getMedia(
    @Param("mediaId") mediaId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const m = req.method.toUpperCase();
    if (m !== "GET" && m !== "HEAD") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    send(res, await this.chat.handleGetMedia(mediaId, m));
  }

  @All("pack/:pack/:file")
  async getStickerPackAsset(
    @Param("pack") pack: string,
    @Param("file") file: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const m = req.method.toUpperCase();
    if (m !== "GET" && m !== "HEAD") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    send(res, this.chat.handleGetStickerPackAsset(pack, file, m));
  }

  @All(":id/reactions")
  async toggleReaction(
    @Param("id") id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (req.method.toUpperCase() !== "POST") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    send(res, await this.chat.handleToggleReaction(req, id));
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
