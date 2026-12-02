import { Component, Input, OnDestroy, OnInit, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Subject, Subscription, debounceTime, of, switchMap, catchError, tap } from 'rxjs';
import { GeographieService, PaysGeo, VilleGeo } from '../../../core/services/geographie.service';

/**
 * Choix d'une ville en deux temps : le pays (le Cameroun d'abord), puis la ville en tapant ses premières lettres.
 * S'utilise comme un champ de formulaire : sa valeur est l'identifiant de la ville (ou null tant qu'aucune n'est choisie),
 * avec ngModel ou formControlName. Pensé pour le téléphone : champs de 16 px (pas de zoom sur iPhone), cibles de 48 px.
 */
@Component({
  selector: 'app-selecteur-ville',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelecteurVilleComponent), multi: true }],
  template: `
    <div class="sv">
      <label class="sv-etiquette" [attr.for]="idPrefix + '-pays'">Pays</label>
      <select class="sv-champ" [id]="idPrefix + '-pays'" [ngModel]="paysId" (ngModelChange)="changerPays($event)" [disabled]="desactive" aria-label="Pays">
        <option *ngIf="chargementPays" [ngValue]="null" disabled>Chargement…</option>
        <option *ngFor="let p of pays" [ngValue]="p.id">{{ p.drapeau }} {{ p.nom }}</option>
      </select>

      <label class="sv-etiquette" [attr.for]="idPrefix + '-ville'">Ville</label>
      <div class="sv-zone">
        <input class="sv-champ" [id]="idPrefix + '-ville'" type="text" autocomplete="off" autocapitalize="words" spellcheck="false"
               [ngModel]="saisie" (ngModelChange)="taper($event)" (focus)="ouvrir()" (blur)="fermerPlusTard()"
               [disabled]="desactive || !paysId" [placeholder]="paysId ? 'Tape les premières lettres de ta ville' : 'Choisis d\\'abord un pays'"
               role="combobox" [attr.aria-expanded]="ouverte" aria-autocomplete="list" [attr.aria-controls]="idPrefix + '-liste'">
        <mat-icon class="sv-coche" *ngIf="selection">check_circle</mat-icon>

        <ul class="sv-liste" [id]="idPrefix + '-liste'" role="listbox" *ngIf="ouverte">
          <li *ngIf="chargement" class="sv-info">Recherche…</li>
          <li *ngFor="let v of resultats" role="option">
            <button type="button" (pointerdown)="$event.preventDefault()" (click)="choisir(v)">
              <span>{{ v.nom }}</span><small *ngIf="v.region">{{ v.region }}</small>
            </button>
          </li>
          <li *ngIf="!chargement && !resultats.length" class="sv-info">{{ saisie.trim() ? 'Aucune ville trouvée dans ce pays' : 'Tape pour chercher' }}</li>
        </ul>
      </div>
    </div>
  `,
  styles: [`
    .sv { display: block; }
    .sv-etiquette { display: block; margin: 12px 0 6px; font-size: 14px; font-weight: 600; }
    .sv-etiquette:first-child { margin-top: 0; }
    .sv-champ { width: 100%; box-sizing: border-box; min-height: 52px; padding: 0 14px; font-size: 16px; color: inherit; border-radius: 14px; font-family: inherit;
      border: 1px solid var(--border-color, rgba(128,128,128,.4)); background: var(--background-secondary, #f8fafc); }
    .sv-champ:focus { outline: 2px solid var(--primary-color, #2563eb); outline-offset: 1px; }
    .sv-champ[disabled] { opacity: .6; }
    .sv-zone { position: relative; }
    .sv-coche { position: absolute; right: 12px; top: 14px; color: #16a34a; pointer-events: none; }
    .sv-liste { position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 4px); max-height: 280px; overflow-y: auto; margin: 0; padding: 4px; list-style: none;
      background: var(--background-primary, #fff); border: 1px solid var(--border-color, rgba(128,128,128,.4)); border-radius: 14px; box-shadow: 0 10px 30px rgba(0,0,0,.22); }
    .sv-liste li button { width: 100%; min-height: 48px; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; padding: 6px 12px;
      border: 0; border-radius: 10px; background: transparent; color: inherit; text-align: left; font-size: 16px; cursor: pointer; }
    .sv-liste li button:hover, .sv-liste li button:active { background: color-mix(in srgb, var(--primary-color, #2563eb) 12%, transparent); }
    .sv-liste small { color: var(--text-secondary, #64748b); font-size: 12.5px; }
    .sv-info { padding: 12px; color: var(--text-secondary, #64748b); font-size: 14px; }
  `]
})
export class SelecteurVilleComponent implements ControlValueAccessor, OnInit, OnDestroy {
  /** Préfixe des identifiants HTML (utile si plusieurs sélecteurs sont sur la même page). */
  @Input() idPrefix = 'sv';

