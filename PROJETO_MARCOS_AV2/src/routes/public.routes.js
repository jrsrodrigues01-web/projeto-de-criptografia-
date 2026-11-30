import { Router } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { auth, config } from "../config/auth.js";
import { users, dummyHash } from "../data/users.js";

const router = Router();

router.post("/login", async (req, res) => {
  const { email, senha } = req.body ?? {};
  const user = users.find((u) => u.email === email);
  // Compara sempre, mesmo sem usuário, para não revelar qual credencial falhou.
  const ok =
    typeof senha === "string" &&
    (await bcrypt.compare(senha, user?.passwordHash ?? dummyHash)) &&
    Boolean(user);
  if (!ok) return res.status(401).json({ erro: "Credenciais inválidas" });

  const token = jwt.sign({ nome: user.nome, role: user.role }, auth.secret, {
    algorithm: auth.algorithm,
    subject: String(user.id),
    expiresIn: auth.expiresIn,
    issuer: auth.issuer,
    audience: auth.audience,
  });
  res.json({ token });
});

// Rota pública usada pelo painel para mostrar a configuração de segurança em vigor.
router.get("/saude", (req, res) =>
  res.json({
    status: "ok",
    origensPermitidas: config.allowedOrigins,
    cepTimeoutMs: config.cepTimeoutMs,
    simulacao: config.simulacao,
    jwt: {
      algoritmo: auth.algorithm,
      expiraEm: auth.expiresIn,
      emissor: auth.issuer,
      audiencia: auth.audience,
    },
  })
);

export default router;
