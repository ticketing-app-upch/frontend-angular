import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CurrencyPipe, DecimalPipe, PercentPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ZonePerformance } from '../../../core/models/dashboard.model';
import { occupancyRatio } from '../../../core/models/event.model';
import { zonePrice } from '../../../core/models/ticketing-rules';
import { csvCell, downloadFile } from '../../../shared/event-actions';

@Component({
  selector: 'tkt-zone-insights',
  imports: [CurrencyPipe, DecimalPipe, PercentPipe, FormsModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="insights">
      <div class="heading"><h2>Ventas y aforo por zona</h2>
        <button mat-stroked-button (click)="exportCsv()" [disabled]="!filtered().length"><mat-icon>download</mat-icon> Exportar CSV</button></div>
      <label class="event-filter">Evento <select [ngModel]="eventId()" (ngModelChange)="eventId.set($event)"><option value="">Todos mis eventos</option>@for (event of events(); track event.id) { <option [value]="event.id">{{ event.name }}</option> }</select></label>
      @if (!rows().length) { <p>Sin ventas por zona para mostrar.</p> }
      <div class="zone-grid">
        @for (row of filtered(); track row.eventId + row.zoneId) {
          @let occupancy = occupancyRatio(row.sold, row.capacity);
          @let selectedZone = selectedKey() === row.eventId + ':' + row.zoneId;
          <button type="button" class="zone-card" [class.selected]="selectedZone"
            [disabled]="row.basePrice === undefined" [attr.aria-pressed]="selectedZone" (click)="select(row)">
            <span class="zone-head">
              <span class="event-name">{{ row.eventName }}</span>
              <strong class="zone-name">{{ row.zoneName }}</strong>
            </span>
            <span class="zone-occupancy">
              <span class="occupancy" [style.--fill]="occupancy * 100 + '%'">
                <span class="occupancy-value">{{ occupancy | percent: '1.0-2' }}</span>
              </span>
              <span class="metric">
                <span class="metric-label">Aforo vendido</span>
                <span class="ticket-count">{{ row.sold | number }} / {{ row.capacity | number }}</span>
                <span class="metric-label">entradas</span>
              </span>
            </span>
            <span class="metric revenue">
              <span class="metric-label">Recaudación</span>
              <b>{{ row.revenue | currency: 'PEN' : 'symbol-narrow' : '1.2-2' }}</b>
            </span>
            @if (row.basePrice !== undefined) {
              <span class="price-note">
                {{ row.currentPrice | currency: 'PEN' : 'symbol-narrow' }}
                @if (row.priceReason) { · {{ row.priceReason }} }
              </span>
              <span class="explore">Simular este sector ↗</span>
            }
          </button>
        }
      </div>
      @if (selected(); as row) {
        <section class="lab" aria-labelledby="lab-title">
          <div><span class="eyebrow">PRICE LAB / ESCENARIO HIPOTÉTICO</span><h3 id="lab-title">{{ row.zoneName }} · ¿Qué pasaría si…?</h3><p>El precio de las entradas ya compradas nunca cambia. Este laboratorio no guarda cambios.</p>
            <label>Entradas vendidas: <b>{{ simulatedSold() }} de {{ row.capacity }}</b><input type="range" min="0" [max]="row.capacity" step="1" [ngModel]="simulatedSold()" (ngModelChange)="simulatedSold.set(+$event)" /></label>
            <label>Días hasta el evento: <b>{{ days() }}</b><input type="range" min="0" max="60" step="1" [ngModel]="days()" (ngModelChange)="days.set(+$event)" /></label>
            <label>Días desde publicación: <b>{{ age() }}</b><input type="range" min="0" max="90" step="1" [ngModel]="age()" (ngModelChange)="age.set(+$event)" /></label>
          </div>
          <output aria-live="polite"><span>Precio estimado por entrada</span><strong>{{ simulation()?.unitPrice | currency:'PEN':'symbol-narrow' }}</strong><b>{{ simulation()?.note }}</b><small>Precio publicado: {{ row.basePrice | currency:'PEN':'symbol-narrow' }}</small><button mat-button (click)="select(row)">Restaurar escenario actual</button></output>
        </section>
      }
      <details><summary>¿Cómo se calcula el precio?</summary><p>+20% si queda menos del 15% del aforo o faltan menos de 3 días. −10% si lleva más de 30 días publicado y vendió menos del 10%. Si coinciden, tiene prioridad el incremento; no se acumulan ajustes.</p></details>
    </section>
  `,
  styleUrl: './zone-insights.scss',
})
export class ZoneInsights {
  readonly occupancyRatio = occupancyRatio;
  readonly rows = input<ZonePerformance[]>([]);
  readonly eventId = signal('');
  readonly selectedKey = signal('');
  readonly simulatedSold = signal(0);
  readonly days = signal(10);
  readonly age = signal(0);
  readonly events = computed(() => Array.from(new Map(this.rows().map(r => [r.eventId, { id: r.eventId, name: r.eventName }])).values()));
  readonly filtered = computed(() => this.rows().filter(r => !this.eventId() || r.eventId === this.eventId()));
  readonly selected = computed(() => this.filtered().find(r => r.eventId + ':' + r.zoneId === this.selectedKey()));
  readonly simulation = computed(() => {
    const row = this.selected(); if (row?.basePrice === undefined) return null;
    const now = Date.now();
    return zonePrice({ startsAt: new Date(now + this.days() * 86400000).toISOString(), publishedAt: new Date(now - this.age() * 86400000).toISOString() },
      { id: row.zoneId, name: row.zoneName, price: row.basePrice, capacity: row.capacity, sold: this.simulatedSold() }, now);
  });
  select(row: ZonePerformance): void {
    if (row.basePrice === undefined) return;
    this.selectedKey.set(row.eventId + ':' + row.zoneId); this.simulatedSold.set(row.sold);
    this.days.set(Math.max(0, Math.min(60, Math.ceil((Date.parse(row.startsAt) - Date.now()) / 86400000))));
    this.age.set(row.publishedAt ? Math.max(0, Math.min(90, Math.floor((Date.now() - Date.parse(row.publishedAt)) / 86400000))) : 0);
  }
  exportCsv(): void {
    const records = [['Evento', 'Zona', 'Capacidad', 'Vendidas', 'Aforo vendido (%)', 'Disponibles', 'Recaudación', 'Precio publicado', 'Precio actual'],
      ...this.filtered().map(r => [r.eventName, r.zoneName, r.capacity, r.sold, (occupancyRatio(r.sold, r.capacity) * 100).toFixed(2),
        r.capacity - r.sold, r.revenue.toFixed(2), r.basePrice?.toFixed(2) ?? '', r.currentPrice?.toFixed(2) ?? ''])];
    // "sep=," le indica a Excel el delimitador a usar sin importar el separador
    // regional configurado (en instalaciones en espa\u00F1ol suele ser ";"), evitando
    // que vuelque toda la fila sin dividir en columnas.
    const csv = '\uFEFF' + 'sep=,\r\n' + records.map(row => row.map(csvCell).join(',')).join('\r\n');
    downloadFile(csv, 'aforo-zonas.csv', 'text/csv;charset=utf-8');
  }
}
