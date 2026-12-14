// services/sponsoring-api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environment';

export type NiveauSponsor = 'TITRE' | 'OR' | 'ARGENT' | 'BRONZE' | 'PARTENAIRE';

export type EmplacementSponsor =
  | 'BANDEROLE_STADE' | 'PANNEAU_BORD_TERRAIN' | 'ARCHE_ENTREE' | 'FOND_ZONE_MIXTE'
  | 'MAILLOT_DEVANT' | 'MAILLOT_DOS' | 'MAILLOT_MANCHE' | 'BALLON' | 'TAPIS_TOUCHE'
  | 'LOGO_VISUELS' | 'LOGO_PDF' | 'PAGE_COMPETITION' | 'LOGO_CARTE' | 'PAGE_ASSOCIATION'
  | 'ANNONCE_MICRO' | 'STAND' | 'REMISE_TROPHEE';

export type ModePaiementSponsor = 'ESPECES' | 'MOBILE_MONEY' | 'VIREMENT' | 'CHEQUE' | 'AUTRE';

export type StatutSponsor = 'PROMIS' | 'PARTIEL' | 'PAYE' | 'ANNULE';

/** Les sponsors appartiennent à une compétition ou à un 2-0 (association) : deux jeux distincts. */
export type CibleSponsoring = { competitionId: number } | { groupeId: number };

export interface SponsorEmplacementDTO {
  id: number;
  type: EmplacementSponsor;
  quantite: number;
  installe: boolean;
  detail?: string | null;
}

export interface SponsorVersementDTO {
  id: number;
  date: string;
  montant: number;
  mode: ModePaiementSponsor;
  commentaire?: string | null;
}

/** Avantage offert par un sponsor du 2-0 aux porteurs de carte. */
export interface SponsorOffreDTO {
  id: number;
  description: string;
  niveauMinId?: number | null;
  niveauMinNom?: string | null;
}

export interface SponsorDTO {
  id: number;
  entrepriseId?: number | null;
  nom: string;
  logoUrl?: string | null;
  niveau: NiveauSponsor;
  montantConvenu: number;
  montantVerse: number;
  reste: number;
  statut: StatutSponsor;
  annule: boolean;
  notes?: string | null;
  emplacements: SponsorEmplacementDTO[];
  versements: SponsorVersementDTO[];
  offres: SponsorOffreDTO[];
}

export interface SponsoringRecapDTO {
  devise: string;
  totalConvenu: number;
  totalVerse: number;
  totalReste: number;
  sponsors: SponsorDTO[];
}

export interface SponsorSaveDTO {
  entrepriseId?: number | null;
  nom?: string | null;
  logoUrl?: string | null;
  niveau: NiveauSponsor;
  montantConvenu: number;
  annule?: boolean;
  notes?: string | null;
  emplacements: { type: EmplacementSponsor; quantite: number; detail?: string | null }[];
  offres?: { description: string; niveauMinId?: number | null }[];
}

export interface VersementSaveDTO {
  date?: string | null;
  montant: number;
  mode: ModePaiementSponsor;
  commentaire?: string | null;
}

export interface EntrepriseChoixDTO { id: number; nom: string; logoUrl?: string | null; }

@Injectable({ providedIn: 'root' })
export class SponsoringApiService {

  private http = inject(HttpClient);

  private base(c: CibleSponsoring): string {
    return 'groupeId' in c
      ? `${environment.apiUrl}/association/${c.groupeId}/sponsors`
      : `${environment.apiUrl}/competitions/${c.competitionId}/sponsors`;
  }

  recap(c: CibleSponsoring): Observable<SponsoringRecapDTO> {
    return this.http.get<SponsoringRecapDTO>(this.base(c));
  }

  entreprises(c: CibleSponsoring): Observable<EntrepriseChoixDTO[]> {
    return this.http.get<EntrepriseChoixDTO[]>(`${this.base(c)}/entreprises`);
  }

  creer(c: CibleSponsoring, dto: SponsorSaveDTO): Observable<SponsorDTO> {
    return this.http.post<SponsorDTO>(this.base(c), dto);
  }

  modifier(c: CibleSponsoring, sponsorId: number, dto: SponsorSaveDTO): Observable<SponsorDTO> {
    return this.http.put<SponsorDTO>(`${this.base(c)}/${sponsorId}`, dto);
  }

  supprimer(c: CibleSponsoring, sponsorId: number): Observable<void> {
    return this.http.delete<void>(`${this.base(c)}/${sponsorId}`);
  }

  ajouterVersement(c: CibleSponsoring, sponsorId: number, dto: VersementSaveDTO): Observable<SponsorDTO> {
    return this.http.post<SponsorDTO>(`${this.base(c)}/${sponsorId}/versements`, dto);
  }

  supprimerVersement(c: CibleSponsoring, sponsorId: number, versementId: number): Observable<SponsorDTO> {
    return this.http.delete<SponsorDTO>(`${this.base(c)}/${sponsorId}/versements/${versementId}`);
  }

  marquerInstalle(c: CibleSponsoring, sponsorId: number, emplacementId: number,
                  installe: boolean): Observable<SponsorDTO> {
    return this.http.patch<SponsorDTO>(
      `${this.base(c)}/${sponsorId}/emplacements/${emplacementId}/installe`, { installe });
  }
}
