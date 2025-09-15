import { NextApiRequest, NextApiResponse } from 'next';

interface WebhookPayload {
  event: 'cards_updated' | 'card_created' | 'card_deleted';
  boardId: string;
  timestamp: string;
  cards?: any[];
  cardId?: string;
}

interface WebhookResponse {
  success: boolean;
  message?: string;
  error?: string;
}

// Función para enviar webhook a n8n
async function sendWebhookToN8n(payload: WebhookPayload): Promise<boolean> {
  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  
  if (!webhookUrl) {
    console.warn('N8N_WEBHOOK_URL not configured');
    return false;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Source': 'miro-cards-manager',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error(`Webhook failed: ${response.status} ${response.statusText}`);
      return false;
    }

    console.log('Webhook sent successfully to n8n');
    return true;
  } catch (error) {
    console.error('Error sending webhook to n8n:', error);
    return false;
  }
}

// Función para validar el webhook (opcional, para seguridad)
function validateWebhookAuth(req: NextApiRequest): boolean {
  const webhookSecret = process.env.WEBHOOK_SECRET;
  
  if (!webhookSecret) {
    return true; // Si no hay secret configurado, permitir
  }

  const providedSecret = req.headers['x-webhook-secret'] as string;
  return providedSecret === webhookSecret;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<WebhookResponse>
) {
  // Solo permitir POST requests
  if (req.method !== 'POST') {
    res.status(405).json({
      success: false,
      error: 'Method not allowed. Use POST.'
    });
    return;
  }

  // Validar autenticación del webhook
  if (!validateWebhookAuth(req)) {
    res.status(401).json({
      success: false,
      error: 'Unauthorized webhook request'
    });
    return;
  }

  try {
    const { event, boardId, cards, cardId } = req.body;

    // Validar payload requerido
    if (!event || !boardId) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: event, boardId'
      });
      return;
    }

    // Crear payload para n8n
    const webhookPayload: WebhookPayload = {
      event,
      boardId,
      timestamp: new Date().toISOString(),
      ...(cards && { cards }),
      ...(cardId && { cardId }),
    };

    // Enviar webhook a n8n
    const webhookSent = await sendWebhookToN8n(webhookPayload);

    if (webhookSent) {
      res.status(200).json({
        success: true,
        message: 'Webhook sent to n8n successfully'
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Failed to send webhook to n8n'
      });
    }
    return;

  } catch (error) {
    console.error('Webhook API Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
}

// Función helper para ser llamada desde el frontend cuando detecte cambios
export async function triggerWebhook(event: string, boardId: string, data?: any) {
  try {
    const response = await fetch('/api/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': process.env.WEBHOOK_SECRET || '',
      },
      body: JSON.stringify({
        event,
        boardId,
        ...data,
      }),
    });

    return response.ok;
  } catch (error) {
    console.error('Error triggering webhook:', error);
    return false;
  }
}
