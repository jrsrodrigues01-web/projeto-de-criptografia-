import { Router } from "express";
import bcrypt from "bcrypt";
import { authorize } from "../middlewares/authorize.js";
import { users, gerarId, publico } from "../data/users.js";
import {
  consultarCep,
  lerDoCache,
} from "../services/cepService.js";
import { config } from "../config/auth.js";

const router = Router();

// Qualquer usuário autenticado.
router.get("/perfil", (req, res) => {
  const user = users.find((u) => String(u.id) === req.user.id);
  if (!user) return res.status(404).json({ erro: "Usuário não encontrado" });
  res.json({ ...publico(user), exp: req.user.exp });
});

// Exercício da aula 14: sem token 401, token comum 403, token admin 200.
router.get("/admin", authorize("admin"), (req, res) =>
  res.json({
    mensagem: "Área administrativa liberada",
    totalUsuarios: users.length,
    admin: req.user.nome,
  })
);

router.get("/usuarios", authorize("admin"), (req, res) =>
  res.json(users.map(publico))
);

router.post("/usuarios", authorize("admin"), async (req, res) => {
  const { nome, email, senha, role = "user" } = req.body ?? {};
  if (typeof nome !== "string" || nome.trim().length < 2)
    return res.status(400).json({ erro: "Informe o nome" });
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email))
    return res.status(400).json({ erro: "E-mail inválido" });
  if (typeof senha !== "string" || senha.length < 6)
    return res.status(400).json({ erro: "A senha precisa ter 6 caracteres ou mais" });
  if (!["user", "admin"].includes(role))
    return res.status(400).json({ erro: "Papel deve ser user ou admin" });
  if (users.some((u) => u.email === email))
    return res.status(409).json({ erro: "E-mail já cadastrado" });

  const novo = {
    id: gerarId(),
    nome: nome.trim(),
    email,
    passwordHash: await bcrypt.hash(senha, 10),
    role,
  };
  users.push(novo);
  res.status(201).json(publico(novo));
});

router.delete("/usuarios/:id", authorize("admin"), (req, res) => {
  if (req.params.id === req.user.id)
    return res.status(400).json({ erro: "Você não pode excluir a própria conta" });
  const i = users.findIndex((u) => String(u.id) === req.params.id);
  if (i === -1) return res.status(404).json({ erro: "Usuário não encontrado" });
  users.splice(i, 1);
  res.sendStatus(204);
});

// Consulta externa com timeout e fallback em cache (aula 15).
router.get("/cep/:cep", async (req, res) => {
  const { cep } = req.params;
  if (!/^\d{8}$/.test(cep))
    return res.status(400).json({ erro: "CEP inválido: informe 8 dígitos" });

  const simular = config.simulacao ? req.query.simular : undefined;
  try {
    const dados = await consultarCep(cep, { simular });
    return res.status(200).json(dados);
  } catch (err) {
    const emCache = lerDoCache(cep);
    // CEP inexistente é resposta válida do parceiro, não falha: não usa fallback.
    if (emCache && err.status !== 404)
      return res.status(200).json({
        cep,
        fonte: "cache",
        dados: emCache,
        aviso: "Serviço externo indisponível",
      });
    return res
      .status(err.status ?? 502)
      .json({ erro: err.status ? err.message : "Falha externa" });
  }
});

export default router;
