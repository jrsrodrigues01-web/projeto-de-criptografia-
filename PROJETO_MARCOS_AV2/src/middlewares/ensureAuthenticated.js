import jwt from "jsonwebtoken";
import { auth } from "../config/auth.js";

export function ensureAuthenticated(req, res, next) {
  const [scheme, token, extra] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token || extra)
    return res.status(401).json({ erro: "Token ausente ou malformado" });

  try {
    const decoded = jwt.verify(token, auth.secret, {
      algorithms: [auth.algorithm],
      issuer: auth.issuer,
      audience: auth.audience,
    });
    if (typeof decoded !== "object" || !decoded.sub) throw new Error();
    req.user = {
      id: decoded.sub,
      nome: decoded.nome,
      role: decoded.role,
      exp: decoded.exp,
    };
    return next();
  } catch (err) {
    const expirado = err?.name === "TokenExpiredError";
    return res.status(401).json({
      erro: "Token inválido ou expirado",
      motivo: expirado ? "expirado" : "invalido",
    });
  }
}
