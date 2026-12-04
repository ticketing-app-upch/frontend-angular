import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { EventService } from '../../../core/services/event.service';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { EventItem, hasSalesReport } from '../../../core/models/event.model';
import { epicEnabled } from '../../../core/demo-scope';
import { EmptyState } from '../../../shared/empty-state/empty-state';

@Component({
  selector: 'tkt-event-manage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatChipsModule,
    EmptyState,
  ],
  templateUrl: './event-manage.html',
  styleUrl: './event-manage.scss',
})
export class EventManage {
  readonly epicEnabled = epicEnabled;
  readonly hasSalesReport = hasSalesReport;
  private events = inject(EventService);
  private auth = inject(AuthService);
  private notify = inject(NotificationService);

  readonly loading = signal(true);
  readonly items = signal<EventItem[]>([]);
  imageError(event: Event, item: EventItem): void {
    const image = event.target as HTMLImageElement;
    if (item.imageUrl && !image.src.endsWith(item.imageUrl)) image.src = item.imageUrl;
    else if (!image.src.endsWith('/recintos/demo3/recinto-prueba.svg')) image.src = '/recintos/demo3/recinto-prueba.svg';
  }
  status(ev: EventItem): string {
    if (ev.status === 'PENDIENTE' && Date.parse(ev.startsAt) <= Date.now()) return 'Vencido';
    return ({ PENDIENTE: 'Pendiente de aprobación', PUBLICADO: 'Publicado', RECHAZADO: 'Rechazado', AGOTADO: 'Agotado', FINALIZADO: 'Finalizado', BORRADOR: 'Borrador' })[ev.status];
  }

  constructor() {
    const id = this.auth.user()?.id ?? '';
    this.events.listByOrganizer(id).subscribe({
      next: (list) => {
        this.items.set(
          [...list].sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
        );
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notify.error('No se pudieron cargar tus eventos.');
      },
    });
  }
}
