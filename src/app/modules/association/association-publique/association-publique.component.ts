import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AssociationApiService, PresentationDTO } from '../../../core/services/association-api.service';

/** Vitrine publique d'une association : couverture, chiffres clés, matchs, résultats, photos, événements, QG, cartes, partenaires. */
@Component({
  selector: 'app-association-publique',
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  templateUrl: './association-publique.component.html',
  styleUrls: ['./association-publique.component.scss']
})
export class AssociationPubliqueComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(AssociationApiService);

  /** Au-delà de ce nombre de caractères, la présentation est repliée avec « Lire la suite ». */
  private static readonly TEXTE_COURT = 170;

  page = signal<PresentationDTO | null>(null);
  chargement = signal(true);
  introuvable = signal(false);
  copie = signal(false);
  actif = signal('');
  lire = signal(false);
  photoOuverte = signal<number | null>(null);

  /** Rubriques réellement présentes sur la page, pour la barre de navigation. */
  rubriques = computed(() => {
    const p = this.page();
    if (!p) return [];
    const r: { id: string; label: string }[] = [];
    if (p.prochainsMatchs.length) r.push({ id: 'matchs', label: 'Matchs' });
    if (p.derniersResultats.length) r.push({ id: 'resultats', label: 'Résultats' });
    if (p.photos.length) r.push({ id: 'photos', label: 'Photos' });
    if (p.evenements.length) r.push({ id: 'evenements', label: 'Événements' });
    if (this.aUnQg(p)) r.push({ id: 'qg', label: 'QG' });
    if (p.niveaux.length) r.push({ id: 'cartes', label: 'Adhérer' });
    if (p.sponsors.length) r.push({ id: 'partenaires', label: 'Partenaires' });
    return r;
  });

  /** Chiffres clés : seulement ceux qui ont une valeur, pour ne jamais afficher un « 0 » peu flatteur. */
  chiffres = computed(() => {
    const p = this.page();
    if (!p) return [];
    return [
      { valeur: p.membres, label: 'membres', icone: 'groups' },
      { valeur: p.matchsJoues, label: 'matchs joués', icone: 'sports_soccer' },
      { valeur: p.adherents, label: 'adhérents', icone: 'badge' }
    ].filter(c => c.valeur > 0);
  });

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('groupeId'));
    this.api.presentation(id).subscribe({
      next: p => { this.page.set(p); this.chargement.set(false); document.title = p.nom; },
      error: () => { this.introuvable.set(true); this.chargement.set(false); }
    });
  }

  @HostListener('document:keydown.escape')
  fermerPhoto(): void { this.photoOuverte.set(null); }

  /** Teintes de la page : la couleur de l'association et sa version sombre ; sans couleur, le bleu habituel. */
  theme = computed(() => {
    const hex = this.page()?.couleurAssociation;
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return { asso: null, nuit: null };
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // une teinte claire serait illisible avec du texte blanc : on la fonce
    const f = lum > 0.5 ? 0.45 : 0.0;
    const base = [r, g, b].map(c => Math.round(c * (1 - f)));
    const nuit = base.map(c => Math.round(c * 0.38));
    return { asso: 'rgb(' + base.join(',') + ')', nuit: 'rgb(' + nuit.join(',') + ')' };
  });

  texteLong(p: PresentationDTO): boolean { return (p.presentation?.length ?? 0) > AssociationPubliqueComponent.TEXTE_COURT; }

  aller(id: string): void {
    this.actif.set(id);
    document.getElementById('ap-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  ouvrirPhoto(i: number): void { this.photoOuverte.set(i); }

  photoSuivante(delta: number): void {
    const p = this.page();
    const i = this.photoOuverte();
    if (!p || i == null) return;
    this.photoOuverte.set((i + delta + p.photos.length) % p.photos.length);
  }

  duree(mois: number): string { return mois === 12 ? 'par an' : mois === 1 ? 'par mois' : `pour ${mois} mois`; }

  /** « Aujourd'hui », « Demain », « Dans 5 jours » : plus parlant qu'une date pour un match proche. */
  echeance(date: string): string {
    const d = new Date(date + 'T00:00:00');
    const n = Math.round((d.getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000);
    return n <= 0 ? 'Aujourd\'hui' : n === 1 ? 'Demain' : n < 8 ? `Dans ${n} jours` : '';
  }

  itineraire(p: PresentationDTO): string | null {
    const q = p.qg;
    if (q.latitude != null && q.longitude != null) return `https://www.google.com/maps/search/?api=1&query=${q.latitude},${q.longitude}`;
    if (q.adresse) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.adresse)}`;
    return null;
  }

  aUnQg(p: PresentationDTO): boolean {
    const q = p.qg;
    return !!(q.nom || q.adresse || q.horaires || q.telephone || q.email || q.description);
  }

  async partager(): Promise<void> {
    const p = this.page();
    const url = location.href;
    const nav: any = navigator;
    if (nav.share) {
      try { await nav.share({ title: p?.nom, text: `Découvre ${p?.nom}`, url }); } catch { /* partage annulé */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this.copie.set(true);
      setTimeout(() => this.copie.set(false), 3000);
    } catch { /* rien à faire */ }
  }
}
