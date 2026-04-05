import type { Request, Response, NextFunction } from "express";

export function createAuthMiddleware(mcpAuthToken?: string) {
  return function authMiddleware(req: Request, res: Response, next: NextFunction): void {
    // Auth disabled if no token configured
    if (!mcpAuthToken) {
      next();
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Missing Authorization header. Expected: Authorization: Bearer <token>",
      });
      return;
    }

    const [scheme, token] = authHeader.split(" ");
    if (scheme !== "Bearer" || !token) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Invalid Authorization header format. Expected: Bearer <token>",
      });
      return;
    }

    if (token !== mcpAuthToken) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Invalid token",
      });
      return;
    }

    next();
  };
}
