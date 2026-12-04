export type EventCategory =
  | 'CONCIERTO'
  | 'TEATRO'
  | 'DEPORTE'
  | 'CONFERENCIA'
  | 'FESTIVAL';

export type EventStatus = 'BORRADOR' | 'PENDIENTE' | 'RECHAZADO' | 'PUBLICADO' | 'AGOTADO' | 'FINALIZADO';

export interface Zone {
  id: string;
  name: string;
  /** Precio publicado por entrada en soles (PEN); fijo durante Demo 3. */
  price: number;
  capacity: number;
  sold: number;
  /** Saldos históricos anteriores al registro de órdenes. */
  openingSold?: number;
  openingRevenue?: number;
}

export interface EventItem {
  id: string;
  name: string;
  description: string;
  category: EventCategory;
  status: EventStatus;
  venue: string;
  city: string;
  /** ISO string. */
  startsAt: string;
  publishedAt?: string;
  rejectionReason?: string;
  queueEnabled?: boolean;
  purchasesEnabled?: boolean;
  purchasesEnabledAt?: string;
  soldOutAt?: string;
  /** Capacidad física declarada del recinto. */
  venueCapacity?: number;
  imageUrl: string;
  /** Portada panorámica JPG cargada por el organizador para el detalle. */
  bannerUrl?: string;
  /** Fotografía distinta para la sección «La experiencia» del detalle. */
  secondaryBannerUrl?: string;
  organizerId: string;
  /** Máximo de entradas por transacción. */
  maxPerOrder: number;
  zones: Zone[];
}

export interface EventCapacity {
  total: number;
  sold: number;
  available: number;
  /** 0..1 */
  ratio: number;
}

export function occupancyRatio(sold: number, capacity: number): number {
  return capacity > 0 ? sold / capacity : 0;
}

/** Incluye eventos publicados que el backend muestra como agotados o finalizados. */
export function hasSalesReport(event: EventItem): boolean {
  return ['PUBLICADO', 'AGOTADO', 'FINALIZADO'].includes(event.status);
}

export function computeCapacity(event: Pick<EventItem, 'zones'>): EventCapacity {
  const total = event.zones.reduce((acc, z) => acc + z.capacity, 0);
  const sold = event.zones.reduce((acc, z) => acc + z.sold, 0);
  const available = Math.max(0, total - sold);
  return { total, sold, available, ratio: occupancyRatio(sold, total) };
}
