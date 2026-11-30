import express from "express";
import helmet from "helmet";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config/auth.js";
import publicRoutes from "./routes/public.routes.js";
import protectedRoutes from "./routes/protected.routes.js";
import { ensureAuthenticated } from "./middlewares/ensureAuthenticated.js";
import { notFound, errorHandler } from "./middlewares/errorHandler.js";

const app = express();
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

// 1. Headers de segurança e preflight vêm primeiro.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Em HTTP local (localhost), forçar HTTPS quebra o carregamento no Safari.
        upgradeInsecureRequests: null,
      },
    },
    frameguard: { action: "deny" },
  })
);
app.use(
  cors({
    origin: (origin, cb) =>
      !origin || config.allowedOrigins.includes(origin)
        ? cb(null, true)
        : cb(Object.assign(new Error("Origem não permitida por CORS"), { status: 403 })),
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// 2. JSON precede os handlers.
app.use(express.json());

// Interface web (arquivos estáticos).
app.use(express.static(publicDir));

// 3. Rotas públicas, depois a autenticação e as rotas protegidas.
app.use(publicRoutes);
app.use(ensureAuthenticated, protectedRoutes);

// 4. Erros ficam por último.
app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () =>
  console.log(`API e painel em http://localhost:${config.port}`)
);
