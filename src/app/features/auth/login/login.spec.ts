import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { environment } from '../../../../enviroments/enviroment';
import { NotificationService } from '../../../core/services/notification.service';
import { Login } from './login';
import { RecaptchaLoader } from './recaptcha';

describe('Login con reCAPTCHA v2', () => {
  const originalUseMockAuth = environment.useMockAuth;
  const originalSiteKey = environment.recaptchaSiteKey;
  const credentials = { email: 'usuario@example.com', password: 'Clave123!' };
  let callbacks: { callback: (token: string) => void; 'expired-callback': () => void };
  const reset = vi.fn();
  const notify = { error: vi.fn() };

  beforeEach(() => {
    environment.useMockAuth = false;
    environment.recaptchaSiteKey = 'clave-publica-de-prueba';
    reset.mockClear();
    notify.error.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: NotificationService, useValue: notify },
        { provide: RecaptchaLoader, useValue: { load: () => Promise.resolve({
          render: (_element: HTMLElement, options: typeof callbacks) => { callbacks = options; return 0; },
          reset,
        }) } },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    environment.useMockAuth = originalUseMockAuth;
    environment.recaptchaSiteKey = originalSiteKey;
  });

  it.each([
    [400, 'Verificación reCAPTCHA no válida. Inténtalo de nuevo'],
    [401, 'Credenciales inválidas.'],
    [403, 'Tu cuenta está desactivada.'],
    [503, 'No pudimos validar el reCAPTCHA. Inténtalo en unos minutos'],
  ])('envía el token una vez y reinicia el widget después de HTTP %s', async (status, message) => {
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance.form.setValue(credentials);
    fixture.detectChanges();
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    const login = `${environment.apiBackendUrl}/auth/login`;
    const http = TestBed.inject(HttpTestingController);

    expect(button.disabled).toBe(true);
    fixture.componentInstance.submit();
    http.expectNone(login);

    callbacks.callback('token-vencido');
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
    callbacks['expired-callback']();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);

    callbacks.callback('token-para-el-envio');
    fixture.componentInstance.submit();
    const request = http.expectOne({ method: 'POST', url: login });
    expect(request.request.body).toEqual({ ...credentials, recaptchaToken: 'token-para-el-envio' });
    request.flush({ message }, { status, statusText: 'Error de inicio de sesión' });
    fixture.detectChanges();

    expect(notify.error).toHaveBeenCalledWith(message);
    expect(reset).toHaveBeenCalledWith(0);
    expect(button.disabled).toBe(true);
    fixture.componentInstance.submit();
    http.expectNone(login);
  });

  it('conserva el login real bloqueado si falta la clave pública', () => {
    environment.recaptchaSiteKey = '';
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
  });
});
