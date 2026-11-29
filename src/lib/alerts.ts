import "server-only";
import { randomBytes } from "crypto";
import type { SessionUser } from "./auth";
import { getDb } from "./db";
import { sendMail, smtpConfigured } from "./mail";
import { sendWhatsApp, whatsAppConfigured } from "./whatsapp";
export { demoAlerts, type AlertItem } from "./demo-alerts";

/**
 * Alertas de vistoria criada em campo.
 *
 * Cada conta configura os próprios contatos: quem cria a vistoria dispara o aviso
 * para os contatos da SUA conta. Ninguém vê nem altera os contatos de outra conta.
 * E-mail sai por SMTP_FROM (suporte@crossgeo.com.br). WhatsApp sai pelo número da CrossGeo
 * (WhatsApp Cloud API), só com WHATSAPP_ALERTS_ENABLED=true e para as contas autorizadas
 * em ALERT_WHATSAPP_EMAILS, porque cada mensagem tem custo na Meta.
 */

export type AlertContact = { id: string; kind: "email" | "whatsapp"; value: string; label: string; createdAt: string };
export type AlertLogItem = { id: string; inspectionId: string | null; kind: string; target: string; status: string; detail: string; createdAt: string };

export { smtpConfigured, whatsAppConfigured };

/** Limites contra abuso (contas abertas ao público). */
export const MAX_CONTACTS = 5;
const MAX_SENDS_PER_DAY = Number(process.env.ALERT_MAX_PER_DAY || 40);
const MAX_TESTS_PER_HOUR = 3;

export function canManageAlerts(user: SessionUser | null) {
  return Boolean(user);
}

