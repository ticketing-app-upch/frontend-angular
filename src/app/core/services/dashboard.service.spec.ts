import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../enviroments/enviroment';
import { AuthService } from '../auth/auth.service';
import { SalesReport } from '../models/dashboard.model';
import { DashboardService } from './dashboard.service';

describe('Panel del organizador con la API', () => {
  const originalUseMock = environment.useMock;
  const base = environment.apiBackendUrl;

  beforeEach(() => {
    environment.useMock = false;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: {} }],
    });
  });

  afterEach(() => {
    environment.useMock = originalUseMock;
    TestBed.inject(HttpTestingController).verify();
  });

  it('agrega ventas confirmadas y pondera el aforo general por capacidad', async () => {
    const report = (capacity: number, sold: number, revenue: number): SalesReport => ({
      summary: { totalCapacity: capacity, ticketsSold: sold, totalRevenue: revenue },
      zones: [{ id: 'a', name: 'General', capacity, ticketsSold: sold, availableCapacity: capacity - sold, revenue }],
    });
    const pending = firstValueFrom(TestBed.inject(DashboardService).stats('12'));
    const http = TestBed.inject(HttpTestingController);
    const event = { startsAt: '2026-12-05T20:00:00Z', zones: [{ id: 'a', price: 50 }] };
    http.expectOne(`${base}/organizers/12/events`).flush([
      { ...event, id: '1', name: 'Evento pequeño', status: 'AGOTADO' },
      { ...event, id: '2', name: 'Evento grande', status: 'PUBLICADO' },
      { ...event, id: '3', name: 'En revisión', status: 'PENDIENTE' },
    ]);
    http.expectOne(`${base}/events/1/sales-report`).flush(report(20, 20, 450));
    http.expectOne(`${base}/events/2/sales-report`).flush(report(80, 20, 700));
    http.expectNone(`${base}/events/3/sales-report`);

    const stats = await pending;
    expect(stats.totalRevenue).toBe(1150);
    expect(stats.totalTicketsSold).toBe(40);
    expect(stats.totalCapacity).toBe(100);
    expect(stats.averageOccupancy).toBe(0.4);
    expect(stats.byEvent.map(row => [row.eventId, row.occupancy])).toEqual([['2', 0.25], ['1', 1]]);
    expect(stats.byZone?.map(row => row.sold)).toEqual([20, 20]);
  });

  it('entrega aforo y ocupación en cero cuando no hay eventos publicados', async () => {
    const pending = firstValueFrom(TestBed.inject(DashboardService).stats('12'));
    TestBed.inject(HttpTestingController).expectOne(`${base}/organizers/12/events`).flush([]);
    expect(await pending).toMatchObject({ totalCapacity: 0, averageOccupancy: 0, byZone: [], byEvent: [] });
  });
});
