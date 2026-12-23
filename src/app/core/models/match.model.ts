// match.model.ts - Modèle amélioré

import { Groupe } from "./groupe.model";
import { Equipe } from "./groupe.model copy";
import { Membre } from "./membre.model";

export type TypeMatch = 'INTERNE' | 'DUEL' | 'AMICAL' | 'ANNIVERSAIRE';

export type SourceAdversaire = 'GROUPE_EXISTANT' | 'INVITATION' | 'MANUEL';

/** Catégorie d'un match : elle décide dans quels classements il compte. */
export type CategorieMatch = 'CHAMPIONNAT' | 'SEANCE' | 'DUEL_GALA' | 'AMICAL' | 'AUTRE';
export const CATEGORIES_MATCH: CategorieMatch[] = ['CHAMPIONNAT', 'SEANCE', 'DUEL_GALA', 'AMICAL', 'AUTRE'];

export interface Match {
  id: number;
  groupe: Groupe;
  /** Groupe qui a créé la feuille, en version légère : le serveur ne sérialise pas `groupe`. Utiliser groupeCreateurDe(match). */
  groupeCreateur?: { id: number; nom: string; abreviation?: string | null };
  typeMatch: TypeMatch;
  /** Catégorie du match (celle choisie, sinon celle par défaut calculée par le serveur) ; '' = par défaut. */
  categorie?: CategorieMatch | '';
  dateMatch: string;
  lieu?: string;
  heureMatch?: string;
  commentaire?: string;
  
  // ===== ÉQUIPES INTERNES (INTERNE, DUEL, ANNIVERSAIRE) =====
  equipe1?: Equipe;           // Première équipe interne
  equipe2?: Equipe;           // Deuxième équipe interne
  
  // ===== ADVERSAIRE EXTERNE (AMICAL) =====
  sourceAdversaire?: SourceAdversaire;
  groupeAdverse?: Groupe;           // Si adversaire = groupe existant
  /** Amical entre deux groupes validé par les deux équipes : ses événements ne se modifient plus (les joueurs, si). */
  evenementsVerrouilles?: boolean;
  nomAdversaireManuel?: string;     // Si adversaire saisi manuellement
  invitationId?: number;            // Si adversaire via invitation
  
  // ===== ANNIVERSAIRE =====
  membresAnniversaire?: Membre[];   // Liste des membres fêtés (peut être multiple)
  
  // ===== SCORES =====
  scoreEquipe1?: number;
  scoreEquipe2?: number;
  scoreAdversaire?: number;         // Pour match amical
  
  // ===== FORFAIT =====
  forfait: boolean;
  equipeForfait?: string;
  /** Score à la mi-temps (saisie détaillée ou manuelle). */
  scoreMiTemps1?: number | null;
  scoreMiTemps2?: number | null;
  /** Journée sans match : les joueurs sont venus mais le match n'a pas eu lieu. */
  matchNonJoue?: boolean | null;
  /** PLUIE | ADVERSAIRE_ABSENT | TERRAIN | EFFECTIF | AUTRE. */
  motifNonJoue?: string | null;
  
  // ===== OFFICIELS =====
  arbitrePrincipal?: Membre | null;
  arbitrePrincipalNomOccasionnel?: string | null;
  arbitreAssistant?: Membre | null;
  arbitreAssistantNomOccasionnel?: string | null;
  rapporteur?: Membre | null;
  rapporteurNomOccasionnel?: string | null;
  
  // ===== MÉDIAS =====
  mediaUrls: string[];
}

// ===== DTOs pour la création/mise à jour =====

export interface CreateMatchDTO {
  typeMatch: TypeMatch;
  /** Catégorie du match (celle choisie, sinon celle par défaut calculée par le serveur) ; '' = par défaut. */
  categorie?: CategorieMatch | '';
  dateMatch: string;
  /** Heure du match « HH:mm ». Facultative : par défaut l'heure de jeu du groupe. */
  heureMatch?: string;
  lieu?: string;
  commentaire?: string;
  
  // Pour INTERNE et DUEL
  equipe1Id?: number;
  equipe2Id?: number;
  
  // Pour AMICAL
  sourceAdversaire?: SourceAdversaire;
  groupeAdverseId?: number;
  nomAdversaireManuel?: string;
  
  // Pour ANNIVERSAIRE
  membresAnniversaireIds?: number[];
  
