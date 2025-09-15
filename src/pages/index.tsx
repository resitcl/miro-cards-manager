import { useEffect, useState } from 'react';
import { Card, Frame } from '@mirohq/websdk-types';

// Interfaz para los detalles de tarjeta extendidos
interface ExtendedCard {
  id: string;
  title: string;
  startDate: string;
  dueDate: string;
  description: string;
  assignee: string;
  frameId?: string | null;
  frameName?: string | null;
  assigneeId?: string | null;
}

export default function Home() {
  // Estados para almacenar datos y estado de la UI
  const [cards, setCards] = useState<ExtendedCard[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showResults, setShowResults] = useState<boolean>(false);
  const [miroReady, setMiroReady] = useState<boolean>(false);

  // Inicializa el Web SDK
  useEffect(() => {
    // Función para verificar si Miro está disponible
    const checkMiroAvailability = () => {
      if (typeof window !== 'undefined' && window.miro) {
        setMiroReady(true);
        
        // Configura el evento para abrir el panel al hacer clic en el ícono
        window.miro.board.ui.on('icon:click', async () => {
          await window.miro.board.ui.openPanel({ url: '/' });
        });

        // Configura listener para actualizar datos cuando cambian los items
        // Nota: El evento 'items:update' puede no estar disponible en todas las versiones del SDK
        try {
          if (window.miro.board.on) {
            window.miro.board.on('items:update', () => {
              console.log('Items actualizados, refrescando datos...');
              // Si ya hay tarjetas mostradas, actualiza automáticamente
              if (cards.length > 0) {
                fetchCardDetails();
              }
            });
          }
        } catch (error) {
          console.log('Event listener no disponible en esta versión del SDK');
        }
      } else {
        // Para desarrollo local, mostrar mensaje informativo después de 3 segundos
        setTimeout(() => {
          if (!window.miro) {
            console.log('🔧 Modo desarrollo: Miro SDK no disponible. Para probar completamente, instala la app en un board de Miro.');
          }
        }, 3000);
      }
    };

    checkMiroAvailability();
  }, [cards]);

  // Función para obtener detalles de todas las tarjetas
  const fetchCardDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      if (typeof window === 'undefined' || !window.miro) {
        throw new Error('Miro SDK no disponible. Esta aplicación debe ejecutarse dentro de Miro.');
      }

      // Obtener información del board actual
      const boardInfo = await window.miro.board.getInfo();
      const boardId = boardInfo.id;

      // Obtener todas las tarjetas del tablero
      const fetchedCards = await window.miro.board.get<Card>({ type: 'card' });
      
      // Obtener frames para asociar tarjetas con timelines
      const frames = await window.miro.board.get<Frame>({ type: 'frame' });
      
      // Mapear a nuestro formato extendido con todos los campos requeridos por n8n
      const cardDetails: ExtendedCard[] = fetchedCards.map((card) => {
        // Encontrar el frame que contiene esta tarjeta
        const containingFrame = frames.find(frame => {
          // Verificar si la tarjeta está dentro del frame
          return card.x >= frame.x && 
                 card.x <= frame.x + frame.width &&
                 card.y >= frame.y && 
                 card.y <= frame.y + frame.height;
        });

        // Extraer assigneeId si existe
        let assigneeId = null;
        if (card.assignee && typeof card.assignee === 'object' && card.assignee !== null) {
          if ('id' in card.assignee) {
            assigneeId = String(card.assignee.id);
          }
        }

        return {
          id: card.id,
          title: card.title || 'Sin título',
          startDate: card.startDate || 'No establecida',
          dueDate: card.dueDate || 'No establecida',
          description: card.description || 'Sin descripción',
          assignee: card.assignee && typeof card.assignee === 'object' && card.assignee !== null && 'name' in card.assignee ? String(card.assignee.name) : 'Sin asignado',
          frameId: containingFrame?.id || null,
          frameName: containingFrame?.title || null,
          // Campos adicionales para la API
          assigneeId: assigneeId
        };
      });

      console.log('Tarjetas obtenidas:', cardDetails);
      setCards(cardDetails);
      setShowResults(true);

      // Enviar webhook a n8n notificando que se actualizaron las tarjetas
      try {
        await fetch('/api/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Secret': process.env.NEXT_PUBLIC_WEBHOOK_SECRET || '',
          },
          body: JSON.stringify({
            event: 'cards_updated',
            boardId: boardId,
            cards: cardDetails.map(card => ({
              id: card.id,
              title: card.title,
              description: card.description,
              start: card.startDate,
              end: card.dueDate,
              assigneeId: card.assigneeId,
              frameId: card.frameId,
              frameName: card.frameName
            }))
          }),
        });
        console.log('Webhook enviado a n8n');
      } catch (webhookError) {
        console.warn('Error enviando webhook:', webhookError);
        // No fallar la operación principal si el webhook falla
      }
    } catch (error) {
      console.error('Error al obtener tarjetas:', error);
      setError('Error al obtener tarjetas. Verifica que estás dentro de Miro.');
    } finally {
      setLoading(false);
    }
  };

  // Función mejorada para obtener tarjetas de timeline
  const fetchTimelineCards = async () => {
    setLoading(true);
    setError(null);
    try {
      if (typeof window === 'undefined' || !window.miro) {
        throw new Error('Miro SDK no disponible. Esta aplicación debe ejecutarse dentro de Miro.');
      }

      // Obtener información del board actual
      const boardInfo = await window.miro.board.getInfo();
      const boardId = boardInfo.id;

      // Obtener todos los frames del tablero
      const frames = await window.miro.board.get<Frame>({ type: 'frame' });
      
      // Filtrar frames que contengan "Timeline" en el título
      const timelineFrames = frames.filter(frame => 
        frame.title && frame.title.toLowerCase().includes('timeline')
      );

      if (timelineFrames.length === 0) {
        setError('No se encontraron frames de Timeline en el board.');
        return;
      }

      // Obtener todas las tarjetas
      const allCards = await window.miro.board.get<Card>({ type: 'card' });
      
      // Filtrar tarjetas que estén dentro de frames de timeline
      const timelineCards: ExtendedCard[] = [];
      
      for (const frame of timelineFrames) {
        const cardsInFrame = allCards.filter(card => {
          return card.x >= frame.x && 
                 card.x <= frame.x + frame.width &&
                 card.y >= frame.y && 
                 card.y <= frame.y + frame.height;
        });

        cardsInFrame.forEach(card => {
          // Extraer assigneeId si existe
          let assigneeId = null;
          if (card.assignee && typeof card.assignee === 'object' && card.assignee !== null) {
            if ('id' in card.assignee) {
              assigneeId = String(card.assignee.id);
            }
          }

          timelineCards.push({
            id: card.id,
            title: card.title || 'Sin título',
            startDate: card.startDate || 'No establecida',
            dueDate: card.dueDate || 'No establecida',
            description: card.description || 'Sin descripción',
            assignee: card.assignee && typeof card.assignee === 'object' && card.assignee !== null && 'name' in card.assignee ? String(card.assignee.name) : 'Sin asignado',
            frameId: frame.id,
            frameName: frame.title,
            assigneeId: assigneeId
          });
        });
      }

      console.log('Tarjetas de timeline obtenidas:', timelineCards);
      setCards(timelineCards);
      setShowResults(true);

      // Enviar webhook específico para timeline
      try {
        await fetch('/api/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Secret': process.env.NEXT_PUBLIC_WEBHOOK_SECRET || '',
          },
          body: JSON.stringify({
            event: 'timeline_cards_updated',
            boardId: boardId,
            cards: timelineCards.map(card => ({
              id: card.id,
              title: card.title,
              description: card.description,
              start: card.startDate,
              end: card.dueDate,
              assigneeId: card.assigneeId,
              frameId: card.frameId,
              frameName: card.frameName
            }))
          }),
        });
        console.log('Webhook de timeline enviado a n8n');
      } catch (webhookError) {
        console.warn('Error enviando webhook de timeline:', webhookError);
      }

    } catch (error) {
      console.error('Error al obtener tarjetas de timeline:', error);
      setError('Error al obtener tarjetas de timeline. Verifica que estás dentro de Miro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800">
      <div className="absolute inset-0 bg-black/20"></div>
      <div className="relative z-10">
        <div className="container mx-auto px-4 py-6 max-w-6xl">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-white mb-3 tracking-tight">
              Miro Cards
              <span className="bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent"> Manager</span>
            </h1>
            <p className="text-base text-white/80 max-w-xl mx-auto leading-relaxed">
              Gestiona y visualiza las tarjetas de tu board de Miro
            </p>
            {!miroReady && (
              <div className="mt-4 inline-flex items-center px-3 py-2 bg-amber-500/20 backdrop-blur-sm border border-amber-400/30 text-amber-200 rounded-full text-sm">
                ⚠️ Conectando con Miro...
              </div>
            )}
          </div>
      
          {/* Action Button */}
          <div className="flex justify-center mb-8">
            <div className="flex gap-4">
              <button 
                onClick={fetchCardDetails}
                disabled={loading || !miroReady}
                className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-xl shadow-lg hover:shadow-cyan-500/25 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105"
              >
                {loading ? 'Cargando...' : 'Obtener Tarjetas'}
              </button>
              
              <button 
                onClick={fetchTimelineCards}
                disabled={loading || !miroReady}
                className="px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold rounded-xl shadow-lg hover:shadow-purple-500/25 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105"
              >
                {loading ? 'Cargando...' : 'Timeline Cards'}
              </button>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-8 mx-auto max-w-2xl">
              <div className="bg-red-500/10 backdrop-blur-sm border border-red-400/30 rounded-2xl p-6">
                <div className="flex items-center">
                  <span className="text-red-400 mr-3 text-xl">❌</span>
                  <p className="text-red-200 font-medium">{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Results Section */}
          {showResults && (
            <div className="mt-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
                <h2 className="text-2xl font-bold text-white">
                  {cards.length > 0 ? (
                    <span className="flex items-center">
                      <span className="bg-gradient-to-r from-cyan-400 to-blue-400 text-white text-xs font-bold mr-2 px-2 py-1 rounded-full shadow-lg">
                        {cards.length}
                      </span>
                      Tarjetas encontradas
                    </span>
                  ) : (
                    <span className="text-white/60">No se encontraron tarjetas</span>
                  )}
                </h2>
                {cards.length > 0 && (
                  <div className="flex items-center text-white/60 bg-white/10 backdrop-blur-sm rounded-full px-3 py-1 border border-white/20 text-sm">
                    🕐 {new Date().toLocaleTimeString()}
                  </div>
                )}
              </div>
            
              {cards.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {cards.map((card, index) => (
                    <div 
                      key={card.id} 
                      className="bg-white/10 backdrop-blur-lg rounded-xl border border-white/20 hover:border-white/40 transition-all duration-300 hover:scale-102 shadow-lg hover:shadow-cyan-500/10"
                    >
                      <div className="p-4">
                        {/* Card Header */}
                        <div className="flex items-start justify-between mb-3">
                          <h3 className="text-lg font-bold text-white leading-tight flex-1">
                            {card.title}
                          </h3>
                          <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium bg-cyan-500/20 text-cyan-300 ml-2">
                            Card
                          </span>
                        </div>
                        
                        {/* Description */}
                        {card.description !== 'Sin descripción' && (
                          <div className="mb-3">
                            <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                              <p className="text-white/80 text-sm leading-relaxed line-clamp-2">
                                {card.description}
                              </p>
                            </div>
                          </div>
                        )}
                        
                        {/* Card Details */}
                        <div className="space-y-2">
                          <div className="flex items-center text-sm">
                            <div className="flex items-center justify-center w-5 h-5 bg-emerald-500/20 rounded-lg mr-2">
                              <span className="text-emerald-400 text-xs">📅</span>
                            </div>
                            <span className="text-white/60 mr-2">Inicio:</span>
                            <span className="text-white font-medium text-sm">
                              {card.startDate === 'No establecida' ? (
                                <span className="text-white/40">No establecida</span>
                              ) : (
                                card.startDate
                              )}
                            </span>
                          </div>
                          
                          <div className="flex items-center text-sm">
                            <div className="flex items-center justify-center w-5 h-5 bg-rose-500/20 rounded-lg mr-2">
                              <span className="text-rose-400 text-xs">⏰</span>
                            </div>
                            <span className="text-white/60 mr-2">Fin:</span>
                            <span className="text-white font-medium text-sm">
                              {card.dueDate === 'No establecida' ? (
                                <span className="text-white/40">No establecida</span>
                              ) : (
                                card.dueDate
                              )}
                            </span>
                          </div>
                          
                          <div className="flex items-center text-sm">
                            <div className="flex items-center justify-center w-5 h-5 bg-violet-500/20 rounded-lg mr-2">
                              <span className="text-violet-400 text-xs">👤</span>
                            </div>
                            <span className="text-white/60 mr-2">Asignado:</span>
                            <span className="text-white font-medium text-sm">
                              {card.assignee === 'Sin asignado' ? (
                                <span className="text-white/40">Sin asignado</span>
                              ) : (
                                card.assignee
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      {/* Card Footer */}
                      <div className="px-4 py-2 bg-white/5 border-t border-white/10 rounded-b-xl">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/40 font-mono">
                            {card.id.substring(0, 8)}...
                          </span>
                          <button className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors duration-200">
                            Ver más
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-white/10 backdrop-blur-lg rounded-2xl mb-4 border border-white/20">
                    <span className="text-white/60 text-2xl">📋</span>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2">No hay tarjetas disponibles</h3>
                  <p className="text-white/60 max-w-md mx-auto">Haz clic en el botón superior para obtener las tarjetas de tu board de Miro.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}