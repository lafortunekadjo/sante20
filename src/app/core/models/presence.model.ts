import { Match } from "./match.model";
import { Membre } from "./membre.model";

export interface Presence {
  id?: number; // Optionnel car absent lors de la création
  membre: Membre;
  match: Match;
  aJoue: boolean;
  estCapitaine: boolean;
  equipePosition: number;
  equipeMatch: string;
  present: boolean;
  /** Venu mais n'a pas joué : SURNOMBRE | BLESSE | ARBITRE | REMPLACANT | AUTRE. */
  motifNonJoue?: string | null;
  /** Rôle d'arbitre désigné depuis la feuille (venu sans jouer) : devient l'arbitre du match à l'enregistrement. */
  roleArbitre?: 'PRINCIPAL' | 'ASSISTANT' | null;
  estHommeDuMatch: boolean;
  estHommeDuMatchEq: boolean;
  nomOccasionnel?: string;
  /** Heure d'arrivée : celle du check-in au stade, ou de la tentative hors rayon validée par le responsable (ISO, heure de Douala). */
  timestamp?: string | null;
  /** Check-in contrôlé : le joueur était bien dans le rayon du stade. */
  locationValid?: boolean;
  /** Arrivée hors rayon validée à la main par le responsable (stade mal placé, par exemple). */
  arriveeValideeResponsable?: boolean;
  passes: number; // Commun au Foot, Basket et Hand

  // --- SECTION FOOTBALL ---
  buts: number;
  butsContreSonCamp: number;
  penalti: number;
  cartonsJaunes: number;
  cartonsRouges: number;
  estGardien: boolean;

  // --- SECTION BASKETBALL (DÉTAILLÉ) ---
  points: number;       // Calculé : (3*p3) + (2*p2) + lf
  paniers2pts: number;
  paniers3pts: number;
  lancersFrancs: number;
  rebonds: number;
  interceptions: number;
  contres: number;
  fautes: number;

  // --- SECTION HANDBALL ---
  jets7m: number;
  deuxMinutes: number; // Nombre d'exclusions
}