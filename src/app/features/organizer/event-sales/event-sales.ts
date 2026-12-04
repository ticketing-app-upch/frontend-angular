import { CurrencyPipe, DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/auth/auth.service';
import { map, switchMap, throwError } from 'rxjs';
import { EventItem, hasSalesReport, occupancyRatio } from '../../../core/models/event.model';
import { SalesReport } from '../../../core/models/dashboard.model';
import { DashboardService } from '../../../core/services/dashboard.service';
import { EventService } from '../../../core/services/event.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'tkt-event-sales',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, PercentPipe, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './event-sales.html',
  styleUrls: ['./event-sales.scss', '../../../shared/responsive-metrics-table.scss'],
})
export class EventSales {
  private readonly auth = inject(AuthService);
  private readonly events = inject(EventService);
  private readonly dashboard = inject(DashboardService);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly notify = inject(NotificationService);
  readonly confirming = signal(false);
  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly event = signal<EventItem | null>(null);
  readonly report = signal<SalesReport | null>(null);
  readonly error = signal('El reporte solo está disponible para tus eventos publicados.');
  readonly occupancyRatio = occupancyRatio;

  constructor() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.events.getById(id).pipe(
      switchMap(event => event.organizerId === this.auth.user()?.id && hasSalesReport(event)
        ? this.dashboard.salesReport(event).pipe(map(report => ({ event, report })))
        : throwError(() => new Error(this.error()))),
      takeUntilDestroyed(this.destroy),
    ).subscribe({
      next: ({ event, report }) => {
        this.event.set(event);
        this.report.set(report);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err?.error?.message ?? (err instanceof Error && !('status' in err)
          ? err.message : 'No se pudo cargar el reporte de ventas.'));
        this.loading.set(false);
      },
    });
  }
  enablePurchases(): void {
    const event = this.event();
    if (event?.status !== 'PUBLICADO' || !event.queueEnabled || event.purchasesEnabled || this.busy()) return;
    this.busy.set(true);
    this.events.enablePurchases(event.id).subscribe({
      next: updated => { this.event.set(updated); this.confirming.set(false); this.busy.set(false); this.notify.success('Compras habilitadas'); },
      error: err => { this.busy.set(false); this.notify.error(err?.error?.message ?? err?.message ?? 'No se pudieron habilitar las compras.'); },
    });
  }
}
