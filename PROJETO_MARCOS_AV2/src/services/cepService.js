import { config } from "../config/auth.js";

// Cache simples em memória (por instância). Em produção, TTL e limite evitam
// dados antigos e crescimento ilimitado.
const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRADAS = 100;
const cache = new Map();

export function guardarNoCache(cep, dados) {
  if (cache.size >= MAX_ENTRADAS) cache.delete(cache.keys().next().value);
  cache.set(cep, { dados, em: Date.now() });
}

export function lerDoCache(cep) {
  const item = cache.get(cep);
  if (!item) return null;
  if (Date.now() - item.em > TTL_MS) {
    cache.delete(cep);
    return null;
  }
  return item.dados;
}

export class ErroExterno extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status;
  }
}

export async function consultarCep(cep, { simular } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.cepTimeoutMs);
  // Simulações para a aula: abortam ou falham de verdade, pelo mesmo caminho do código real.
  if (simular === "timeout") controller.abort();

  try {
    if (simular === "falha") throw new Error("Falha externa simulada");
    const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: controller.signal,
    });
    if (!resp.ok) throw new ErroExterno("Falha HTTP", 502);
    const dados = await resp.json();
    if (dados.erro) throw new ErroExterno("CEP não encontrado", 404);
    guardarNoCache(cep, dados);
    return dados;
  } catch (err) {
    if (err instanceof ErroExterno) throw err;
    if (err?.name === "AbortError") throw new ErroExterno("Tempo esgotado", 504);
    throw new ErroExterno("Falha externa", 502);
  } finally {
    clearTimeout(timer);
  }
}
