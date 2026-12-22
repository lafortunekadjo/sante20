// services/association-api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environment';
import { ModePaiementSponsor } from './competition/sponsoring-api.service';

export interface QgDTO {
  nom?: string | null; adresse?: string | null; latitude?: number | null; longitude?: number | null;
  horaires?: string | null; telephone?: string | null; email?: string | null;
  description?: string | null; photoUrl?: string | null;
}

export interface VitrineDTO { matchs: boolean; resultats: boolean; evenements: boolean; }

export interface EvenementAdminDTO {
  id: number; nom: string; type?: string | null; date: string; description?: string | null; publie: boolean; publiable: boolean;
}

export interface AssociationConfigDTO {
  groupeId: number; groupeNom: string; devise: string; active: boolean;
  presentation?: string | null; qg: QgDTO; vitrine: VitrineDTO; couvertureUrl?: string | null;
  couleurAssociation?: string | null; designCarte: DesignCarte;
}

export type DesignCarte = 'CLASSIQUE' | 'MODERNE' | 'PREMIUM' | 'SPORTIF';

export interface NiveauAdhesionDTO {
  id: number; nom: string; description?: string | null; prix: number; dureeMois: number; couleur: string;
  rang: number; actif: boolean; avantages: string[]; cartesValides: number;
}

export interface NiveauSaveDTO {
  nom: string; description?: string | null; prix: number; dureeMois: number; couleur: string;
  actif: boolean; avantages: string[];
}

export interface PaiementDTO {
  id: number; date: string; montant: number; mode: ModePaiementSponsor; commentaire?: string | null;
}

export type StatutCarteEffectif = 'VALIDE' | 'NON_REGLEE' | 'EXPIREE' | 'A_VENIR' | 'SUSPENDUE' | 'ANNULEE';

export interface CarteDTO {
  id: number; niveauId: number; niveauNom: string; couleur: string; dateDebut: string; dateFin: string;
  montantDu: number; montantPaye: number; reste: number; statut: StatutCarteEffectif;
  statutAdmin: 'ACTIVE' | 'SUSPENDUE' | 'ANNULEE'; paiements: PaiementDTO[];
}

export interface AdherentDTO {
  id: number; numero: string; nom: string; prenom?: string | null; telephone?: string | null; email?: string | null;
  photoUrl?: string | null; membreId?: number | null; actif: boolean; notes?: string | null;
  codeVerification: string; carte?: CarteDTO | null; nbCartes: number;
}

export interface AdherentSaveDTO {
  nom: string; prenom?: string | null; telephone?: string | null; email?: string | null; photoUrl?: string | null;
  membreId?: number | null; actif?: boolean; notes?: string | null;
}

export interface MembreChoixDTO { id: number; nom: string; prenom?: string | null; telephone?: string | null; email?: string | null; }

export interface AssociationRecapDTO {
  devise: string; adherents: number; cartesValides: number; expirentBientot: number; nonReglees: number;
  encaisse: number; reste: number; parNiveau: { niveau: string; couleur: string; cartesValides: number }[];
}

export interface OffrePubliqueDTO { sponsor: string; logoUrl?: string | null; description: string; }

export interface VerificationDTO {
  statut: string; valide: boolean; message: string; association?: string | null; logoUrl?: string | null;
  nom?: string | null; numero?: string | null; niveau?: string | null; couleur?: string | null;
  dateDebut?: string | null; dateFin?: string | null; avantages: string[]; offres: OffrePubliqueDTO[];
  photoUrl?: string | null; couleurAssociation?: string | null;
}

