import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, from, map, mergeMap, switchMap, toArray } from 'rxjs';
import { environment } from '../../../enviroments/enviroment';
import { mockError, mockResponse } from '../mock/mock-latency';
import { MockStore } from '../mock/mock-store';
import { roundMoney, zonePrice } from '../models/ticketing-rules';
import { EventItem, hasSalesReport, occupancyRatio } from '../models/event.model';
import {
  DashboardStats,
  EventPerformance,
  RevenuePoint,
  SalesReport,
} from '../models/dashboard.model';
import { TicketOrder } from '../models/ticket.model';
import { AuthService } from '../auth/auth.service';
import { EventService } from './event.service';

const MONTHS_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

interface EventSalesData {
  event: EventItem;
  report: SalesReport;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private store = inject(MockStore);
  private events = inject(EventService);
  private base = environment.apiBackendUrl;

  stats(organizerId: string): Observable<DashboardStats> {
    if (!environment.useMock) {
      return this.events.listByOrganizer(organizerId).pipe(
        switchMap(events => from(events.filter(hasSalesReport)).pipe(
          mergeMap(event => this.salesReport(event).pipe(map(report => ({ event, report }))), 4),
          toArray(),
        )),
        map(reports => this.summarize(reports, [])),
      );
    }
    if (!this.auth.isAdmin() && !(this.auth.isOrganizer() && this.auth.user()?.id === organizerId)) {
      return mockError('No tienes acceso a este panel.', 403);
    }
    const events = this.store.events.filter(
      event => event.organizerId === organizerId && hasSalesReport(event),
    );
    const eventIds = new Set(events.map((e) => e.id));
    const orders = this.store.orders.filter(
      (o) => eventIds.has(o.eventId) && o.status === 'CONFIRMADA',
    );
    const reports = events.map(event => ({ event, report: this.localReport(event, orders) }));
    return mockResponse(this.summarize(reports, this.buildRevenueSeries(orders)));
  }

  salesReport(event: EventItem): Observable<SalesReport> {
    if (!environment.useMock) {
      return this.http.get<SalesReport>(`${this.base}/events/${event.id}/sales-report`);
    }
    if (!this.auth.isOrganizer() || event.organizerId !== this.auth.user()?.id || !hasSalesReport(event)) {
      return mockError('El reporte solo está disponible para tus eventos publicados.', 403);
    }
    const orders = this.store.orders.filter(order => order.status === 'CONFIRMADA');
    return mockResponse(this.localReport(event, orders));
  }

  private localReport(event: EventItem, orders: TicketOrder[]): SalesReport {
    const lines = orders.filter(order => order.eventId === event.id).flatMap(order => order.lines);
    const zones = event.zones.map(zone => ({
      id: zone.id,
      name: zone.name,
      capacity: zone.capacity,
      availableCapacity: Math.max(0, zone.capacity - zone.sold),
      ticketsSold: zone.sold,
      revenue: roundMoney((zone.openingRevenue ?? 0) + lines
        .filter(line => line.zoneId === zone.id)
        .reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)),
    }));
    return {
      summary: {
        totalRevenue: roundMoney(zones.reduce((sum, zone) => sum + zone.revenue, 0)),
        ticketsSold: zones.reduce((sum, zone) => sum + zone.ticketsSold, 0),
        totalCapacity: zones.reduce((sum, zone) => sum + zone.capacity, 0),
      },
      zones,
    };
  }

  private summarize(reports: EventSalesData[], revenueSeries: RevenuePoint[]): DashboardStats {
    const byEvent: EventPerformance[] = reports.map(({ event, report: { summary } }) => ({
      eventId: event.id,
      eventName: event.name,
      startsAt: event.startsAt,
      capacity: summary.totalCapacity,
      sold: summary.ticketsSold,
      occupancy: occupancyRatio(summary.ticketsSold, summary.totalCapacity),
      revenue: summary.totalRevenue,
    })).sort((a, b) => b.revenue - a.revenue || a.startsAt.localeCompare(b.startsAt));

    const totalRevenue = round2(
      byEvent.reduce((acc, e) => acc + e.revenue, 0),
    );
    const totalTicketsSold = byEvent.reduce((acc, e) => acc + e.sold, 0);
    const totalCapacity = byEvent.reduce((acc, e) => acc + e.capacity, 0);

    return {
      totalRevenue,
      totalTicketsSold,
      totalCapacity,
      averageOccupancy: occupancyRatio(totalTicketsSold, totalCapacity),
      publishedEvents: reports.length,
      revenueSeries,
      byEvent,
      byZone: reports.flatMap(({ event, report }) => {
        const eventZones = new Map(event.zones.map(zone => [zone.id, zone]));
        return report.zones.map(zone => {
          const basePrice = eventZones.get(zone.id)?.price;
          const price = basePrice === undefined ? null : zonePrice(event, { ...zone, price: basePrice, sold: zone.ticketsSold });
          return {
            eventId: event.id, eventName: event.name, zoneId: zone.id, zoneName: zone.name,
            capacity: zone.capacity, sold: zone.ticketsSold, revenue: zone.revenue, basePrice,
            currentPrice: price?.unitPrice, priceReason: price?.note, startsAt: event.startsAt, publishedAt: event.publishedAt,
          };
        });
      }),
    };
  }

  /** Serie de los últimos 6 meses a partir de las órdenes. */
  private buildRevenueSeries(orders: TicketOrder[]): RevenuePoint[] {
    const now = new Date();
    const buckets: RevenuePoint[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ label: MONTHS_ES[d.getMonth()], revenue: 0, tickets: 0 });
    }
    const oldest = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    for (const order of orders) {
      const created = new Date(order.createdAt);
      if (created < oldest) continue;
      const idx =
        (created.getFullYear() - oldest.getFullYear()) * 12 +
        (created.getMonth() - oldest.getMonth());
      const bucket = buckets[idx];
      if (bucket) {
        bucket.revenue = round2(bucket.revenue + order.subtotal);
        bucket.tickets += order.lines.reduce((a, l) => a + l.quantity, 0);
      }
    }
    return buckets;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
