import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AssociationApiService, PhotoGalerieDTO } from '../../../../core/services/association-api.service';

const TAILLE_MAX = 8 * 1024 * 1024;

/** Bannière et galerie photo de l'association : des images à soi, sans lien avec un match joué. */
@Component({
  selector: 'app-association-galerie',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <section class="bloc">
      <h3><mat-icon>panorama</mat-icon> Bannière de la page publique</h3>
      <p class="aide">Image large (paysage) affichée en haut de la page de l'association.</p>
      <img *ngIf="couverture" class="banniere" [src]="couverture" alt="Bannière actuelle"/>
      <div class="actions">
        <label class="btn btn--principal" [class.btn--off]="occupe()">
          <mat-icon>upload</mat-icon> {{ couverture ? 'Changer la bannière' : 'Ajouter une bannière' }}
          <input type="file" accept="image/*" hidden [disabled]="occupe()" (change)="choisirBanniere($event)"/>
        </label>
      </div>
    </section>

    <section class="bloc">
      <h3><mat-icon>photo_library</mat-icon> Galerie ({{ photos().length }})</h3>
      <p class="aide">Ces photos s'affichent sur la page publique, avant celles des matchs. Elles n'ont pas besoin d'être liées à un match.</p>
      <div class="actions">
        <label class="btn btn--principal" [class.btn--off]="occupe()">
          <mat-icon>add_photo_alternate</mat-icon> Ajouter des photos
          <input type="file" accept="image/*" multiple hidden [disabled]="occupe()" (change)="choisirPhotos($event)"/>
        </label>
        <span class="progres" *ngIf="reste() > 0">Envoi… encore {{ reste() }}</span>
      </div>

      <p class="vide" *ngIf="!photos().length && !chargement()">Aucune photo pour le moment.</p>
      <div class="grille">
        <figure *ngFor="let p of photos(); let i = index">
          <img [src]="p.url" [alt]="p.legende || 'Photo ' + (i + 1)" loading="lazy"/>
          <input type="text" maxlength="200" placeholder="Légende (facultatif)" [ngModel]="p.legende"
                 (change)="legender(p, $any($event.target).value)" [attr.aria-label]="'Légende de la photo ' + (i + 1)"/>
          <div class="barre">
            <button type="button" (click)="deplacer(i, -1)" [disabled]="i === 0" aria-label="Monter"><mat-icon>arrow_back</mat-icon></button>
            <button type="button" (click)="deplacer(i, 1)" [disabled]="i === photos().length - 1" aria-label="Descendre"><mat-icon>arrow_forward</mat-icon></button>
            <button type="button" class="danger" (click)="supprimer(p)" aria-label="Supprimer"><mat-icon>delete_outline</mat-icon></button>
          </div>
        </figure>
      </div>
    </section>

    <p class="ok" *ngIf="message()" role="status">{{ message() }}</p>
    <p class="err" *ngIf="erreur()" role="alert">{{ erreur() }}</p>
  `,
  styles: [`
    :host { display: grid; gap: 16px; }
    .bloc { border: 1px solid rgba(127,127,127,.25); border-radius: 14px; padding: 14px 16px; display: grid; gap: 10px; }
    h3 { margin: 0; font-size: 1rem; display: flex; align-items: center; gap: 8px; }
    .aide, .vide { margin: 0; opacity: .7; font-size: .9rem; }
    .banniere { width: 100%; max-height: 180px; object-fit: cover; border-radius: 12px; }
    .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
    .btn { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: 10px;
      border: 1px solid rgba(127,127,127,.4); cursor: pointer; }
    .btn--principal { background: #2563eb; border-color: #2563eb; color: #fff; }
    .btn--off { opacity: .5; pointer-events: none; }
    .progres { font-size: .85rem; opacity: .7; }
    .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
    figure { margin: 0; display: grid; gap: 6px; }
    figure img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 10px; }
    figure input { min-height: 40px; border-radius: 8px; border: 1px solid rgba(127,127,127,.4); padding: 0 8px; font: inherit; background: transparent; color: inherit; }
    .barre { display: flex; gap: 6px; }
    .barre button { flex: 1; min-height: 40px; border-radius: 8px; border: 1px solid rgba(127,127,127,.4); background: transparent; color: inherit; cursor: pointer; }
    .barre button:disabled { opacity: .35; }
    .barre .danger { color: #dc2626; border-color: #dc2626; }
    .ok { color: #16a34a; margin: 0; } .err { color: #dc2626; margin: 0; }
  `]
})
export class AssociationGalerieComponent implements OnInit {

  @Input({ required: true }) groupeId!: number;
  @Input() couverture = '';
  @Output() couvertureChange = new EventEmitter<string>();

  private api = inject(AssociationApiService);

  photos = signal<PhotoGalerieDTO[]>([]);
  chargement = signal(true);
  occupe = signal(false);
  reste = signal(0);
  message = signal<string | null>(null);
  erreur = signal<string | null>(null);

  ngOnInit(): void {
    this.api.galerie(this.groupeId).subscribe({
      next: p => { this.photos.set(p); this.chargement.set(false); },
      error: e => { this.chargement.set(false); this.erreur.set(this.msg(e, 'Impossible de charger la galerie.')); }
    });
  }

  private valide(f: File): boolean {
    if (!f.type.startsWith('image/')) { this.erreur.set(`« ${f.name} » n'est pas une image.`); return false; }
    if (f.size > TAILLE_MAX) { this.erreur.set(`« ${f.name} » dépasse 8 Mo.`); return false; }
    return true;
  }

  choisirBanniere(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f || !this.valide(f)) return;
    this.occupe.set(true);
    this.erreur.set(null);
    this.api.televerserCouverture(this.groupeId, f).subscribe({
      next: r => { this.occupe.set(false); this.couverture = r.url; this.couvertureChange.emit(r.url); this.annoncer('Bannière enregistrée.'); },
      error: e => { this.occupe.set(false); this.erreur.set(this.msg(e, 'Envoi impossible.')); }
    });
  }

  choisirPhotos(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const fichiers = Array.from(input.files ?? []);
    input.value = '';
    this.erreur.set(null);
    const aEnvoyer = fichiers.filter(f => this.valide(f));
    if (!aEnvoyer.length) return;
    this.occupe.set(true);
    this.reste.set(aEnvoyer.length);
    this.envoyerSuivante(aEnvoyer, 0);
  }

  /** Une à une : un échec n'annule pas les photos déjà envoyées. */
  private envoyerSuivante(fichiers: File[], i: number): void {
    if (i >= fichiers.length) {
      this.occupe.set(false);
      this.reste.set(0);
      this.annoncer(fichiers.length > 1 ? 'Photos ajoutées.' : 'Photo ajoutée.');
      return;
    }
    this.api.ajouterPhoto(this.groupeId, fichiers[i]).subscribe({
      next: p => { this.photos.update(l => [...l, p]); this.reste.set(fichiers.length - i - 1); this.envoyerSuivante(fichiers, i + 1); },
      error: e => { this.occupe.set(false); this.reste.set(0); this.erreur.set(this.msg(e, `Envoi de « ${fichiers[i].name} » impossible.`)); }
    });
  }

  legender(p: PhotoGalerieDTO, texte: string): void {
    this.api.modifierPhoto(this.groupeId, p.id, { legende: texte }).subscribe({
      next: m => this.photos.update(l => l.map(x => x.id === m.id ? m : x)),
      error: e => this.erreur.set(this.msg(e, 'Légende non enregistrée.'))
    });
  }

  deplacer(i: number, sens: -1 | 1): void {
    const l = [...this.photos()];
    const j = i + sens;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    this.photos.set(l.map((p, k) => ({ ...p, ordre: k })));
    // l'ordre complet est renvoyé : deux photos échangées ne suffisent pas si des ordres étaient identiques
    this.photos().forEach((p, k) => this.api.modifierPhoto(this.groupeId, p.id, { ordre: k }).subscribe({
      error: e => this.erreur.set(this.msg(e, 'Ordre non enregistré.'))
    }));
  }

  supprimer(p: PhotoGalerieDTO): void {
    if (!confirm('Supprimer cette photo ?')) return;
    this.api.supprimerPhotoGalerie(this.groupeId, p.id).subscribe({
      next: () => { this.photos.update(l => l.filter(x => x.id !== p.id)); this.annoncer('Photo supprimée.'); },
      error: e => this.erreur.set(this.msg(e, 'Suppression impossible.'))
    });
  }

  private annoncer(t: string): void { this.message.set(t); setTimeout(() => this.message.set(null), 3500); }

  private msg(e: any, defaut: string): string { return e?.error?.message ?? defaut; }
}
