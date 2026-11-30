import "dotenv/config";

const secret = process.env.JWT_SECRET;
if (!secret) throw Error("JWT_SECRET ausente");

export const auth = {
  secret,
  expiresIn: process.env.JWT_EXPIRES_IN ?? "1h",
  algorithm: "HS256",
  issuer: "projeto-marcos-av2",
  audience: "painel-web",
};

export const config = {
  port: Number(process.env.PORT ?? 3000),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  cepTimeoutMs: Number(process.env.CEP_TIMEOUT_MS ?? 3000),
  // Os botões de simulação de falha da tela de CEP só existem fora de produção.
  simulacao: process.env.NODE_ENV !== "production",
};
