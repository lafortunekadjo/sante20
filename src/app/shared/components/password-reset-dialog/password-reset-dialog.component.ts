import { t } from '../../../core/i18n/traduire';
import { Component, Inject, Optional } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { AuthService } from '../../../core/services/auth.service';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-password-reset-dialog',
  imports: [CommonModule,
      MatCardModule,
      MatButtonModule,
      MatIconModule,
      MatTableModule,
      MatInputModule,
      MatFormFieldModule,
      MatSelectModule,
      MatCheckboxModule,
      MatPaginatorModule,
      MatSortModule,
      MatProgressSpinnerModule,
      MatDialogModule,
      FormsModule, 
      TranslateModule,
      ReactiveFormsModule],
  templateUrl: './password-reset-dialog.component.html',
  styleUrl: './password-reset-dialog.component.scss'
})
export class PasswordResetDialogComponent {
   passwordForm: FormGroup;
  errorMessage: string = '';
  hideOld = true;
  hideNew = true;
  hideConfirm = true;
  enCours = false;

  /** Changement exigé par le serveur (première connexion, mot de passe réinitialisé) : impossible à contourner. */
  readonly obligatoire: boolean;

  constructor(
    // facultatif : la page /reset-password affiche aussi ce composant hors d'une fenêtre
    @Optional() public dialogRef: MatDialogRef<PasswordResetDialogComponent>,
    private authService: AuthService,
    private fb: FormBuilder,
    private router: Router,
    private snackBar: MatSnackBar,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.obligatoire = this.authService.isPasswordResetRequired();
    this.passwordForm = this.fb.group({
      oldPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required]
    }, {
      validator: this.passwordsMatchValidator
    });
  }

  passwordsMatchValidator(group: FormGroup) {
    const newPassword = group.get('newPassword')?.value;
    const confirmPassword = group.get('confirmPassword')?.value;
    return newPassword === confirmPassword ? null : { passwordsMismatch: true };
  }

  /** Annuler : possible pour un changement volontaire ; si le changement est obligatoire, on se déconnecte (rien d'autre n'est permis). */
  annuler(): void {
    if (this.obligatoire) {
      this.dialogRef?.close(false);
      this.authService.logout();
      return;
    }
    this.dialogRef?.close(false);
  }

  onUpdatePassword(): void {
     const userId = this.authService.getUserId();
    this.errorMessage = '';
    const { oldPassword, newPassword } = this.passwordForm.value;
    // VERIFICATION CRITIQUE : S'assurer que l'ID utilisateur n'est pas null
  if (userId === null) {
    this.errorMessage = t('ui.ts_erreur_id_utilisateur_non_dispon_5c29');
    console.error(this.errorMessage);
    return; // Arrêter l'exécution si l'ID est null
  }

  if (this.enCours) return;
  this.enCours = true;
  this.authService.updatePassword(userId, oldPassword, newPassword).subscribe({
    next: () => {
      this.enCours = false;
      const etaitObligatoire = this.obligatoire;
      // la session reste ouverte (le jeton est toujours valable) : on efface l'exigence et on continue, sans repasser par la connexion
      this.authService.marquerMotDePasseChange();
      this.dialogRef?.close(true);
      this.snackBar.open('Mot de passe modifié.', 'OK', { duration: 4000 });
      if (etaitObligatoire) {
        // comme après une connexion : groupes chargés d'abord, puis l'espace qui correspond au compte
        this.authService.getMesGroupes().subscribe({
          next: () => this.router.navigateByUrl(this.authService.urlAccueilApresConnexion()),
          error: () => this.router.navigateByUrl(this.authService.urlAccueilApresConnexion())
        });
      }
      // changement volontaire (profil, menu) : on reste où l'on est
    },
    error: (error) => {
      this.enCours = false;
      console.error('Erreur lors de la mise à jour du mot de passe:', error);
      const corps = error?.error;
      this.errorMessage = (typeof corps === 'string' ? corps : corps?.message) || 'Erreur lors de la mise à jour du mot de passe.';
    }
  });
  }

}
