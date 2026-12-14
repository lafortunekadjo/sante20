import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AssociationApiService, VerificationDTO } from '../../../core/services/association-api.service';

/** Page publique ouverte par le scan du QR code d'une carte : dit en un coup d'œil si la carte est valable. */
@Component({
  selector: 'app-verifier-adhesion',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './verifier-adhesion.component.html',
  styleUrls: ['./verifier-adhesion.component.scss']
})
export class VerifierAdhesionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(AssociationApiService);

  resultat = signal<VerificationDTO | null>(null);
  chargement = signal(true);
  echec = signal(false);

  ngOnInit(): void {
    const code = this.route.snapshot.paramMap.get('code') ?? '';
    this.api.verifier(code).subscribe({
      next: r => { this.resultat.set(r); this.chargement.set(false); },
      error: () => { this.echec.set(true); this.chargement.set(false); }
    });
  }

  icone(r: VerificationDTO): string {
    if (r.valide) return 'verified';
    return ['NON_REGLEE', 'A_VENIR', 'SUSPENDUE'].includes(r.statut) ? 'warning' : 'cancel';
  }

  classe(r: VerificationDTO): string {
    if (r.valide) return 'ok';
    return ['NON_REGLEE', 'A_VENIR', 'SUSPENDUE'].includes(r.statut) ? 'attention' : 'refus';
  }
}
