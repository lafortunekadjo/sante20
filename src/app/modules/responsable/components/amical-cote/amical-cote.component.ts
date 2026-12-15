import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { GroupeService } from '../../../../core/services/groupe.service';
import { MembreService } from '../../../../core/services/membre.service';
import { AmicalCoteApiService, AmicalEtatDTO, LigneAdverseDTO } from '../../../../core/services/amical-cote-api.service';

interface Ligne {
  membreId: number | null;
  nom: string;
  present: boolean;
  aJoue: boolean; buts: number; penalti: number; passes: number; butsContreSonCamp: number;
  cartonsJaunes: number; cartonsRouges: number; estCapitaine: boolean; estGardien: boolean;
  ouvert: boolean;
}

/**
 * Amical entre deux groupes My2-0 : chaque groupe gère son côté de la feuille. Le groupe adverse modifie sa liste de
 * joueurs, imprime la feuille et la contre-signe ; le créateur reste maître du score et tranche les écarts.
 */
@Component({
  selector: 'app-amical-cote',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatIconModule],
  templateUrl: './amical-cote.component.html',
  styleUrls: ['./amical-cote.component.scss']
})
export class AmicalCoteComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(AmicalCoteApiService);
  private groupes = inject(GroupeService);
  private membres = inject(MembreService);

  matchId = 0;
  etat = signal<AmicalEtatDTO | null>(null);
  lignes = signal<Ligne[]>([]);
  chargement = signal(true);
  envoi = signal(false);
  erreur = signal<string | null>(null);
  info = signal<string | null>(null);
  recherche = '';
  occasionnel = '';

  ngOnInit(): void {
    this.matchId = Number(this.route.snapshot.paramMap.get('matchId'));
    this.api.etat(this.matchId).subscribe({
      next: e => { this.etat.set(e); if (e.estAdverse) this.chargerMonCote(); else this.chargement.set(false); },
      error: err => { this.erreur.set(err?.error?.message ?? 'Match introuvable ou non accessible.'); this.chargement.set(false); }
    });
  }

  /** Mes joueurs : tous les membres de mon groupe, ceux déjà présents sur la feuille étant cochés. */
  private chargerMonCote(): void {
    this.groupes.getGroupeConn().subscribe({
      next: g => this.membres.getMembresByGroupeId(g.id).subscribe({
        next: ms => this.api.presences(this.matchId).subscribe({
          next: ps => { this.construire(ms, ps.filter(p => p.equipePosition === 2)); this.chargement.set(false); },
          error: () => { this.construire(ms, []); this.chargement.set(false); }
        }),
        error: () => { this.erreur.set('Impossible de charger les joueurs de votre groupe.'); this.chargement.set(false); }
      }),
      error: () => { this.erreur.set('Impossible de retrouver votre groupe.'); this.chargement.set(false); }
    });
  }

  private construire(ms: any[], existantes: any[]): void {
    const parMembre = new Map<number, any>(existantes.filter(p => p.membre?.id).map(p => [p.membre.id, p]));
    const lignes: Ligne[] = ms.filter(m => !m.isDelete && !m.delete).map(m => this.ligneDe(m.id, this.nomMembre(m), parMembre.get(m.id)));
    for (const p of existantes.filter(x => !x.membre?.id && x.nomOccasionnel)) lignes.push(this.ligneDe(null, p.nomOccasionnel, p));
    this.lignes.set(lignes);
  }

  private nomMembre(m: any): string { return ((m.prenom ? m.prenom + ' ' : '') + (m.nom ?? '')).trim() || ('Joueur ' + m.id); }

  private ligneDe(membreId: number | null, nom: string, p?: any): Ligne {
    return {
      membreId, nom, present: !!p, ouvert: false,
      aJoue: p ? !!p.aJoue : true, buts: p?.buts ?? 0, penalti: p?.penalti ?? 0, passes: p?.passes ?? 0,
      butsContreSonCamp: p?.butsContreSonCamp ?? 0, cartonsJaunes: p?.cartonsJaunes ?? 0, cartonsRouges: p?.cartonsRouges ?? 0,
      estCapitaine: !!p?.estCapitaine, estGardien: !!p?.estGardien
    };
  }

  affichees(): Ligne[] {
    const q = this.recherche.trim().toLowerCase();
    return this.lignes().filter(l => !q || l.nom.toLowerCase().includes(q));
  }

  nbPresents(): number { return this.lignes().filter(l => l.present).length; }
  totalButs(): number { return this.lignes().filter(l => l.present).reduce((s, l) => s + (+l.buts || 0) + (+l.penalti || 0), 0); }

  basculer(l: Ligne): void { l.present = !l.present; l.ouvert = l.present; }

  ajouterOccasionnel(): void {
    const nom = this.occasionnel.trim();
    if (!nom) return;
    this.lignes.update(ls => [...ls, { ...this.ligneDe(null, nom), present: true, ouvert: true }]);
    this.occasionnel = '';
  }

  enregistrer(): void {
    if (this.envoi()) return;
    const payload: LigneAdverseDTO[] = this.lignes().filter(l => l.present).map(l => ({
      membre: l.membreId, nomOccasionnel: l.membreId ? null : l.nom, aJoue: l.aJoue,
      buts: +l.buts || 0, penalti: +l.penalti || 0, passes: +l.passes || 0, butsContreSonCamp: +l.butsContreSonCamp || 0,
      cartonsJaunes: +l.cartonsJaunes || 0, cartonsRouges: +l.cartonsRouges || 0, estCapitaine: l.estCapitaine, estGardien: l.estGardien
    }));
    this.envoi.set(true);
    this.erreur.set(null);
    this.api.enregistrerCoteAdverse(this.matchId, payload).subscribe({
      next: e => { this.etat.set(e); this.envoi.set(false); this.annoncer('Votre côté de la feuille est enregistré.'); },
      error: err => { this.envoi.set(false); this.erreur.set(err?.error?.message ?? 'Enregistrement impossible.'); }
    });
  }

  private action(req: any, message: string): void {
    this.envoi.set(true);
    this.erreur.set(null);
    req.subscribe({
      next: (e: AmicalEtatDTO) => { this.etat.set(e); this.envoi.set(false); this.annoncer(message); },
      error: (err: any) => { this.envoi.set(false); this.erreur.set(err?.error?.message ?? 'Action impossible.'); }
    });
  }

  accepter(): void { this.action(this.api.accepterEcart(this.matchId), 'Écart accepté : le score est mis à jour.'); }

  contester(): void { this.action(this.api.contesterEcart(this.matchId), 'Écart contesté : le score officiel reste inchangé.'); }

  contreSigner(): void {
    if (!confirm('Contre-signer cette feuille ? Vous reconnaissez les informations validées par ' + (this.etat()?.groupeCreateur ?? 'le groupe créateur') + '.')) return;
    this.action(this.api.contreSigner(this.matchId), 'Feuille contre-signée.');
  }

  imprimer(): void {
    this.api.feuillePdf(this.matchId).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'feuille-amical-' + this.matchId + '.pdf';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.erreur.set('La feuille n\'a pas pu être générée.')
    });
  }

  private annoncer(texte: string): void {
    this.info.set(texte);
    setTimeout(() => this.info.set(null), 4000);
  }
}
