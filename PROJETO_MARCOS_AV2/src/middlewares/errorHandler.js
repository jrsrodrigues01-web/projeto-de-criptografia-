export const notFound = (req, res) =>
  res.status(404).json({ erro: "Rota não encontrada" });

// Fica por último na cadeia: recebe qualquer erro lançado pelas rotas e middlewares.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err?.type === "entity.parse.failed")
    return res.status(400).json({ erro: "JSON inválido no corpo da requisição" });
  if (err?.status === 403) return res.status(403).json({ erro: err.message });
  console.error(err);
  return res.status(500).json({ erro: "Erro interno" });
};
