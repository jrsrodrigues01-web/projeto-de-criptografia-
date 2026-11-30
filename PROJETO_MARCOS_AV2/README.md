# Projeto Marcos AV2

API Express.js (ES Modules) com login JWT, autorização por papéis, CORS, Helmet e consulta de CEP com timeout e fallback, mais um painel web que usa todas essas rotas. Baseado nas Aulas 14 e 15 de Desenvolvimento de Sistemas para Web (ADS).

## Estrutura

```
PROJETO_MARCOS_AV2/
├── package.json            original, sem alterações
├── package-lock.json       original, sem alterações
├── .env                    segredo do JWT (já gerado; não versionar)
├── .env.example            modelo do .env
├── .gitignore
├── src/                    back-end
│   ├── server.js           ordem: helmet, cors, json, estáticos, rotas públicas, auth + rotas protegidas, erros
│   ├── config/auth.js      lê o .env e falha se faltar JWT_SECRET
│   ├── data/users.js       usuários simulados (senhas só como hash bcrypt)
│   ├── middlewares/
│   │   ├── ensureAuthenticated.js   401 sem token válido
│   │   ├── authorize.js             403 sem o papel exigido
│   │   └── errorHandler.js          404 e 500 em JSON
│   ├── routes/
│   │   ├── public.routes.js         POST /login, GET /saude
│   │   └── protected.routes.js      /perfil, /admin, /usuarios, /cep/:cep
│   └── services/cepService.js       ViaCEP com AbortController, cache com validade
└── public/                 interface web
    ├── index.html          seu HTML original, só com acréscimos
    ├── app.js
    └── style/style.css
```

## Como rodar

1. Extraia esta pasta por cima da sua pasta do projeto (mantém o seu `node_modules`).
2. Instale os dois pacotes da Aula 15 que faltam no `package.json`:

   ```
   npm i cors helmet
   ```

3. Inicie e abra http://localhost:3000:

   ```
   node src/server.js
   ```

   Para reiniciar sozinho ao salvar: `node --watch src/server.js`.

## Contas de demonstração

| E-mail | Senha | Papel |
| --- | --- | --- |
| admin@exemplo.com | admin123 | admin |
| ana@exemplo.com | ana12345 | user |

## Rotas

| Rota | Acesso | Respostas |
| --- | --- | --- |
| `POST /login` | pública | 200 com token, 401 credenciais inválidas |
| `GET /saude` | pública | configuração de CORS, JWT e timeout |
| `GET /perfil` | qualquer usuário logado | 200, 401 |
| `GET /admin` | admin | 200, 401 sem token, 403 token comum |
| `GET /usuarios`, `POST /usuarios`, `DELETE /usuarios/:id` | admin | 200/201/204, 400, 403, 404, 409 |
| `GET /cep/:cep` | qualquer usuário logado | 200, 400, 404, 502, 504, ou 200 do cache com aviso |

`/cep` fica no roteador protegido, como pede o exercício integrado do slide 44. Fora de produção, `?simular=timeout` e `?simular=falha` provocam as falhas externas para você ver o fallback; a tela de CEP tem um seletor para isso.

## Variáveis do .env

`JWT_SECRET` (obrigatória), `PORT`, `ALLOWED_ORIGINS` (lista separada por vírgula), `CEP_TIMEOUT_MS`, `JWT_EXPIRES_IN` (ex.: `15m` para testar a expiração).
