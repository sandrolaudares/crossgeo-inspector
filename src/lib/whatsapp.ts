import "server-only";

/**
 * WhatsApp Cloud API (Meta). Desligado enquanto WHATSAPP_TOKEN ou WHATSAPP_PHONE_ID estiverem vazios.
 *
 * Mensagens iniciadas pela empresa fora da janela de 24 h exigem um modelo (template) aprovado
 * na Meta. Se WHATSAPP_TEMPLATE estiver definido, o envio usa esse modelo com os parâmetros
 * do corpo na ordem recebida; sem ele, envia texto livre (só entregue dentro da janela de 24 h).
 */
export function whatsAppConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
}

export async function sendWhatsApp(input: { to: string; text: string; templateParams?: string[] }) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) return { sent: false as const, via: "off" as const };
  const template = process.env.WHATSAPP_TEMPLATE;
  const language = process.env.WHATSAPP_TEMPLATE_LANG || "pt_BR";
  const to = input.to.replace(/\D/g, "");
  const payload =
    template && input.templateParams
      ? {
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: template,
            language: { code: language },
            components: [
              {
                type: "body",
                parameters: input.templateParams.map((text) => ({ type: "text", text: text.slice(0, 900) || "-" })),
              },
            ],
          },
        }
      : { messaging_product: "whatsapp", to, type: "text", text: { body: input.text } };
  const version = process.env.WHATSAPP_API_VERSION || "v21.0";
  const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`A API da Meta recusou o envio (${response.status}). ${detail.slice(0, 300)}`);
  }
  return { sent: true as const, via: template ? ("template" as const) : ("texto" as const) };
}
