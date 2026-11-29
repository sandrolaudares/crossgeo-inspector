import "server-only";

export async function sendWhatsApp(input: { to: string; text: string }) {
  const webhook = process.env.WHATSAPP_WEBHOOK_URL;
  if (webhook) {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: input.to, text: input.text, product: "crossgeo-inspector" }),
    });
    if (!response.ok) throw new Error("O gancho de WhatsApp recusou o envio.");
    return { sent: true as const, via: "webhook" as const };
  }
  const token = process.env.META_WHATSAPP_TOKEN;
  const phoneId = process.env.META_WHATSAPP_PHONE_ID;
  if (token && phoneId) {
    const response = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: input.to.replace(/\D/g, ""),
        type: "text",
        text: { body: input.text },
      }),
    });
    if (!response.ok) throw new Error("A API da Meta recusou o envio.");
    return { sent: true as const, via: "meta" as const };
  }
  return { sent: false as const, via: "off" as const };
}
