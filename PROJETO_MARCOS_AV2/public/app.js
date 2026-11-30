// Painel de apresentação de API: login JWT, autorização por papéis, CORS, Helmet,
// consulta externa com timeout/fallback e inspetor de token.

const TOKEN_KEY = "painel.token";
const LOG_KEY = "painel.log";
const LOG_MAX = 100;

const estado = { token: null, claims: null, reqs: 0, log: [], saude: null, relogio: null };

const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

const TITULOS = {
  geral: "Visão geral",
  perfil: "Perfil do usuário",
  admin: "Administração",
  cep: "Consulta de CEP",
  token: "Inspetor de token",
  log: "Histórico",
};

const NOMES_HTTP = {
  0: "Sem resposta", 200: "OK", 201: "Created", 204: "No Content", 400: "Bad Request",
  401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 409: "Conflict",
  500: "Internal Server Error", 502: "Bad Gateway", 504: "Gateway Timeout",
};

/* ---------- Utilitários ---------- */

function h(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...filhos);
  return e;
}

const chipStatus = (status) =>
  h("span", { class: `st s${Math.floor(status / 100)}`, text: status ? String(status) : "erro" });

const json = (dados) => (typeof dados === "string" ? dados : JSON.stringify(dados, null, 2));

function dataBr(segundos) {
  return new Date(segundos * 1000).toLocaleString("pt-BR");
}

function fmtRestante(segundos) {
  const s = Math.max(0, Math.floor(segundos));
  const hh = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return hh ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
}

