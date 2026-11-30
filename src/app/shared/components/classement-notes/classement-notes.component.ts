import { Component, Input, OnChanges, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ClassementNotes, NotationService } from '../../../core/services/notation.service';
import { FormeNotesComponent } from '../forme-notes/forme-notes.component';

/**
 * Classement des moyennes de notes des joueurs sur une période. Il ne s'affiche que si le groupe a activé la notation,
 * qu'il en autorise la vue à ce membre et qu'au moins un joueur a assez de matchs notés.
 */
@Component({
  selector: 'app-classement-notes',
  standalone: true,
  imports: [CommonModule, MatIconModule, FormeNotesComponent],
  template: `
    <section class="cn" *ngIf="classement && classement.visible && classement.lignes.length">
      <header class="cn-tete">
        <mat-icon>grade</mat-icon>
        <h3>Classement des notes</h3>
        <span class="cn-periode" *ngIf="periode">{{ periode }}</span>
      </header>
      <ol class="cn-liste">
        <li *ngFor="let l of classement.lignes" [class.premier]="l.rang === 1">
          <span class="cn-rang" [class.gold]="l.rang === 1" [class.silver]="l.rang === 2" [class.bronze]="l.rang === 3">{{ l.rang }}</span>
          <span class="cn-nom">{{ l.nom }}<small>{{ l.nbMatchs }} match{{ l.nbMatchs > 1 ? 's' : '' }}</small></span>
          <app-forme-notes [valeurs]="l.forme"></app-forme-notes>
          <strong class="cn-note">{{ l.moyenne | number:'1.1-1' }}</strong>
        </li>
      </ol>
      <p class="cn-aide">Au moins {{ classement.minMatchs }} match{{ classement.minMatchs > 1 ? 's' : '' }} noté{{ classement.minMatchs > 1 ? 's' : '' }} pour figurer ici. La courbe montre les 5 dernières notes.</p>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .cn { margin: 0 0 14px; padding: 12px; border-radius: 16px; border: 1px solid var(--border-color, rgba(128,128,128,.3)); background: var(--background-primary, #fff); }
    .cn-tete { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
    .cn-tete mat-icon { color: var(--primary-color); }
    .cn-tete h3 { margin: 0; font-size: 16px; }
    .cn-periode { margin-left: auto; font-size: 12px; padding: 2px 10px; border-radius: 999px; background: color-mix(in srgb, var(--primary-color) 12%, transparent); }
    .cn-liste { list-style: none; margin: 0; padding: 0; }
    .cn-liste li { display: flex; align-items: center; gap: 10px; min-height: 52px; border-top: 1px solid var(--divider-color, rgba(128,128,128,.18)); }
    .cn-liste li:first-child { border-top: 0; }
    .cn-rang { flex: none; width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; background: color-mix(in srgb, var(--primary-color) 12%, transparent); }
    .cn-rang.gold { background: #f0b429; color: #3b2a00; }
    .cn-rang.silver { background: #cfd4da; color: #2b2f33; }
    .cn-rang.bronze { background: #cd7f32; color: #fff; }
    .cn-nom { flex: 1; min-width: 0; display: flex; flex-direction: column; font-weight: 600; font-size: 14.5px; }
    .cn-nom small { font-weight: 400; color: var(--text-secondary); font-size: 12px; }
    .cn-note { min-width: 40px; text-align: right; font-size: 17px; color: var(--primary-color); }
    .cn-aide { margin: 8px 0 0; font-size: 12px; color: var(--text-secondary); }
  `]
})
export class ClassementNotesComponent implements OnInit, OnChanges {
  /** Bornes de la période, au format AAAA-MM-JJ (facultatives). */
  @Input() debut?: string;
  @Input() fin?: string;
  @Input() periode = '';

  classement: ClassementNotes | null = null;
  private initialise = false;

  constructor(private notation: NotationService) {}

  ngOnInit(): void { this.initialise = true; this.charger(); }

  ngOnChanges(): void { if (this.initialise) this.charger(); }

  private charger(): void {
    this.notation.classement(this.debut, this.fin).subscribe({
      next: c => this.classement = c,
      error: () => this.classement = null   // notation non disponible : le bloc reste simplement absent
    });
  }
}
