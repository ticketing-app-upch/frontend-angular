import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { roleHome } from '../../../core/auth/role-home';
import { PASSWORD_PATTERN } from '../../../core/auth/password-policy';
import { DEMO_CREDENTIALS } from '../../../core/mock/mock-data';
import { environment } from '../../../../enviroments/enviroment';
import { LoginRecaptcha } from './recaptcha';

@Component({
  selector: 'tkt-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    LoginRecaptcha,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private notify = inject(NotificationService);
  private readonly destroy = inject(DestroyRef);
  private readonly captcha = viewChild(LoginRecaptcha);

  readonly sessionExpired = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('reason') === 'expired')),
    { initialValue: this.route.snapshot.queryParamMap.get('reason') === 'expired' },
  );
  readonly loading = signal(false);
  readonly hide = signal(true);
  readonly showDemoAccess = environment.useMockAuth;
  readonly captchaRequired = !this.showDemoAccess || !!environment.recaptchaSiteKey;
  readonly captchaToken = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
  });

  fill(kind: 'ORGANIZER' | 'CLIENT' | 'ADMIN'): void {
    this.form.patchValue(DEMO_CREDENTIALS[kind]);
  }

  submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    const token = this.captchaToken();
    if (this.captchaRequired && !token) return;

    this.loading.set(true);
    this.captchaToken.set(null);
    this.auth.login({
      ...this.form.getRawValue(),
      ...(token ? { recaptchaToken: token } : {}),
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (res) => {
        this.notify.success('Inicio de sesión correcto.');
        const redirect = this.route.snapshot.queryParamMap.get('redirect');
        this.router.navigateByUrl(redirect?.startsWith('/') && !redirect.startsWith('//') ? redirect : roleHome(res.user.role));
      },
      error: (err) => {
        this.captcha()?.reset();
        this.loading.set(false);
        const fallback = err?.status === 400
          ? 'Verificación reCAPTCHA no válida. Inténtalo de nuevo'
          : err?.status === 503
            ? 'No pudimos validar el reCAPTCHA. Inténtalo en unos minutos'
            : 'No se pudo iniciar sesión.';
        this.notify.error(err?.error?.message ?? fallback);
      },
    });
  }
}
