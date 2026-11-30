import bcrypt from "bcrypt";

// Banco simulado em memória.
export const users = [
  {
    id: 1,
    nome: "Marcos Admin",
    email: "admin@exemplo.com",
    passwordHash: bcrypt.hashSync("admin123", 10),
    role: "admin",
  },
  {
    id: 2,
    nome: "Ana Souza",
    email: "ana@exemplo.com",
    passwordHash: bcrypt.hashSync("ana12345", 10),
    role: "user",
  },
];

let nextId = 3;
export const gerarId = () => nextId++;

// Usado quando o e-mail não existe, para o tempo de resposta não revelar isso.
export const dummyHash = bcrypt.hashSync("senha-inexistente", 10);

export const publico = ({ passwordHash, ...resto }) => resto;
