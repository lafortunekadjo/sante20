import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs';
import { AuthService } from '../services/auth.service';

/** Réserve une page aux utilisateurs connectés, sans condition de rôle (un nouvel utilisateur n'en a pas encore de significatif). */
export const AuthenticatedGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isUserReady$.pipe(
    take(1),
    map(() => auth.isLoggedIn() ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }))
  );
};