  pays: PaysGeo[] = [];
  chargementPays = true;
  paysId: number | null = null;
  saisie = '';
  resultats: VilleGeo[] = [];
  ouverte = false;
  chargement = false;
  selection: VilleGeo | null = null;
  desactive = false;

  private onChange: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};
  private enAttente: number | null | undefined;   // valeur reçue avant la fin du chargement des pays
  private recherche = new Subject<string>();
  private abonnements = new Subscription();

  constructor(private geo: GeographieService) {}

  ngOnInit(): void {
    this.abonnements.add(this.geo.pays().subscribe({
      next: p => {
        this.pays = p;
        this.chargementPays = false;
        if (this.enAttente !== undefined) { const v = this.enAttente; this.enAttente = undefined; this.writeValue(v); }
        if (!this.paysId && !this.selection) this.paysId = p.find(x => x.code === 'CM')?.id ?? p[0]?.id ?? null;   // le Cameroun par défaut
      },
      error: () => { this.chargementPays = false; }
    }));
    this.abonnements.add(this.recherche.pipe(
      debounceTime(220),
      tap(() => { this.chargement = true; }),
      switchMap(q => this.paysId ? this.geo.villes(this.paysId, q).pipe(catchError(() => of([] as VilleGeo[]))) : of([] as VilleGeo[]))
    ).subscribe(r => { this.resultats = r; this.chargement = false; }));
  }

  ngOnDestroy(): void { this.abonnements.unsubscribe(); }

  // ── ControlValueAccessor ───────────────────────────────────────────────────
  writeValue(id: number | null): void {
    if (this.chargementPays && id) { this.enAttente = id; return; }
    if (!id) { this.selection = null; this.saisie = ''; return; }
    this.geo.ville(id).subscribe({
      next: v => { this.selection = v; this.paysId = v.paysId ?? this.paysId; this.saisie = this.libelle(v); },
      error: () => { this.selection = null; this.saisie = ''; }
    });
  }

  registerOnChange(fn: (v: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(desactive: boolean): void { this.desactive = desactive; }

  // ── Interactions ───────────────────────────────────────────────────────────
  changerPays(id: number | null): void {
    this.paysId = id;
    this.selection = null;
    this.saisie = '';
    this.resultats = [];
    this.onChange(null);
    this.recherche.next('');   // les villes les plus peuplées du nouveau pays
  }

  taper(texte: string): void {
    this.saisie = texte;
    if (this.selection) { this.selection = null; this.onChange(null); }   // il retape : la ville choisie n'est plus valable
    this.ouverte = true;
    this.recherche.next(texte);
  }

  ouvrir(): void {
    this.ouverte = true;
    if (!this.resultats.length) this.recherche.next(this.saisie);
  }

  /** On laisse le temps au clic sur un résultat d'arriver avant de refermer la liste. */
  fermerPlusTard(): void {
    setTimeout(() => this.ouverte = false, 150);
    this.onTouched();
  }

  choisir(v: VilleGeo): void {
    this.selection = v;
    this.saisie = this.libelle(v);
    this.ouverte = false;
    this.onChange(v.id);
  }

  private libelle(v: VilleGeo): string { return v.region && !v.nom.includes('(') ? `${v.nom} · ${v.region}` : v.nom; }
}
