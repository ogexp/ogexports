import { Readable } from "node:stream";
import { Router, type IRouter, type Request, type Response } from "express";

const UPSTREAM_ORIGIN = "https://api.ogexports.co";
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const FORWARDED_REQUEST_HEADERS = ["accept", "authorization", "content-type", "if-modified-since", "if-none-match"];
const FORWARDED_RESPONSE_HEADERS = ["cache-control", "content-disposition", "content-type", "etag", "last-modified"];

type RequestWithRawBody = Request & { rawJsonBody?: Buffer };

const router: IRouter = Router();

router.use("/ogexports", async (req: Request, res: Response): Promise<void> => {
  if (process.env.NODE_ENV !== "development") {
    res.status(404).json({ message: "API endpoint not found." });
    return;
  }

  const method = req.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    res.status(405).json({ message: "This request method is not supported." });
    return;
  }

  const target = new URL(req.url, UPSTREAM_ORIGIN);
  if (target.origin !== UPSTREAM_ORIGIN
    || !["/api/", "/storage/", "/uploads/"].some(prefix => target.pathname.startsWith(prefix))) {
    res.status(404).json({ message: "Investor service path not found." });
    return;
  }

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = req.headers[name];
    if (typeof value === "string") headers.set(name, value);
  }

  const options: RequestInit & { duplex?: "half" } = {
    method,
    headers,
    redirect: "manual",
  };

  if (method !== "GET" && method !== "HEAD") {
    const rawJsonBody = (req as RequestWithRawBody).rawJsonBody;
    if (rawJsonBody) {
      options.body = rawJsonBody;
    } else if (req.is("application/x-www-form-urlencoded") && req.body && typeof req.body === "object") {
      options.body = new URLSearchParams(req.body as Record<string, string>).toString();
    } else {
      options.body = Readable.toWeb(req) as unknown as RequestInit["body"];
      options.duplex = "half";
    }
  }

  try {
    const upstream = await fetch(target, options);
    res.status(upstream.status);
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    if (method === "HEAD" || upstream.status === 204 || upstream.status === 304 || !upstream.body) {
      res.end();
      return;
    }
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(502).json({ message: "OG Exports service could not be reached." });
  }
});

export default router;