export interface PresentationDTO {
  groupeId: number; nom: string; logoUrl?: string | null; devise: string; presentation?: string | null; qg: QgDTO;
  niveaux: { nom: string; description?: string | null; prix: number; dureeMois: number; couleur: string; avantages: string[] }[];
  sponsors: { id: number; nom: string; logoUrl?: string | null; niveau: string }[];
  vitrine: VitrineDTO; adherents: number;
  prochainsMatchs: { date: string; heure?: string | null; type: string; equipe1: string; equipe2: string; lieu?: string | null }[];
  derniersResultats: { date: string; type: string; equipe1: string; equipe2: string; score1: number; score2: number; gagnant: number }[];
  evenements: { id: number; nom: string; type?: string | null; date: string; description?: string | null }[];
  couvertureUrl?: string | null; photos: string[]; membres: number; matchsJoues: number; couleurAssociation?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AssociationApiService {

  private http = inject(HttpClient);
  private admin(groupeId: number) { return `${environment.apiUrl}/association/${groupeId}`; }
  private pub = `${environment.apiUrl}/public/association`;

  // ── Gestion ──────────────────────────────────────────────
  config(g: number): Observable<AssociationConfigDTO> { return this.http.get<AssociationConfigDTO>(`${this.admin(g)}/config`); }

  modifierConfig(g: number, dto: { active?: boolean; presentation?: string | null; qg?: QgDTO; vitrine?: VitrineDTO; couvertureUrl?: string | null;
    couleurAssociation?: string | null; designCarte?: DesignCarte }): Observable<AssociationConfigDTO> {
    return this.http.put<AssociationConfigDTO>(`${this.admin(g)}/config`, dto);
  }

  evenements(g: number): Observable<EvenementAdminDTO[]> { return this.http.get<EvenementAdminDTO[]>(`${this.admin(g)}/evenements`); }
  publierEvenement(g: number, id: number, publie: boolean): Observable<EvenementAdminDTO[]> {
    return this.http.put<EvenementAdminDTO[]>(`${this.admin(g)}/evenements/${id}/publication`, { publie });
  }

  recap(g: number): Observable<AssociationRecapDTO> { return this.http.get<AssociationRecapDTO>(`${this.admin(g)}/recap`); }

  niveaux(g: number): Observable<NiveauAdhesionDTO[]> { return this.http.get<NiveauAdhesionDTO[]>(`${this.admin(g)}/niveaux`); }
  creerNiveau(g: number, dto: NiveauSaveDTO): Observable<NiveauAdhesionDTO> { return this.http.post<NiveauAdhesionDTO>(`${this.admin(g)}/niveaux`, dto); }
  modifierNiveau(g: number, id: number, dto: NiveauSaveDTO): Observable<NiveauAdhesionDTO> { return this.http.put<NiveauAdhesionDTO>(`${this.admin(g)}/niveaux/${id}`, dto); }
  supprimerNiveau(g: number, id: number): Observable<void> { return this.http.delete<void>(`${this.admin(g)}/niveaux/${id}`); }

  adherents(g: number, q?: string): Observable<AdherentDTO[]> {
    let p = new HttpParams();
    if (q) p = p.set('q', q);
    return this.http.get<AdherentDTO[]>(`${this.admin(g)}/adherents`, { params: p });
  }
  creerAdherent(g: number, dto: AdherentSaveDTO): Observable<AdherentDTO> { return this.http.post<AdherentDTO>(`${this.admin(g)}/adherents`, dto); }
  modifierAdherent(g: number, id: number, dto: AdherentSaveDTO): Observable<AdherentDTO> { return this.http.put<AdherentDTO>(`${this.admin(g)}/adherents/${id}`, dto); }
  supprimerAdherent(g: number, id: number): Observable<void> { return this.http.delete<void>(`${this.admin(g)}/adherents/${id}`); }
  /** Envoie la photo de l'adhérent (imprimée sur sa carte). */
  televerserPhoto(g: number, id: number, fichier: File): Observable<AdherentDTO> {
    const fd = new FormData();
    fd.append('file', fichier);
    return this.http.post<AdherentDTO>(this.admin(g) + '/adherents/' + id + '/photo', fd);
  }
  retirerPhoto(g: number, id: number): Observable<AdherentDTO> { return this.http.delete<AdherentDTO>(this.admin(g) + '/adherents/' + id + '/photo'); }

  /** Aperçu d'un design de carte avec la couleur choisie (couleur : RRGGBB sans dièse). */
  apercuCarte(g: number, design: DesignCarte, couleur: string | null, adherentId?: number | null, niveauId?: number | null): Observable<Blob> {
    let p = new HttpParams().set('design', design);
    if (couleur) p = p.set('couleur', couleur.replace('#', ''));
    if (adherentId) p = p.set('adherentId', adherentId);
    if (niveauId) p = p.set('niveauId', niveauId);
    return this.http.get(this.admin(g) + '/carte-apercu', { params: p, responseType: 'blob' });
  }

  membres(g: number): Observable<MembreChoixDTO[]> { return this.http.get<MembreChoixDTO[]>(`${this.admin(g)}/membres`); }

  emettreCarte(g: number, adherentId: number, niveauId: number, dateDebut?: string | null): Observable<AdherentDTO> {
    return this.http.post<AdherentDTO>(`${this.admin(g)}/adherents/${adherentId}/cartes`, { niveauId, dateDebut: dateDebut || null });
  }
  changerStatut(g: number, carteId: number, statut: 'ACTIVE' | 'SUSPENDUE' | 'ANNULEE'): Observable<AdherentDTO> {
    return this.http.patch<AdherentDTO>(`${this.admin(g)}/cartes/${carteId}/statut`, { statut });
  }
  ajouterPaiement(g: number, carteId: number, dto: { date?: string | null; montant: number; mode: ModePaiementSponsor; commentaire?: string | null }): Observable<AdherentDTO> {
    return this.http.post<AdherentDTO>(`${this.admin(g)}/cartes/${carteId}/paiements`, dto);
  }
  supprimerPaiement(g: number, carteId: number, paiementId: number): Observable<AdherentDTO> {
    return this.http.delete<AdherentDTO>(`${this.admin(g)}/cartes/${carteId}/paiements/${paiementId}`);
  }

  // ── Public ───────────────────────────────────────────────
  presentation(g: number): Observable<PresentationDTO> { return this.http.get<PresentationDTO>(`${this.pub}/${g}`); }
  verifier(code: string): Observable<VerificationDTO> { return this.http.get<VerificationDTO>(`${this.pub}/verifier/${encodeURIComponent(code)}`); }
  urlCarteImage(code: string): string { return `${this.pub}/carte/${encodeURIComponent(code)}/image`; }
  urlCartePdf(code: string): string { return `${this.pub}/carte/${encodeURIComponent(code)}/pdf`; }
  urlAffiche(g: number): string { return `${this.pub}/${g}/affiche`; }
  afficheBlob(g: number): Observable<Blob> { return this.http.get(this.urlAffiche(g), { responseType: 'blob' }); }
  carteBlob(code: string): Observable<Blob> { return this.http.get(this.urlCarteImage(code), { responseType: 'blob' }); }

  // ── Galerie et bannière (responsable) ────────────────────
  galerie(g: number): Observable<PhotoGalerieDTO[]> { return this.http.get<PhotoGalerieDTO[]>(`${this.admin(g)}/galerie`); }
  ajouterPhoto(g: number, fichier: File, legende?: string): Observable<PhotoGalerieDTO> {
    const fd = new FormData();
    fd.append('file', fichier);
    if (legende) fd.append('legende', legende);
    return this.http.post<PhotoGalerieDTO>(`${this.admin(g)}/galerie`, fd);
  }
  modifierPhoto(g: number, id: number, dto: { legende?: string | null; ordre?: number | null }): Observable<PhotoGalerieDTO> {
    return this.http.put<PhotoGalerieDTO>(`${this.admin(g)}/galerie/${id}`, dto);
  }
  supprimerPhotoGalerie(g: number, id: number): Observable<void> { return this.http.delete<void>(`${this.admin(g)}/galerie/${id}`); }
  /** Téléverse la bannière de la page publique ; renvoie son adresse. */
  televerserCouverture(g: number, fichier: File): Observable<{ url: string }> {
    const fd = new FormData();
    fd.append('file', fichier);
    return this.http.post<{ url: string }>(`${this.admin(g)}/couverture`, fd);
  }

  // ── Adhésion en ligne : réglages et demandes (responsable) ──
  adhesionConfig(g: number): Observable<AdhesionConfigDTO> { return this.http.get<AdhesionConfigDTO>(`${this.admin(g)}/adhesion-config`); }
  modifierAdhesionConfig(g: number, dto: AdhesionConfigDTO): Observable<AdhesionConfigDTO> {
    return this.http.put<AdhesionConfigDTO>(`${this.admin(g)}/adhesion-config`, dto);
  }
  demandes(g: number, statut?: StatutDemandeAdhesion | null): Observable<DemandeAdhesionDTO[]> {
    let p = new HttpParams();
    if (statut) p = p.set('statut', statut);
    return this.http.get<DemandeAdhesionDTO[]>(`${this.admin(g)}/demandes`, { params: p });
  }
  accepterDemande(g: number, id: number, dto: { montantRecu: number | null; mode: ModePaiementSponsor }): Observable<DemandeAdhesionDTO> {
    return this.http.post<DemandeAdhesionDTO>(`${this.admin(g)}/demandes/${id}/accepter`, dto);
  }
  refuserDemande(g: number, id: number, motif: string): Observable<DemandeAdhesionDTO> {
    return this.http.post<DemandeAdhesionDTO>(`${this.admin(g)}/demandes/${id}/refuser`, { motif });
  }

  // ── Adhésion en ligne : la personne qui demande ──────────
  offreAdhesion(g: number): Observable<OffreAdhesionDTO> { return this.http.get<OffreAdhesionDTO>(`${this.pub}/${g}/adhesion`); }
  demanderAdhesion(g: number, dto: DemandeAdhesionSaisie, recu?: File | null): Observable<DemandeAdhesionDTO> {
    const fd = new FormData();
    fd.append('niveauId', String(dto.niveauId));
    fd.append('nom', dto.nom);
    fd.append('prenom', dto.prenom);
    if (dto.telephone) fd.append('telephone', dto.telephone);
    if (dto.email) fd.append('email', dto.email);
    if (dto.message) fd.append('message', dto.message);
    if (dto.referencePaiement) fd.append('referencePaiement', dto.referencePaiement);
    if (dto.montantDeclare != null) fd.append('montantDeclare', String(dto.montantDeclare));
    if (recu) fd.append('recu', recu);
    return this.http.post<DemandeAdhesionDTO>(`${environment.apiUrl}/adhesions/association/${g}`, fd);
  }
  mesDemandes(): Observable<DemandeAdhesionDTO[]> { return this.http.get<DemandeAdhesionDTO[]>(`${environment.apiUrl}/adhesions/mes-demandes`); }
  annulerDemande(id: number): Observable<DemandeAdhesionDTO> { return this.http.delete<DemandeAdhesionDTO>(`${environment.apiUrl}/adhesions/demandes/${id}`); }
  /** Le reçu joint : visible par la personne et par le responsable (lu avec le jeton, jamais en lien public). */
  recuBlob(demandeId: number): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/adhesions/demandes/${demandeId}/recu`, { responseType: 'blob' });
  }
}

export interface PhotoGalerieDTO { id: number; url: string; legende?: string | null; ordre: number; }

export interface AdhesionConfigDTO { ouverte: boolean; instructions?: string | null; }

export type StatutDemandeAdhesion = 'EN_ATTENTE' | 'ACCEPTEE' | 'REFUSEE' | 'ANNULEE';

export interface DemandeAdhesionDTO {
  id: number; groupeId: number; groupeNom: string; niveauId: number; niveauNom: string; prix: number;
  nom: string; prenom: string; telephone?: string | null; email?: string | null; message?: string | null;
  referencePaiement?: string | null; montantDeclare?: number | null; aRecu: boolean; statut: StatutDemandeAdhesion;
  motifRefus?: string | null; creeLe: string; dateTraitement?: string | null; traitePar?: string | null; adherentId?: number | null;
}

export interface DemandeAdhesionSaisie {
  niveauId: number; nom: string; prenom: string; telephone?: string | null; email?: string | null;
  message?: string | null; referencePaiement?: string | null; montantDeclare?: number | null;
}

export interface OffreAdhesionDTO {
  groupeId: number; groupeNom: string; logoUrl?: string | null; couleur?: string | null; devise: string; ouverte: boolean;
  instructions?: string | null;
  niveaux: { id: number; nom: string; description?: string | null; prix: number; dureeMois: number; couleur: string; avantages: string[] }[];
  maDemande?: DemandeAdhesionDTO | null;
}
