import type { NextApiRequest, NextApiResponse } from 'next';
import { Miro } from '@mirohq/miro-api';

// Definición del handler para Next.js Pages Router
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    // Obtener el código de autorización de la URL de redirección
    const { code } = req.query;

    if (!code || typeof code !== 'string') {
      res.status(400).json({ error: 'Código de autorización no proporcionado' });
      return;
    }

    // Configurar cliente de Miro con credenciales
    const miro = new Miro({
      clientId: process.env.MIRO_CLIENT_ID || '',
      clientSecret: process.env.MIRO_CLIENT_SECRET || '',
      redirectUrl: process.env.MIRO_REDIRECT_URL || 'http://localhost:3000/api/redirect',
    });

    try {
      // Intercambiar código por token de acceso
      const tokenResponse: any = await miro.exchangeCodeForAccessToken(code, req.query.state as string || '');
      
      // Verificar si tenemos un token válido
      if (tokenResponse && tokenResponse.accessToken) {
        // Guardar el token en una cookie
        res.setHeader('Set-Cookie', `miro_access_token=${tokenResponse.accessToken}; Path=/; HttpOnly; SameSite=Strict`);
        
        // Redirigir al usuario a la página principal
        res.redirect('/');
        return;
      } else {
        throw new Error('No se pudo obtener el token de acceso');
      }
    } catch (tokenError) {
      console.error('Error al obtener token:', tokenError);
      res.status(401).json({ error: 'Error de autenticación con Miro' });
      return;
    }
  } catch (error) {
    console.error('Error en autenticación OAuth:', error);
    res.status(500).json({ error: 'Error en la autenticación' });
    return;
  }
}
