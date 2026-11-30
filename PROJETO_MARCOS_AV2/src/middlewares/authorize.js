// Autenticação confirma quem é (401). Autorização decide o que pode fazer (403).
export const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ erro: "Acesso negado" });
