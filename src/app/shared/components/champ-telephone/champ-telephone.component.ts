import { Component, Input, OnInit, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { GeographieService } from '../../../core/services/geographie.service';
import { PAYS, analyserTelephone } from '../../../core/utils/telephone';

interface Choix { code: string; nom: string; drapeau: string; indicatif: string; }

/** Numéro complet attendu : « + », l'indicatif du pays puis 6 à 14 chiffres (ex. +237699112233). */
export const MOTIF_TELEPHONE = /^\+[0-9]{8,15}$/;

/**
 * Champ téléphone avec choix du pays : on choisit le drapeau et l'indicatif, puis on tape le numéro tel qu'on le connaît
 * (avec ou sans 0 devant). Sa valeur est le numéro international complet (+33612345678), vide tant qu'il n'est pas saisi :
 * fini les numéros sans indicatif dont on ne sait pas de quel pays ils viennent.
 * S'utilise avec formControlName ou ngModel.
 */
@Component({
  selector: 'app-champ-telephone',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChampTelephoneComponent), multi: true }],
  template: `
    <div class="ct">
      <select class="ct-pays" [ngModel]="codePays" (ngModelChange)="changerPays($event)" [disabled]="desactive" aria-label="Pays du numéro">
        <option *ngFor="let p of choix" [ngValue]="p.code">{{ p.drapeau }} +{{ p.indicatif }} {{ p.nom }}</option>
      </select>
      <input class="ct-numero" type="tel" inputmode="tel" autocomplete="tel-national" [ngModel]="national" (ngModelChange)="taper($event)" (blur)="onTouched()"
             [disabled]="desactive" [placeholder]="placeholder" aria-label="Numéro de téléphone">
    </div>
  `,
  styles: [`
    .ct { display: flex; gap: 8px; width: 100%; }
    .ct-pays { flex: none; width: 46%; max-width: 200px; min-height: 52px; padding: 0 8px; font-size: 15px; border-radius: 14px; color: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); }
    .ct-numero { flex: 1; min-width: 0; min-height: 52px; padding: 0 14px; font-size: 16px; border-radius: 14px; color: inherit; font-family: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); }
    .ct-pays:focus, .ct-numero:focus { outline: 2px solid var(--primary-color, #2563eb); outline-offset: 1px; }
  `]
})
export class ChampTelephoneComponent implements ControlValueAccessor, OnInit {
  @Input() placeholder = '6 99 11 22 33';

  choix: Choix[] = PAYS.map(p => ({ code: p.code, nom: p.nom, drapeau: p.drapeau, indicatif: p.indicatif }));
  codePays = 'CM';
  national = '';
  desactive = false;

  private onChange: (v: string) => void = () => {};
  onTouched: () => void = () => {};
  private valeurRecue = false;

  constructor(private geo: GeographieService) {}

  ngOnInit(): void {
    // La liste complète vient du serveur (tous les pays avec indicatif) ; à défaut, la courte liste intégrée
    this.geo.pays().subscribe({
      next: l => {
        const liste = l.filter(p => p.code && p.indicatif).map(p => ({ code: p.code!, nom: p.nom, drapeau: p.drapeau, indicatif: p.indicatif! }));
        if (liste.length) this.choix = liste;
        if (!this.valeurRecue) this.codePays = this.paysProbable();
      },
      error: () => { if (!this.valeurRecue) this.codePays = this.paysProbable(); }
    });
  }

  /** Le pays le plus probable pour cet appareil : la région de la langue du navigateur (fr-FR → France), sinon le Cameroun. */
  private paysProbable(): string {
    try {
      const region = (navigator.language || '').split('-')[1]?.toUpperCase();
      if (region && this.choix.some(c => c.code === region)) return region;
    } catch { /* langue indisponible */ }
    return 'CM';
  }

  private indicatif(): string { return this.choix.find(c => c.code === this.codePays)?.indicatif ?? '237'; }

  // ── ControlValueAccessor ───────────────────────────────────────────────────
  writeValue(valeur: string | null): void {
    this.valeurRecue = !!valeur;
    if (!valeur) { this.national = ''; return; }
    const info = analyserTelephone(valeur);
    if (info?.pays && info.international) {
      this.codePays = info.pays.code;
      this.national = info.international.substring(info.pays.indicatif.length);
    } else {
      this.national = valeur.replace(/\D/g, '');
    }
  }

  registerOnChange(fn: (v: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(desactive: boolean): void { this.desactive = desactive; }

  // ── Interactions ───────────────────────────────────────────────────────────
  changerPays(code: string): void { this.codePays = code; this.emettre(); }

  taper(texte: string): void { this.national = texte; this.emettre(); }

  private emettre(): void {
    // le 0 national disparaît dans le format international (06… devient +33 6…)
    const chiffres = (this.national ?? '').replace(/\D/g, '').replace(/^0+/, '');
    this.onChange(chiffres ? `+${this.indicatif()}${chiffres}` : '');
  }
}