function b64urlParaTexto(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

function textoParaB64url(texto) {
  let bin = "";
  new TextEncoder().encode(texto).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodificarJwt(token) {
  const partes = token.trim().split(".");
  if (partes.length !== 3)
    throw new Error("Um JWT tem três partes separadas por ponto: header.payload.signature.");
  try {
    return {
      partes,
      header: JSON.parse(b64urlParaTexto(partes[0])),
      payload: JSON.parse(b64urlParaTexto(partes[1])),
    };
  } catch {
    throw new Error("Não foi possível decodificar: header e payload precisam ser JSON em Base64URL.");
  }
}

/* ---------- Requisições e histórico ---------- */

async function api(metodo, rota, { corpo, token = estado.token, semToken = false } = {}) {
  const headers = {};
  if (corpo !== undefined) headers["Content-Type"] = "application/json";
  const envia = Boolean(token) && !semToken;
  if (envia) headers.Authorization = `Bearer ${token}`;
  const daSessao = envia && token === estado.token;
  if (daSessao) marcarFluxo(3);

  const t0 = performance.now();
  let status = 0;
  let dados = null;
  let cabecalhos = null;
  try {
    const resp = await fetch(rota, {
      method: metodo,
      headers,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    status = resp.status;
    cabecalhos = resp.headers;
    const texto = await resp.text();
    try {
      dados = texto ? JSON.parse(texto) : null;
    } catch {
      dados = texto;
    }
  } catch {
    dados = { erro: "Sem conexão com a API. Confira se o servidor está rodando." };
  }
  const ms = Math.round(performance.now() - t0);

  registrar({ metodo, rota, status, ms, detalhe: dados?.erro ?? dados?.aviso ?? dados?.mensagem ?? "" });
  if (daSessao && status === 200) marcarFluxo(5);
  if (daSessao && status === 401 && dados?.motivo === "expirado")
    encerrarSessao("Sessão expirada. Entre novamente.");
  return { status, dados, headers: cabecalhos, ms };
}

function registrar({ metodo, rota, status, ms, detalhe }) {
  estado.reqs += 1;
  estado.log.unshift({ hora: new Date().toLocaleTimeString("pt-BR"), metodo, rota, status, ms, detalhe });
  estado.log.length = Math.min(estado.log.length, LOG_MAX);
  try {
    sessionStorage.setItem(LOG_KEY, JSON.stringify(estado.log));
  } catch { /* armazenamento indisponível: o histórico fica só em memória */ }
  $("#st-reqs").textContent = String(estado.reqs);
  if (!$("#view-log").hidden) renderLog();
}

function renderLog() {
  const corpo = $("#tb-log tbody");
  corpo.replaceChildren();
  if (!estado.log.length) {
    corpo.append(h("tr", {}, h("td", { colspan: 6, class: "vazio", text: "Nenhuma requisição ainda." })));
    return;
  }
  for (const r of estado.log)
    corpo.append(
      h("tr", {},
        h("td", { text: r.hora }),
        h("td", {}, h("code", { text: r.metodo })),
        h("td", {}, h("code", { text: r.rota })),
        h("td", {}, chipStatus(r.status)),
        h("td", { text: `${r.ms} ms` }),
        h("td", { text: r.detalhe })
      )
    );
}

function mostrarResp(el, r) {
  el.textContent = `HTTP ${r.status} ${NOMES_HTTP[r.status] ?? ""}\n\n${r.dados === null ? "(sem corpo)" : json(r.dados)}`;
}

/* ---------- Sessão ---------- */

function marcarFluxo(ate) {
  $$("#fluxo li").forEach((li) => li.classList.toggle("feito", Number(li.dataset.passo) <= ate));
}

function mostrarLogin(mensagem = "") {
  $("#login").hidden = false;
  $("#tela-app").hidden = true;
  const erro = $("#login-erro");
  erro.textContent = mensagem;
  erro.hidden = !mensagem;
}

function iniciarSessao(token) {
  const { payload } = decodificarJwt(token);
  estado.token = token;
  estado.claims = payload;
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch { /* sem armazenamento: a sessão vale até recarregar a página */ }

  $("#login").hidden = true;
  $("#tela-app").hidden = false;
  $("#login-form").reset();

  const nome = payload.nome ?? `Usuário ${payload.sub}`;
  $("#chip-usuario").textContent = nome;
  $("#st-usuario").textContent = nome;
  for (const id of ["chip-papel", "st-papel"]) $(`#${id}`).textContent = payload.role ?? "-";
  $("#chip-papel").classList.toggle("admin", payload.role === "admin");

  iniciarRelogio();
  carregarSaude();
  ir("geral");
}

function encerrarSessao(mensagem = "") {
  clearInterval(estado.relogio);
  estado.token = null;
  estado.claims = null;
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* ignorar */ }
  marcarFluxo(0);
  mostrarLogin(mensagem);
}

function iniciarRelogio() {
  clearInterval(estado.relogio);
  const atualizar = () => {
    const restante = (estado.claims?.exp ?? 0) - Date.now() / 1000;
    if (restante <= 0) return encerrarSessao("Sessão expirada. Entre novamente.");
    const texto = fmtRestante(restante);
    $("#chip-expira").textContent = `expira em ${texto}`;
    $("#chip-expira").classList.toggle("curto", restante < 300);
    $("#st-expira").textContent = texto;
  };
  atualizar();
  estado.relogio = setInterval(atualizar, 1000);
}

/* ---------- Navegação ---------- */

function ir(view) {
  $$("#nav button").forEach((b) => b.classList.toggle("ativo", b.dataset.view === view));
  $$(".view").forEach((s) => (s.hidden = s.dataset.panel !== view));
  $("#titulo-view").textContent = TITULOS[view];
  if (view === "perfil") carregarPerfil();
  if (view === "admin") carregarUsuarios();
  if (view === "token") preencherInspetor();
  if (view === "log") renderLog();
}

/* ---------- Visão geral: Helmet e CORS ---------- */

const CABECALHOS = [
  ["Content-Security-Policy", "Restringe as fontes de scripts e outros recursos. Mitiga XSS."],
  ["X-Frame-Options", "Restringe o uso em iframes. Evita clickjacking."],
  ["X-Content-Type-Options", "Com nosniff, o navegador não adivinha o tipo MIME."],
  ["Strict-Transport-Security", "Manda o navegador usar HTTPS nas próximas visitas. Depende de HTTPS."],
  ["X-Powered-By", "O Helmet remove este header para não anunciar o Express. O esperado é ausente."],
];

async function carregarSaude() {
  const r = await api("GET", "/saude", { semToken: true });
  if (r.status !== 200) return;
  estado.saude = r.dados;

  const corpo = $("#tb-helmet tbody");
  corpo.replaceChildren();
  for (const [nome, efeito] of CABECALHOS) {
    const valor = r.headers?.get(nome);
    const esperadoAusente = nome === "X-Powered-By";
    const bom = esperadoAusente ? !valor : Boolean(valor);
    const celula = valor
      ? h("code", { text: valor.length > 90 ? `${valor.slice(0, 90)}…` : valor, title: valor })
      : h("span", { class: bom ? "presente" : "ausente", text: "ausente" });
    corpo.append(
      h("tr", {}, h("td", {}, h("code", { text: nome })), h("td", {}, celula), h("td", { text: efeito }))
    );
  }

  $("#cors-origem").textContent = location.origin;
  const lista = $("#cors-lista");
  lista.replaceChildren(
    ...r.dados.origensPermitidas.flatMap((o) => [h("code", { text: o }), " "])
  );
  if (!r.dados.origensPermitidas.includes(location.origin))
    lista.append(h("p", { class: "aviso", text: "Esta origem não está na lista: requisições POST do painel serão recusadas com 403." }));

  $("#cep-timeout").textContent = String(r.dados.cepTimeoutMs);
  $("#lb-simular").hidden = !r.dados.simulacao;
  $("#tk-exp-config").textContent = r.dados.jwt.expiraEm;
}

/* ---------- Perfil ---------- */

async function carregarPerfil() {
  const r = await api("GET", "/perfil");
  if (r.status !== 200) return;
  const p = r.dados;
  $("#pf-avatar").textContent = p.nome?.[0]?.toUpperCase() ?? "?";
  $("#pf-nome").textContent = p.nome;
  $("#pf-email").textContent = p.email;
  $("#pf-id").textContent = String(p.id);
  $("#pf-role").textContent = p.role;
  $("#pf-exp").textContent = dataBr(p.exp);
}

async function testarPerfil(tipo) {
  const el = $("#resp-perfil");
  el.textContent = "Enviando...";
  const opcoes = { sem: { semToken: true }, invalido: { token: "abc.def.ghi" }, com: {} }[tipo];
  mostrarResp(el, await api("GET", "/perfil", opcoes));
}

/* ---------- Administração ---------- */

async function carregarUsuarios() {
  const corpo = $("#tb-usuarios tbody");
  corpo.replaceChildren(h("tr", {}, h("td", { colspan: 5, class: "vazio", text: "Carregando..." })));
  const r = await api("GET", "/usuarios");
  corpo.replaceChildren();
  if (r.status !== 200) {
    const msg = r.status === 403 ? "Acesso negado: só o papel admin lista usuários." : (r.dados?.erro ?? "Falha ao listar.");
    corpo.append(h("tr", {}, h("td", { colspan: 5, class: "vazio", text: msg })));
    return;
  }
  for (const u of r.dados) {
    const propria = String(u.id) === String(estado.claims.sub);
    corpo.append(
      h("tr", {},
        h("td", { text: String(u.id) }),
        h("td", { text: u.nome }),
        h("td", { text: u.email }),
        h("td", {}, h("code", { text: u.role })),
        h("td", {}, h("button", { type: "button", class: "ghost", text: "Excluir", disabled: propria, "data-excluir": u.id, title: propria ? "Você não pode excluir a própria conta" : "" }))
      )
    );
  }
}

async function excluirUsuario(id) {
  if (!confirm("Excluir este usuário?")) return;
  const r = await api("DELETE", `/usuarios/${id}`);
  $("#msg-usuario").textContent = r.status === 204 ? "Usuário excluído." : (r.dados?.erro ?? "Falha ao excluir.");
  carregarUsuarios();
}

async function cadastrarUsuario(ev) {
  ev.preventDefault();
  const corpo = {
    nome: $("#nu-nome").value,
    email: $("#nu-email").value,
    senha: $("#nu-senha").value,
    role: $("#nu-role").value,
  };
  const r = await api("POST", "/usuarios", { corpo });
  const msg = $("#msg-usuario");
  if (r.status === 201) {
    msg.textContent = `Usuário ${r.dados.nome} cadastrado.`;
    ev.target.reset();
    carregarUsuarios();
  } else {
    msg.textContent = r.dados?.erro ?? "Falha ao cadastrar.";
  }
}

async function executarExercicio() {
  const botao = $("#btn-exercicio");
  botao.disabled = true;
  const entrar = async (email, senha) => {
    const r = await api("POST", "/login", { corpo: { email, senha }, semToken: true });
    return r.status === 200 ? r.dados.token : null;
  };
  const resultados = {
    sem: await api("GET", "/admin", { semToken: true }),
  };
  const tokenComum = await entrar("ana@exemplo.com", "ana12345");
  resultados.comum = tokenComum ? await api("GET", "/admin", { token: tokenComum }) : { status: 0 };
  const tokenAdmin = await entrar("admin@exemplo.com", "admin123");
  resultados.admin = tokenAdmin ? await api("GET", "/admin", { token: tokenAdmin }) : { status: 0 };

  const esperado = { sem: 401, comum: 403, admin: 200 };
  for (const [cenario, r] of Object.entries(resultados)) {
    const linha = $(`#tb-exercicio tr[data-cenario="${cenario}"]`);
    $(".obt", linha).replaceChildren(chipStatus(r.status));
    $(".res", linha).textContent =
      r.status === 0 ? "Conta de demonstração indisponível" : r.status === esperado[cenario] ? "Conforme" : "Diferente do esperado";
  }
  botao.disabled = false;
}

/* ---------- CEP ---------- */

function mascararCep(ev) {
  const d = ev.target.value.replace(/\D/g, "").slice(0, 8);
  ev.target.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

async function consultarCep(ev) {
  ev.preventDefault();
  const digitos = $("#cep-input").value.replace(/\D/g, "");
  const caixa = $("#cep-resultado");
  const bruto = $("#cep-json");
  if (digitos.length !== 8) {
    caixa.replaceChildren(h("p", { class: "erro", text: "O CEP precisa ter 8 dígitos." }));
    bruto.hidden = true;
    return;
  }
  const simular = $("#lb-simular").hidden ? "" : $("#cep-simular").value;
  caixa.replaceChildren(h("p", { class: "nota", text: "Consultando..." }));
  const r = await api("GET", `/cep/${digitos}${simular ? `?simular=${simular}` : ""}`);

  caixa.replaceChildren();
  if (r.status === 200) {
    const cache = r.dados.fonte === "cache";
    const d = cache ? r.dados.dados : r.dados;
    caixa.append(
      h("p", {},
        h("span", { class: `fonte ${cache ? "cache" : "viacep"}`, text: cache ? "Resposta do cache" : "Resposta do ViaCEP" }),
        ` em ${r.ms} ms`
      )
    );
    if (cache) caixa.append(h("p", { class: "aviso", text: `${r.dados.aviso}. Estes dados podem estar desatualizados.` }));
    const campos = [["CEP", d.cep], ["Logradouro", d.logradouro], ["Complemento", d.complemento], ["Bairro", d.bairro], ["Cidade", d.localidade && `${d.localidade}/${d.uf}`], ["DDD", d.ddd]];
    const lista = h("dl", { class: "kv" });
    for (const [rotulo, valor] of campos) if (valor) lista.append(h("dt", { text: rotulo }), h("dd", { text: valor }));
    caixa.append(lista);
  } else {
    const dicas = {
      400: "Revise o formato do CEP.",
      401: "Sua sessão não é mais válida. Entre de novo.",
      404: "O ViaCEP respondeu, mas esse CEP não existe.",
      502: "O serviço externo falhou e não havia cache desse CEP.",
      504: "O serviço externo demorou além do limite e não havia cache desse CEP.",
    };
    caixa.append(h("p", {}, chipStatus(r.status), ` ${r.dados?.erro ?? "Falha na consulta"}`), h("p", { class: "nota", text: dicas[r.status] ?? "" }));
  }
  bruto.hidden = false;
  mostrarResp(bruto, r);
}

/* ---------- Inspetor de token ---------- */

const CLAIMS = {
  sub: "Identificador do usuário, normalmente uma string.",
  iat: "Momento de emissão do token.",
  exp: "Instante a partir do qual o token expira.",
  iss: "Emissor do token.",
  aud: "Destinatário esperado do token.",
  nome: "Nome do usuário (claim personalizada).",
  role: "Papel usado na autorização (claim personalizada).",
};

function preencherInspetor() {
  $("#tk-entrada").value = estado.token ?? "";
  $("#tk-verificacao").textContent = "";
  renderizarToken();
}

function renderizarToken() {
  const erro = $("#tk-erro");
  const entrada = $("#tk-entrada").value.trim();
  const limpar = () => {
    for (const id of ["tk-header", "tk-payload", "tk-assinatura"]) $(`#${id}`).textContent = "-";
    $("#tk-colorido").replaceChildren();
    $("#tb-claims tbody").replaceChildren();
  };
  if (!entrada) {
    erro.hidden = false;
    erro.textContent = "Cole um token para decodificar.";
    return limpar();
  }
  let jwt;
  try {
    jwt = decodificarJwt(entrada);
  } catch (e) {
    erro.hidden = false;
    erro.textContent = e.message;
    return limpar();
  }
  erro.hidden = true;

  $("#tk-colorido").replaceChildren(
    h("span", { class: "tp-h", text: jwt.partes[0] }), h("span", { class: "tp-ponto", text: "." }),
    h("span", { class: "tp-p", text: jwt.partes[1] }), h("span", { class: "tp-ponto", text: "." }),
    h("span", { class: "tp-s", text: jwt.partes[2] })
  );
  $("#tk-header").textContent = json(jwt.header);
  $("#tk-payload").textContent = json(jwt.payload);
  $("#tk-assinatura").textContent = `${jwt.partes[2]}\n\nSó o servidor, com o segredo, consegue conferir esta assinatura.`;

  const corpo = $("#tb-claims tbody");
  corpo.replaceChildren();
  for (const [claim, valor] of Object.entries(jwt.payload)) {
    const tempo = claim === "iat" || claim === "exp";
    let texto = typeof valor === "object" ? JSON.stringify(valor) : String(valor);
    if (tempo) texto += ` (${dataBr(valor)})`;
    corpo.append(
      h("tr", {}, h("td", {}, h("code", { text: claim })), h("td", { text: texto }), h("td", { text: CLAIMS[claim] ?? "Claim personalizada." }))
    );
  }
}

async function verificarNoServidor(token) {
  const msg = $("#tk-verificacao");
  if (!token) {
    msg.textContent = "Não há token para verificar.";
    return null;
  }
  msg.textContent = "Verificando...";
  const r = await api("GET", "/perfil", { token });
  msg.textContent =
    r.status === 200
      ? "O servidor aceitou: assinatura, expiração, emissor e audiência conferem."
      : `O servidor recusou (${r.status}): ${r.dados?.erro ?? "falha"}${r.dados?.motivo ? ` (${r.dados.motivo})` : ""}.`;
  return r;
}

async function adulterarEVerificar() {
  const entrada = $("#tk-entrada").value.trim();
  let jwt;
  try {
    jwt = decodificarJwt(entrada);
  } catch (e) {
    $("#tk-erro").hidden = false;
    $("#tk-erro").textContent = e.message;
    return;
  }
  const payload = { ...jwt.payload };
  if (payload.role === "admin") payload.sub = "999";
  else payload.role = "admin";
  const falso = `${jwt.partes[0]}.${textoParaB64url(JSON.stringify(payload))}.${jwt.partes[2]}`;
  $("#tk-entrada").value = falso;
  renderizarToken();
  await verificarNoServidor(falso);
  $("#tk-verificacao").textContent += " O payload foi alterado e a assinatura original ficou. Troque de tela e volte para restaurar o token da sessão.";
}

/* ---------- Inicialização ---------- */

function ligarEventos() {
  $("#login-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const botao = $("#btn-login");
    botao.disabled = true;
    botao.textContent = "Entrando...";
    $("#login-erro").hidden = true;
    marcarFluxo(1);
    const r = await api("POST", "/login", {
      corpo: { email: $("#email").value, senha: $("#password").value },
      semToken: true,
    });
    botao.disabled = false;
    botao.textContent = "Entrar";
    if (r.status === 200) {
      marcarFluxo(2);
      iniciarSessao(r.dados.token);
    } else {
      marcarFluxo(0);
      mostrarLogin(r.status === 0 ? r.dados.erro : (r.dados?.erro ?? "Não foi possível entrar."));
    }
  });

  $("#ver-senha").addEventListener("click", (ev) => {
    const campo = $("#password");
    const mostrar = campo.type === "password";
    campo.type = mostrar ? "text" : "password";
    ev.target.textContent = mostrar ? "ocultar" : "mostrar";
  });

  $$("[data-demo-email]").forEach((b) =>
    b.addEventListener("click", () => {
      $("#email").value = b.dataset.demoEmail;
      $("#password").value = b.dataset.demoSenha;
      $("#password").focus();
    })
  );

  $("#nav").addEventListener("click", (ev) => {
    const botao = ev.target.closest("button[data-view]");
    if (botao) ir(botao.dataset.view);
  });
  $("#btn-sair").addEventListener("click", () => encerrarSessao());

  $("#btn-recarregar-headers").addEventListener("click", carregarSaude);
  $("#btn-perfil").addEventListener("click", carregarPerfil);
  $$("[data-teste]").forEach((b) => b.addEventListener("click", () => testarPerfil(b.dataset.teste)));

  $("#btn-admin").addEventListener("click", async () => {
    $("#resp-admin").textContent = "Enviando...";
    mostrarResp($("#resp-admin"), await api("GET", "/admin"));
  });
  $("#btn-exercicio").addEventListener("click", executarExercicio);
  $("#form-usuario").addEventListener("submit", cadastrarUsuario);
  $("#tb-usuarios").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-excluir]");
    if (b) excluirUsuario(b.dataset.excluir);
  });

  $("#cep-input").addEventListener("input", mascararCep);
  $("#form-cep").addEventListener("submit", consultarCep);

  $("#btn-decodificar").addEventListener("click", () => {
    $("#tk-verificacao").textContent = "";
    renderizarToken();
  });
  $("#btn-verificar").addEventListener("click", () => verificarNoServidor($("#tk-entrada").value.trim()));
  $("#btn-adulterar").addEventListener("click", adulterarEVerificar);

  $("#btn-limpar-log").addEventListener("click", () => {
    estado.log = [];
    try {
      sessionStorage.removeItem(LOG_KEY);
    } catch { /* ignorar */ }
    renderLog();
  });
}

function iniciar() {
  ligarEventos();
  try {
    estado.log = JSON.parse(sessionStorage.getItem(LOG_KEY) ?? "[]");
    estado.reqs = estado.log.length;
    $("#st-reqs").textContent = String(estado.reqs);
  } catch { /* histórico ilegível: começa vazio */ }

  let token = null;
  try {
    token = sessionStorage.getItem(TOKEN_KEY);
  } catch { /* ignorar */ }
  if (token) {
    try {
      const { payload } = decodificarJwt(token);
      if (payload.exp * 1000 > Date.now()) return iniciarSessao(token);
    } catch { /* token guardado inválido: segue para o login */ }
  }
  mostrarLogin();
}

iniciar();
