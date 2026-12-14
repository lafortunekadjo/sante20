import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AssociationApiService, PresentationDTO } from '../../../core/services/association-api.service';

/** Page publique d'une association : présentation, QG, niveaux de carte avec leurs avantages, sponsors. */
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

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('groupeId'));
    this.api.presentation(id).subscribe({
      next: p => { this.page.set(p); this.chargement.set(false); },
      error: () => { this.introuvable.set(true); this.chargement.set(false); }
    });
  }

  duree(mois: number): string { return mois === 12 ? 'par an' : mois === 1 ? 'par mois' : `pour ${mois} mois`; }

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
