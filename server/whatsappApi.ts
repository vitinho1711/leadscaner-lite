export interface WhatsAppSendResult {
  ok: boolean;
  messageId: string | null;
  recipient: string;
}

function normalizeWhatsAppRecipient(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 10) {
    throw new Error('Número de WhatsApp inválido (informe DDD + número).');
  }
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export async function sendWhatsAppCloudMessage(params: {
  phone: string;
  message: string;
  accessToken: string;
  phoneNumberId: string;
}): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppRecipient(params.phone);
  const bodyText = params.message.trim();
  if (!bodyText) {
    throw new Error('A mensagem de WhatsApp não pode estar vazia.');
  }

  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(
    params.phoneNumberId
  )}/messages`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.accessToken}`,
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: {
        preview_url: false,
        body: bodyText,
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string; code?: number; error_subcode?: number };
  };

  if (!response.ok || data.error) {
    throw new Error(
      data.error?.message || `WhatsApp Cloud API retornou HTTP ${response.status}.`
    );
  }

  return {
    ok: true,
    messageId: data.messages?.[0]?.id || null,
    recipient: to,
  };
}
