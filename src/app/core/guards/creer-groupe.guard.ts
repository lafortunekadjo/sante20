import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * « Créer un groupe » pour quelqu'un qui n'a encore aucun 2-0 : l'assistant (3 écrans courts, qui finit sur l'invitation des joueurs)
 * remplace le long formulaire. Celui qui a déjà un 2-0 garde le formulaire pour en ajouter un autre.
 */
export const CreerGroupeGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.getMesGroupes().pipe(
    map(() => auth.estSansGroupe() ? router.createUrlTree(['/bienvenue'], { queryParams: { creer: 1 } }) : true),
    catchError(() => of(true))
  );
};