function listEnv(name: string) {
  return (process.env[name] ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

/** WhatsApp ligado no servidor (token + número + chave geral). */
export function whatsAppAlertsEnabled() {
  return process.env.WHATSAPP_ALERTS_ENABLED === "true" && whatsAppConfigured();
}

/** A conta pode cadastrar contatos de WhatsApp? ("*" libera todas as contas.) */
export function whatsAppAllowedFor(user: Pick<SessionUser, "email"> | null) {
  if (!user || !whatsAppAlertsEnabled()) return false;
  const allowed = listEnv("ALERT_WHATSAPP_EMAILS");
  return allowed.includes("*") || allowed.includes(user.email.toLowerCase());
}

export function listContacts(ownerId: string): AlertContact[] {
  return (
    getDb()
      .prepare("SELECT id, kind, value, label, created_at FROM alert_contacts WHERE owner_id = ? ORDER BY kind, created_at")
      .all(ownerId) as { id: string; kind: "email" | "whatsapp"; value: string; label: string; created_at: string }[]
  ).map((row) => ({ id: row.id, kind: row.kind, value: row.value, label: row.label, createdAt: row.created_at }));
}

export function normalizeContact(kind: string, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (kind === "email") {
    const email = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return { ok: false, error: "E-mail inválido." };
    return { ok: true, value: email };
  }
  if (kind === "whatsapp") {
    let digits = value.replace(/\D/g, "");
    if (digits.length === 10 || digits.length === 11) digits = `55${digits}`; // número brasileiro sem DDI
    if (digits.length < 12 || digits.length > 15) return { ok: false, error: "Informe o WhatsApp com DDD (ex.: 31 99999-9999) ou com DDI." };
    return { ok: true, value: digits };
  }
  return { ok: false, error: "Tipo de contato inválido." };
}

export function addContact(input: { ownerId: string; kind: "email" | "whatsapp"; value: string; label: string }) {
  const db = getDb();
  const exists = db
    .prepare("SELECT id FROM alert_contacts WHERE owner_id = ? AND kind = ? AND value = ?")
    .get(input.ownerId, input.kind, input.value);
  if (!exists) {
    const count = (db.prepare("SELECT COUNT(*) AS n FROM alert_contacts WHERE owner_id = ?").get(input.ownerId) as { n: number }).n;
    if (count >= MAX_CONTACTS) return { ok: false as const, error: `Limite de ${MAX_CONTACTS} contatos por conta.` };
  }
  db.prepare(
    `INSERT INTO alert_contacts (id, owner_id, kind, value, label, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner_id, kind, value) DO UPDATE SET label = excluded.label`,
  ).run(`alc_${randomBytes(5).toString("hex")}`, input.ownerId, input.kind, input.value, input.label.slice(0, 80), input.ownerId, new Date().toISOString());
  return { ok: true as const };
}

export function removeContact(ownerId: string, id: string) {
  getDb().prepare("DELETE FROM alert_contacts WHERE id = ? AND owner_id = ?").run(id, ownerId);
}

export function recentLog(ownerId: string, limit = 20): AlertLogItem[] {
  return (
    getDb()
      .prepare(
        "SELECT id, inspection_id, kind, target, status, detail, created_at FROM alert_log WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?",
      )
      .all(ownerId, limit) as { id: string; inspection_id: string | null; kind: string; target: string; status: string; detail: string; created_at: string }[]
  ).map((row) => ({
    id: row.id,
    inspectionId: row.inspection_id,
    kind: row.kind,
    target: row.target,
    status: row.status,
    detail: row.detail,
    createdAt: row.created_at,
  }));
}

function log(ownerId: string, inspectionId: string | null, kind: string, target: string, status: string, detail = "") {
  getDb()
    .prepare("INSERT INTO alert_log (id, owner_id, inspection_id, kind, target, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(`alg_${randomBytes(5).toString("hex")}`, ownerId, inspectionId, kind, target, status, detail.slice(0, 500), new Date().toISOString());
}

function countLog(ownerId: string, sinceMs: number, where = "status = 'enviado'") {
  const since = new Date(Date.now() - sinceMs).toISOString();
  return (
    getDb().prepare(`SELECT COUNT(*) AS n FROM alert_log WHERE owner_id = ? AND created_at >= ? AND ${where}`).get(ownerId, since) as { n: number }
  ).n;
}

/** Quantos testes a conta ainda pode mandar nesta hora. */
export function testsLeft(ownerId: string) {
  const used = getDb()
    .prepare("SELECT COUNT(DISTINCT substr(created_at, 1, 19)) AS n FROM alert_log WHERE owner_id = ? AND created_at >= ? AND detail LIKE 'teste%'")
    .get(ownerId, new Date(Date.now() - 3_600_000).toISOString()) as { n: number };
  return Math.max(0, MAX_TESTS_PER_HOUR - used.n);
}

function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export type InspectionEvent = {
  ownerId: string;
  inspectionId: string | null;
  title: string;
  operator: string;
  operatorEmail: string;
  when: Date;
  location: string;
  lat?: number | null;
  lng?: number | null;
  link: string;
  test?: boolean;
};

/** Avisa os contatos da conta. Nunca lança erro: falhas ficam no histórico. */
export async function notifyInspectionCreated(event: InspectionEvent) {
  const owner = getDb().prepare("SELECT email FROM users WHERE id = ?").get(event.ownerId) as { email: string } | undefined;
  const whatsAppOk = whatsAppAllowedFor(owner ?? null);
  const contacts = listContacts(event.ownerId);
  if (!contacts.length) return { sent: 0, failed: 0, skipped: 0 };
  const tag = event.test ? "teste" : "";
  // ALERTS_PAUSED=true suspende todos os envios (testes automatizados). Fica registrado no histórico.
  if (process.env.ALERTS_PAUSED === "true") {
    for (const contact of contacts) log(event.ownerId, event.inspectionId, contact.kind, contact.value, "ignorado", `${tag} Alertas pausados (ALERTS_PAUSED)`.trim());
    return { sent: 0, failed: 0, skipped: contacts.length };
  }
  if (countLog(event.ownerId, 86_400_000) + contacts.length > MAX_SENDS_PER_DAY) {
    for (const contact of contacts) log(event.ownerId, event.inspectionId, contact.kind, contact.value, "ignorado", `${tag} Limite diário de ${MAX_SENDS_PER_DAY} avisos da conta`.trim());
    return { sent: 0, failed: 0, skipped: contacts.length };
  }
  const tz = process.env.REPORT_TZ || "America/Sao_Paulo";
  const whenText = event.when.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });
  const coords = event.lat != null && event.lng != null ? `${event.lat.toFixed(6)}, ${event.lng.toFixed(6)}` : "";
  const mapLink = coords ? `https://www.google.com/maps?q=${event.lat},${event.lng}` : "";
  const place = [event.location, coords].filter(Boolean).join(" · ") || "não informado";
  const prefix = event.test ? "[TESTE] " : "";
  const subject = `${prefix}Nova vistoria em campo: ${event.title}`;
  const text = [
    `${prefix}Nova vistoria criada em campo no CrossGeo Inspector.`,
    "",
    `Vistoria: ${event.title}`,
    `Operador: ${event.operator}${event.operatorEmail ? ` (${event.operatorEmail})` : ""}`,
    `Data/hora: ${whenText}`,
    `Local: ${place}`,
    mapLink ? `Mapa: ${mapLink}` : null,
    `Abrir: ${event.link}`,
    "",
    "CrossGeo Inspector · CROSSGEO LTDA · suporte@crossgeo.com.br",
    "Você recebe este aviso porque o dono da conta cadastrou este e-mail na configuração de alertas.",
  ]
    .filter((line) => line !== null)
    .join("\n");
  let base = "";
  try {
    base = new URL(event.link).origin;
  } catch {
    base = "";
  }
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#14241c;max-width:560px">
${base ? `<p style="margin:0 0 6px"><img src="${base}/brand/crossgeo-inspector-logo.png" alt="CrossGeo Inspector" height="36" style="height:36px"></p>` : ""}
<div style="height:3px;background-color:#0B5D3B;margin:0 0 12px"></div>
<p style="margin:0 0 8px"><strong>${esc(prefix)}Nova vistoria criada em campo</strong></p>
<table cellpadding="4" style="border-collapse:collapse">
<tr><td style="color:#4e6258">Vistoria</td><td>${esc(event.title)}</td></tr>
<tr><td style="color:#4e6258">Operador</td><td>${esc(event.operator)}${event.operatorEmail ? ` (${esc(event.operatorEmail)})` : ""}</td></tr>
<tr><td style="color:#4e6258">Data/hora</td><td>${esc(whenText)}</td></tr>
<tr><td style="color:#4e6258">Local</td><td>${esc(place)}${mapLink ? ` · <a href="${mapLink}">mapa</a>` : ""}</td></tr>
</table>
<p><a href="${esc(event.link)}" style="background:#0B5D3B;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Abrir a vistoria</a></p>
<p style="color:#4e6258;font-size:12px">CrossGeo Inspector · CROSSGEO LTDA · Belo Horizonte, MG · suporte@crossgeo.com.br<br>Você recebe este aviso porque o dono da conta cadastrou este e-mail na configuração de alertas.</p></div>`;
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const contact of contacts) {
    try {
      if (contact.kind === "email") {
        if (!smtpConfigured()) {
          skipped += 1;
          log(event.ownerId, event.inspectionId, "email", contact.value, "ignorado", `${tag} SMTP não configurado`.trim());
          continue;
        }
        await sendMail({ to: contact.value, subject, text, html });
      } else {
        if (!whatsAppOk) {
          skipped += 1;
          log(event.ownerId, event.inspectionId, "whatsapp", contact.value, "ignorado", `${tag} WhatsApp desligado ou não liberado para esta conta`.trim());
          continue;
        }
        await sendWhatsApp({
          to: contact.value,
          text,
          templateParams: [`${prefix}${event.title}`, event.operator, whenText, place, event.link],
        });
      }
      sent += 1;
      log(event.ownerId, event.inspectionId, contact.kind, contact.value, "enviado", tag);
    } catch (error) {
      failed += 1;
      log(event.ownerId, event.inspectionId, contact.kind, contact.value, "falhou", `${tag} ${error instanceof Error ? error.message : String(error)}`.trim());
    }
  }
  return { sent, failed, skipped };
}

/** Endereço público do app (APP_URL ou cabeçalhos do proxy). */
export function publicOrigin(request: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}
