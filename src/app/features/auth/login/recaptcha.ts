import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injectable,
  afterNextRender, inject, output, signal, viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { environment } from '../../../../enviroments/enviroment';

interface RecaptchaApi {
  render(element: HTMLElement, options: {
    sitekey: string;
    size: 'normal' | 'compact';
    callback: (token: string) => void;
    'expired-callback': () => void;
    'error-callback': () => void;
  }): number;
  reset(id: number): void;
}

type RecaptchaWindow = Window & { grecaptcha?: RecaptchaApi; tktRecaptchaReady?: () => void };

@Injectable({ providedIn: 'root' })
export class RecaptchaLoader {
  private readonly document = inject(DOCUMENT);
  private pending?: Promise<RecaptchaApi>;

  load(): Promise<RecaptchaApi> {
    return this.pending ??= this.loadScript().catch((error) => {
      this.pending = undefined;
      throw error;
    });
  }

  private loadScript(): Promise<RecaptchaApi> {
    const browser = this.document.defaultView as RecaptchaWindow;
    return new Promise((resolve, reject) => {
      const script = this.document.createElement('script');
      const cleanup = () => {
        browser.clearTimeout(timeout);
        delete browser.tktRecaptchaReady;
        script.onerror = null;
      };
      const fail = () => {
        cleanup();
        script.remove();
        reject(new Error('No se pudo cargar reCAPTCHA.'));
      };
      const timeout = browser.setTimeout(fail, 12_000);
      browser.tktRecaptchaReady = () => {
        const api = browser.grecaptcha;
        if (!api?.render) {
          fail();
          return;
        }
        cleanup();
        resolve(api);
      };
      script.src = 'https://www.google.com/recaptcha/api.js?onload=tktRecaptchaReady&render=explicit&hl=es';
      script.async = true;
      script.onerror = fail;
      this.document.head.append(script);
    });
  }
}

@Component({
  selector: 'tkt-login-recaptcha',
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #challenge class="challenge"></div>
    @switch (state()) {
      @case ('loading') { <p role="status">Cargando reCAPTCHA…</p> }
      @case ('missing-key') { <p role="alert">La verificación reCAPTCHA todavía no está configurada.</p> }
      @case ('expired') { <p role="status">La verificación venció. Marca la casilla de nuevo.</p> }
      @case ('error') {
        <p role="alert">No se pudo cargar la verificación reCAPTCHA.</p>
        <button mat-button type="button" (click)="start()">Reintentar verificación</button>
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; text-align: center; }
    .challenge { display: flex; justify-content: center; zoom: .9; }
    p { margin: .4rem 0 0; font-size: .875rem; }
  `,
})
export class LoginRecaptcha {
  private readonly loader = inject(RecaptchaLoader);
  private readonly destroy = inject(DestroyRef);
  private readonly challenge = viewChild.required<ElementRef<HTMLElement>>('challenge');
  private widget?: { api: RecaptchaApi; id: number };

  readonly state = signal<'loading' | 'ready' | 'missing-key' | 'expired' | 'error'>('loading');
  readonly tokenChange = output<string | null>();

  constructor() {
    afterNextRender(() => void this.start());
  }

  async start(): Promise<void> {
    if (!environment.recaptchaSiteKey) {
      this.state.set('missing-key');
      return;
    }
    if (this.widget) {
      this.reset();
      return;
    }
    this.state.set('loading');
    try {
      const api = await this.loader.load();
      if (this.destroy.destroyed) return;
      const element = this.challenge().nativeElement;
      const id = api.render(element, {
        sitekey: environment.recaptchaSiteKey,
        size: element.clientWidth < 304 ? 'compact' : 'normal',
        callback: (token) => this.update('ready', token),
        'expired-callback': () => this.update('expired'),
        'error-callback': () => this.update('error'),
      });
      this.widget = { api, id };
      if (this.state() === 'loading') this.state.set('ready');
    } catch {
      this.update('error');
    }
  }

  reset(): void {
    const widget = this.widget;
    this.update('ready');
    widget?.api.reset(widget.id);
  }

  private update(state: 'ready' | 'expired' | 'error', token: string | null = null): void {
    if (this.destroy.destroyed) return;
    this.state.set(state);
    this.tokenChange.emit(token);
  }
}
