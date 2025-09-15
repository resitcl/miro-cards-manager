import { NextApiRequest, NextApiResponse } from 'next';
import { Card, Frame } from '@mirohq/websdk-types';

// Interfaz para la respuesta de la API
interface ApiCard {
  id: string;
  title: string;
  description: string;
  start: string;
  end: string;
  assigneeId: string | null;
  frameId: string | null;
  frameName: string | null;
}

interface ApiResponse {
  success: boolean;
  data?: ApiCard[];
  error?: string;
  total?: number;
}

// Función para validar autenticación
function validateAuth(req: NextApiRequest): boolean {
  const authHeader = req.headers.authorization;
  const apiKey = req.headers['x-api-key'] as string;
  const staticToken = process.env.MIRO_CARDS_API_TOKEN;

  // Permitir token estático para desarrollo
  if (staticToken && (authHeader === `Bearer ${staticToken}` || apiKey === staticToken)) {
    return true;
  }

  // En desarrollo local, permitir sin autenticación si está configurado
  if (process.env.NODE_ENV === 'development' && process.env.ALLOW_NO_AUTH === 'true') {
    return true;
  }

  return false;
}

// Función para obtener cards de Miro
async function fetchMiroCards(boardId?: string): Promise<ApiCard[]> {
  // Nota: Esta función necesitará ser adaptada para usar la API de Miro server-side
  // Por ahora, simularemos la estructura que tendríamos
  
  try {
    // Aquí iría la lógica para conectar con Miro API usando las credenciales del servidor
    // const miroApi = new MiroApi(process.env.MIRO_ACCESS_TOKEN);
    // const cards = await miroApi.getCards(boardId);
    
    // Por ahora retornamos estructura vacía - esto se implementará con Miro API
    const cards: ApiCard[] = [];
    
    return cards;
  } catch (error) {
    console.error('Error fetching cards from Miro:', error);
    throw new Error('Failed to fetch cards from Miro');
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Solo permitir GET requests
  if (req.method !== 'GET') {
    res.status(405).json({
      success: false,
      error: 'Method not allowed. Use GET.'
    });
    return;
  }

  // Validar autenticación
  if (!validateAuth(req)) {
    res.status(401).json({
      success: false,
      error: 'Unauthorized. Provide valid API key or token.'
    });
    return;
  }

  try {
    const { boardId, frameId, assigneeId } = req.query;

    // Validar boardId si es requerido
    if (!boardId && process.env.REQUIRE_BOARD_ID === 'true') {
      res.status(400).json({
        success: false,
        error: 'boardId parameter is required'
      });
      return;
    }

    // Obtener cards de Miro
    let cards = await fetchMiroCards(boardId as string);

    // Filtrar por frameId si se proporciona
    if (frameId) {
      cards = cards.filter(card => card.frameId === frameId);
    }

    // Filtrar por assigneeId si se proporciona
    if (assigneeId) {
      cards = cards.filter(card => card.assigneeId === assigneeId);
    }

    // Respuesta exitosa
    res.status(200).json({
      success: true,
      data: cards,
      total: cards.length
    });
    return;

  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
}
