import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { NotationService, ResumeNotes } from '../../../core/services/notation.service';
import { FormeNotesComponent } from '../forme-notes/forme-notes.component';

/**
 * Moyenne des notes et courbe de forme d'un joueur sur sa fiche de profil, dans le groupe actif.
 * Visible du joueur lui-même et du responsable ; pour les autres (ou si la notation n'est pas activée),
 * le serveur répond par un refus ou un résumé vide et le bloc reste absent.
 */
@Component({
  selector: 'app-profil-notes',
  standalone: true,
  imports: [CommonModule, MatIconModule, FormeNotesComponent],
  template: `
    <div class="pn" *ngIf="resume && resume.nbMatchs > 0">
      <mat-icon>grade</mat-icon>
      <div class="pn-moyenne"><span>Note moyenne</span><strong>{{ resume.moyenne | number:'1.1-1' }}</strong></div>
      <app-forme-notes [valeurs]="forme" [largeur]="110" [hauteur]="36"></app-forme-notes>
      <small>{{ resume.nbMatchs }} match{{ resume.nbMatchs > 1 ? 's' : '' }} noté{{ resume.nbMatchs > 1 ? 's' : '' }}</small>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .pn { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 14px; margin: 10px 0; border-radius: 14px; background: color-mix(in srgb, var(--primary-color) 9%, transparent); }
    .pn mat-icon { color: var(--primary-color); }
    .pn-moyenne { display: flex; flex-direction: column; font-size: 12px; color: var(--text-secondary); }
    .pn-moyenne strong { font-size: 26px; line-height: 1.1; color: var(--text-primary); }
    .pn small { margin-left: auto; color: var(--text-secondary); }
  `]
})
export class ProfilNotesComponent implements OnChanges {
  /** Identifiant de l'utilisateur dont on affiche la fiche. */
  @Input() userId: number | null | undefined;

  resume: ResumeNotes | null = null;

  constructor(private notation: NotationService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['userId']) return;
    this.resume = null;
    if (!this.userId) return;
    this.notation.parUtilisateur(this.userId).subscribe({
      next: r => this.resume = r,
      error: () => this.resume = null   // refusé ou indisponible : on n'affiche rien
    });
  }

  /** Notes de la plus ancienne à la plus récente. */
  get forme(): number[] { return [...(this.resume?.derniers ?? [])].reverse().map(n => n.note); }
}
