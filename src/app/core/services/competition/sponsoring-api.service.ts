// services/sponsoring-api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environment';

export type NiveauSponsor = 'TITRE' | 'OR' | 'ARGENT' | 'BRONZE' | 'PARTENAIRE';

export type EmplacementSponsor =
  | 'BANDEROLE_STADE' | 'PANNEAU_BORD_TERRAIN' | 'ARCHE_ENTREE' | 'FOND_ZONE_MIXTE'
  | 'MAILLOT_DEVANT' | 'MAILLOT_DOS' | 'MAILLOT_MANCHE' | 'BALLON' | 'TAPIS_TOUCHE'
  | 'LOGO_VISUELS' | 'LOGO_PDF' | 'PAGE_COMPETITION'
  | 'ANNONCE_MICRO' | 'STAND' | 'REMISE_TROPHEE';

export type ModePaiementSponsor = 'ESPECES' | 'MOBILE_MONEY' | 'VIREMENT' | 'CHEQUE' | 'AUTRE';

export type StatutSponsor = 'PROMIS' | 'PARTIEL' | 'PAYE' | 'ANNULE';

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
  private base(competitionId: number) {
    return `${environment.apiUrl}/competitions/${competitionId}/sponsors`;
  }

  recap(competitionId: number): Observable<SponsoringRecapDTO> {
    return this.http.get<SponsoringRecapDTO>(this.base(competitionId));
  }

  entreprises(competitionId: number): Observable<EntrepriseChoixDTO[]> {
    return this.http.get<EntrepriseChoixDTO[]>(`${this.base(competitionId)}/entreprises`);
  }

  creer(competitionId: number, dto: SponsorSaveDTO): Observable<SponsorDTO> {
    return this.http.post<SponsorDTO>(this.base(competitionId), dto);
  }

  modifier(competitionId: number, sponsorId: number, dto: SponsorSaveDTO): Observable<SponsorDTO> {
    return this.http.put<SponsorDTO>(`${this.base(competitionId)}/${sponsorId}`, dto);
  }

  supprimer(competitionId: number, sponsorId: number): Observable<void> {
    return this.http.delete<void>(`${this.base(competitionId)}/${sponsorId}`);
  }

  ajouterVersement(competitionId: number, sponsorId: number, dto: VersementSaveDTO): Observable<SponsorDTO> {
    return this.http.post<SponsorDTO>(`${this.base(competitionId)}/${sponsorId}/versements`, dto);
  }

  supprimerVersement(competitionId: number, sponsorId: number, versementId: number): Observable<SponsorDTO> {
    return this.http.delete<SponsorDTO>(`${this.base(competitionId)}/${sponsorId}/versements/${versementId}`);
  }

  marquerInstalle(competitionId: number, sponsorId: number, emplacementId: number,
                  installe: boolean): Observable<SponsorDTO> {
    return this.http.patch<SponsorDTO>(
      `${this.base(competitionId)}/${sponsorId}/emplacements/${emplacementId}/installe`, { installe });
  }
}
