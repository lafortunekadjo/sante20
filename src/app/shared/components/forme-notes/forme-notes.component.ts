import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

/** Courbe de forme : les dernières notes d'un joueur (de la plus ancienne à la plus récente), échelle fixe de 0 à 10. */
@Component({
  selector: 'app-forme-notes',
  standalone: true,
  imports: [CommonModule],
  template: `
    <svg *ngIf="valeurs.length > 1" [attr.width]="largeur" [attr.height]="hauteur" [attr.viewBox]="'0 0 ' + largeur + ' ' + hauteur"
         role="img" [attr.aria-label]="'Dernières notes : ' + valeurs.join(', ')">
      <polyline [attr.points]="points" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle *ngIf="dernier" [attr.cx]="dernier.x" [attr.cy]="dernier.y" r="3" fill="currentColor"/>
    </svg>
    <span class="fn-seul" *ngIf="valeurs.length === 1">{{ valeurs[0] | number:'1.1-1' }}</span>
  `,
  styles: [`
    :host { display: inline-flex; align-items: center; color: var(--primary-color); }
    .fn-seul { font-size: 12px; color: var(--text-secondary); }
  `]
})
export class FormeNotesComponent {
  @Input() valeurs: number[] = [];
  @Input() largeur = 72;
  @Input() hauteur = 24;

  private coordonnees(): { x: number; y: number }[] {
    const n = this.valeurs.length;
    const marge = 3;
    return this.valeurs.map((v, i) => ({
      x: marge + (n === 1 ? 0 : i * (this.largeur - 2 * marge) / (n - 1)),
      y: this.hauteur - marge - Math.max(0, Math.min(10, v)) / 10 * (this.hauteur - 2 * marge)
    }));
  }

  get points(): string { return this.coordonnees().map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '); }

  get dernier(): { x: number; y: number } | null {
    const c = this.coordonnees();
    return c.length ? c[c.length - 1] : null;
  }
}
