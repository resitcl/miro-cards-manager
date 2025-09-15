import { Card as MiroCard } from '@mirohq/websdk-types';

// Interfaz para los detalles de tarjeta extendidos
export interface ExtendedCard {
  id: string;
  title: string;
  startDate?: string;
  dueDate?: string;
  description?: string;
  assignee?: string;
  frameId?: string;
  frameName?: string;
}

// Extendiendo la interfaz Card para incluir startDate y dueDate
declare module '@mirohq/websdk-types' {
  interface CardAssignee {
    name: string;
  }
  
  interface Card extends MiroCard {
    startDate?: string; // Formato YYYY-MM-DD
    dueDate?: string;   // Formato YYYY-MM-DD
    assignee?: CardAssignee;
  }
}

declare global {
  interface Window {
    miro: {
      board: {
        ui: {
          on: (event: string, callback: (event: any) => void) => void;
          openPanel: (options: { url: string }) => Promise<void>;
        };
        get: <T>(options: { type: string, frameId?: string }) => Promise<T[]>;
        on: (event: string, callback: () => void) => void;
      };
    };
  }
}