  // Officiels
  arbitrePrincipalId?: number;
  arbitrePrincipalNom?: string;
  arbitreAssistantId?: number;
  arbitreAssistantNom?: string;
  rapporteurId?: number;
  rapporteurNom?: string;
}

export interface UpdateMatchDTO extends CreateMatchDTO {
  scoreEquipe1?: number;
  scoreEquipe2?: number;
  scoreAdversaire?: number;
  forfait?: boolean;
  equipeForfait?: string;
}

// ===== Interface pour l'affichage =====

export interface MatchDisplay extends Match {
  // Computed properties
  titreMatch: string;           // Ex: "Jaune vs Rouge" ou "FC Lions vs AS Yaoundé"
  statutMatch: 'JOUE' | 'MANQUE' | 'A_VENIR';
  canEdit: boolean;
  canAccessPresences: boolean;
}

// ===== Helper functions =====

/** Le groupe qui a créé le match (équipe 1 d'un amical) : `groupe` s'il est présent, sinon la version légère du serveur. */
export function groupeCreateurDe(match: Match): { id?: number | null; nom?: string | null; abreviation?: string | null } | undefined {
  return (match as any)?.groupe ?? match?.groupeCreateur;
}

export function getMatchTitle(match: Match): string {
  switch (match.typeMatch) {
    case 'INTERNE':
    case 'DUEL':
      return `${match.equipe1?.nom || 'Équipe 1'} vs ${match.equipe2?.nom || 'Équipe 2'}`;
    
    case 'AMICAL':
      // noms complets dans le titre (équipe 1 = le groupe créateur)
      return `${groupeCreateurDe(match)?.nom || 'Locale'} vs ${match.groupeAdverse?.nom || match.nomAdversaireManuel || 'Adversaire'}`;
    
    case 'ANNIVERSAIRE':
      const fetes = match.membresAnniversaire?.map(m => m.prenom).join(', ') || '';
      return `Anniversaire de ${fetes}`;
    
    default:
      return 'Match';
  }
}

export function getEquipeNames(match: Match): [string, string] {
  switch (match.typeMatch) {
    case 'INTERNE':
    case 'DUEL':
      return [
        match.equipe1?.nom || 'Équipe 1',
        match.equipe2?.nom || 'Équipe 2'
      ];
    
    case 'AMICAL':
      return nomsAmical(match);

    case 'ANNIVERSAIRE':
      return ['Équipe Fêtés', 'Équipe Adverses'];

    default:
      return ['Équipe 1', 'Équipe 2'];
  }
}

/**
 * Noms des deux équipes d'un amical, toujours dans l'ordre de la feuille : équipe 1 = le groupe qui l'a créée, équipe 2 =
 * son adversaire. Jamais « le groupe de la personne qui regarde » : quand l'adversaire ouvre le match, son nom s'affichait deux fois.
 * @param repli nom à utiliser si le match ne porte pas son groupe (ex. le groupe actif)
 */
export function nomsAmical(match: Match, repli?: { abreviation?: string | null; nom?: string | null } | null): [string, string] {
  const createur: any = groupeCreateurDe(match) ?? repli;
  const adverse: any = match.groupeAdverse;
  return [
    createur?.abreviation || createur?.nom || 'Locale',
    adverse ? (adverse.abreviation || adverse.nom || adverse.libelle || 'Adverse')
            : (match.nomAdversaireManuel || (match as any).adversaire || 'Adverse')
  ];
}

/**
 * Score affiché d'un match, un seul calcul pour toutes les listes.
 * Dans un amical, le score de l'adversaire existe sous deux formes : `scoreAdversaire` (saisi à la main, ou total de ses
 * buteurs) et `scoreEquipe2` (recalculé depuis les joueurs listés, buts contre son camp compris). L'une peut valoir 0 ou
 * rester vide pendant que l'autre est renseignée : on retient la plus grande (comme le fait le serveur pour les rapports).
 */
export function getScores(match: Match): [number | null, number | null] {
  const s1 = match.scoreEquipe1 ?? null;
  const e2 = match.scoreEquipe2 ?? null;
  const adv = match.scoreAdversaire ?? null;
  if (match.typeMatch === 'AMICAL') {
    return [s1, e2 == null && adv == null ? null : Math.max(e2 ?? 0, adv ?? 0)];
  }
  return [s1, e2 ?? adv];
}