import { All, Controller, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { normalizedPath } from "../common/http/request";
import { methodNotAllowed, notFound, send } from "../common/http/response";
import { BlogService } from "./blog.service";

@Controller(["api/blog", "api/news"])
export class BlogController {
  constructor(private readonly blog: BlogService) {}

  @All()
  async list(@Req() req: Request, @Res() res: Response): Promise<void> {
    const m = req.method.toUpperCase();
    if (m !== "GET" && m !== "HEAD") {
      send(res, methodNotAllowed(req.method));
      return;
    }
    const result = await this.blog.handlePublicBlog();
    send(res, m === "HEAD" ? { ...result, body: null } : result);
  }

  @All("*path")
  async sub(@Req() req: Request, @Res() res: Response): Promise<void> {
    const clean = normalizedPath(req).replace(/\\/g, "/").replace(/\/{2,}/g, "/");
    const rel = clean.replace(/^\/api\/(?:blog|news)\/?/i, "");
    const segs = rel ? rel.split("/").filter(Boolean) : [];
    if (segs.length === 2 && segs[0] === "media") {
      const m = req.method.toUpperCase();
      if (m !== "GET" && m !== "HEAD") {
        send(res, methodNotAllowed(req.method));
        return;
      }
      send(res, await this.blog.handlePublicMedia(segs[1], m));
      return;
    }
    send(res, notFound());
  }
}
