import "server-only";
import { randomInt } from "crypto";
import { hashSecret, newSecret } from "./auth";
import { getDb } from "./db";
import { notifyPhoneHook, sendMail, smtpConfigured } from "./mail";
import { parseBrMobile } from "./phone";

export class AccountError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function cleanEmail(value: string) {
  return value.trim().toLowerCase();
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 160;
}

export function registerAccount(input: {
  name: string;
  company: string;
  email: string;
  phone: string;
}) {
  const name = input.name.trim();
  const company = input.company.trim();
  const email = cleanEmail(input.email);
  const phone = parseBrMobile(input.phone);
  if (name.length < 2) throw new AccountError(400, "Informe seu nome.");
  if (!validEmail(email)) throw new AccountError(400, "Informe um e-mail válido.");
  if (!phone) throw new AccountError(400, "Informe um celular com DDD e 9 dígitos.");
  const db = getDb();
  const existing = db.prepare("SELECT id, email_verified_at FROM users WHERE email = ?").get(email) as
    | { id: string; email_verified_at: string | null }
    | undefined;
  const now = new Date().toISOString();
  if (existing?.email_verified_at) {
    throw new AccountError(409, "Este e-mail já tem conta. Entre com o código enviado ao e-mail.");
  }
  let userId = existing?.id;
  if (userId) {
    db.prepare("UPDATE users SET name = ?, company = ?, phone = ? WHERE id = ?").run(name, company, phone, userId);
  } else {
    userId = `usr_${newSecret().slice(0, 12)}`;
    db.prepare(
      `INSERT INTO users (id, name, company, email, phone, email_verified_at, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    ).run(userId, name, company, email, phone, now);
    db.prepare(
      `INSERT INTO leads (id, name, company, email, phone, created_at, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(`lead_${newSecret().slice(0, 12)}`, name, company, email, phone, now, userId);
  }
  return { userId, email, phone, name };
}

export async function sendAccountCode(emailRaw: string, purpose: "signup" | "login", origin: string) {
  if (!smtpConfigured()) {
    throw new AccountError(
      503,
      "O envio de e-mail ainda não está configurado neste servidor. Defina SMTP_HOST e SMTP_FROM.",
    );
  }
  const email = cleanEmail(emailRaw);
  const db = getDb();
  const user = db
    .prepare("SELECT name, phone, email_verified_at FROM users WHERE email = ?")
    .get(email) as { name: string; phone: string; email_verified_at: string | null } | undefined;
  if (!user) throw new AccountError(404, "Não há conta com este e-mail.");
  if (purpose === "login" && !user.email_verified_at) {
    throw new AccountError(409, "Confirme o e-mail antes de entrar. Enviamos um novo código de cadastro.");
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const token = newSecret();
  const expires = new Date(Date.now() + 20 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO email_codes (id, email, code_hash, token_hash, purpose, expires_at, used_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)`,
  ).run(`cod_${newSecret().slice(0, 12)}`, email, hashSecret(code), hashSecret(token), purpose, expires);
  const link = `${origin}/cadastro/confirmar?token=${encodeURIComponent(token)}`;
  const subject =
    purpose === "signup" ? "Confirme seu e-mail no CrossGeo Inspector" : "Seu código de entrada no CrossGeo Inspector";
  const text = [
    `Olá, ${user.name}.`,
    "",
    `Código: ${code}`,
    `Ele vale por 20 minutos.`,
    "",
    purpose === "signup" ? `Ou abra este link: ${link}` : "Use o código na tela de entrada.",
    "",
    "CrossGeo Inspector é sempre grátis.",
    "CROSSGEO LTDA · suporte@crossgeo.com.br",
  ].join("\n");
  await sendMail({
    to: email,
    subject,
    text,
    html: `<p>Olá, ${escapeHtml(user.name)}.</p><p>Código: <strong>${code}</strong></p><p>Ele vale por 20 minutos.</p>${
      purpose === "signup" ? `<p><a href="${link}">Confirmar e-mail</a></p>` : ""
    }<p>CrossGeo Inspector é sempre grátis.</p>`,
  });
  try {
    await notifyPhoneHook(user.phone, code, purpose);
  } catch (error) {
    console.error("Falha no gancho de telefone", error);
  }
  return { email };
}

export function consumeCode(emailRaw: string, code: string, purpose: "signup" | "login") {
  const email = cleanEmail(emailRaw);
  const row = getDb()
    .prepare(
      `SELECT id, code_hash FROM email_codes
       WHERE email = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?
       ORDER BY expires_at DESC LIMIT 1`,
    )
    .get(email, purpose, new Date().toISOString()) as { id: string; code_hash: string } | undefined;
  if (!row || row.code_hash !== hashSecret(code.trim())) {
    throw new AccountError(400, "Código inválido ou vencido.");
  }
  return markVerified(email, row.id);
}

export function consumeToken(token: string) {
  const row = getDb()
    .prepare(
      `SELECT id, email FROM email_codes
       WHERE token_hash = ? AND purpose = 'signup' AND used_at IS NULL AND expires_at > ?`,
    )
    .get(hashSecret(token), new Date().toISOString()) as { id: string; email: string } | undefined;
  if (!row) throw new AccountError(400, "Link inválido ou vencido.");
  return markVerified(row.email, row.id);
}

function markVerified(email: string, codeId: string) {
  const db = getDb();
  const now = new Date().toISOString();
  const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined;
  if (!user) throw new AccountError(404, "Conta não encontrada.");
  db.prepare("UPDATE email_codes SET used_at = ? WHERE id = ?").run(now, codeId);
  db.prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?").run(now, user.id);
  return openSession(user.id);
}

export function openSession(userId: string) {
  const raw = newSecret();
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  getDb()
    .prepare("INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hashSecret(raw), userId, expires);
  return raw;
}

export function closeSession(raw: string | undefined) {
  if (!raw) return;
  getDb().prepare("DELETE FROM user_sessions WHERE token_hash = ?").run(hashSecret(raw));
}

export function listLeads() {
  return getDb()
    .prepare(
      `SELECT name, company, email, phone, created_at AS createdAt
       FROM leads ORDER BY created_at DESC`,
    )
    .all() as { name: string; company: string; email: string; phone: string; createdAt: string }[];
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
