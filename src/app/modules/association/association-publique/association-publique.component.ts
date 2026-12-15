import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AssociationApiService, PresentationDTO } from '../../../core/services/association-api.service';

/** Vitrine publique d'une association : matchs à venir, résultats, événements choisis, QG, cartes d'adhésion, partenaires. */
@Component({
  selector: 'app-association-publique',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './association-publique.component.html',
  styleUrls: ['./association-publique.component.scss']
})
export class AssociationPubliqueComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(AssociationApiService);

  page = signal<PresentationDTO | null>(null);
  chargement = signal(true);
  introuvable = signal(false);
  copie = signal(false);
  actif = signal('');

  /** Rubriques réellement présentes sur la page, pour la barre de navigation. */
  rubriques = computed(() => {
    const p = this.page();
    if (!p) return [];
    const r: { id: string; label: string }[] = [];
    if (p.prochainsMatchs.length) r.push({ id: 'matchs', label: 'Matchs' });
    if (p.derniersResultats.length) r.push({ id: 'resultats', label: 'Résultats' });
    if (p.evenements.length) r.push({ id: 'evenements', label: 'Événements' });
    if (this.aUnQg(p)) r.push({ id: 'qg', label: 'QG' });
    if (p.niveaux.length) r.push({ id: 'cartes', label: 'Adhérer' });
    if (p.sponsors.length) r.push({ id: 'partenaires', label: 'Partenaires' });
    return r;
  });

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('groupeId'));
    this.api.presentation(id).subscribe({
      next: p => { this.page.set(p); this.chargement.set(false); },
      error: () => { this.introuvable.set(true); this.chargement.set(false); }
    });
  }

  aller(id: string): void {
    this.actif.set(id);
    document.getElementById('ap-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
