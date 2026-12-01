import { t } from '../i18n/traduire';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { environment } from '../../environment';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { FileOpener } from '@capacitor-community/file-opener';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class MatchImageService {

  private readonly API_URL = `${environment.apiUrl}/matches`;

  constructor(
    private http: HttpClient,
    private snackBar: MatSnackBar
  ) {}

  /**
   * Télécharger l'image de la feuille de match
   * @param matchId ID du match
   * @param format 'full' ou 'story'
   */
 downloadMatchImage(matchId: number, format: 'full' | 'story' = 'full', fond: string = 'NUIT'): void {
  this.snackBar.open(t('ui.ts_generation_de_l_image_0972'), '', { duration: 2000 });

  this.http.get(`${this.API_URL}/${matchId}/image?format=${format}&fond=${fond}`, {
    responseType: 'blob'
  }).subscribe({
    next: async (blob) => {
      const fileName = `feuille-match-${matchId}-${format}.png`;

      if (Capacitor.isNativePlatform()) {
        // --- LOGIQUE MOBILE (Android/APK) ---
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onloadend = async () => {
          const base64data = reader.result as string;

          try {
            // 1. Enregistrer le fichier
            const savedFile = await Filesystem.writeFile({
              path: fileName,
              data: base64data,
              directory: Directory.Documents,
              recursive: true
            });

            // 2. Ouvrir le fichier pour que l'utilisateur puisse le voir/partager
            await FileOpener.open({
              filePath: savedFile.uri,
              contentType: 'image/png'
            });

            this.snackBar.open(t('ui.ts_image_enregistree_dans_documents_e8d1'), '✓', { duration: 3000 });
          } catch (error) {
            console.error('Erreur stockage mobile:', error);
            this.snackBar.open(t('ui.ts_erreur_d_enregistrement_sur_le_t_3061'), '✕', { duration: 3000 });
          }
        };
      } else {
        // --- LOGIQUE WEB (Navigateur) ---
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        window.URL.revokeObjectURL(url);

        this.snackBar.open(t('ui.ts_image_telechargee_5a9e'), '✓', { 
          duration: 3000,
          panelClass: 'snackbar-success'
        });
      }
    },
    error: (err) => {
      console.error('Erreur téléchargement image:', err);
      this.snackBar.open(t('ui.ts_erreur_lors_du_telechargement_0134'), '✕', { 
        duration: 3000,
        panelClass: 'snackbar-error'
      });
    }
  });
}

  /** Image brute (aperçu dans le choix du fond). */
  obtenirImage(matchId: number, format: 'full' | 'story' = 'full', fond: string = 'NUIT'): Observable<Blob> {
    return this.http.get(`${this.API_URL}/${matchId}/image?format=${format}&fond=${fond}`, { responseType: 'blob' });
  }

  /** Image des notes des joueurs du match (responsable) : logo, en-tête, score, tableau classé et évolution. */
  obtenirImageNotes(matchId: number, fond: string = 'DIFFUSION'): Observable<Blob> {
    return this.http.get(`${this.API_URL}/${matchId}/notes-image?fond=${fond}`, { responseType: 'blob' });
  }

  /** Fiche « Homme du match » : envoie la photo (facultative) et récupère l'image dessinée par le serveur. */
  genererFicheHdm(matchId: number, opts: { membreId: number | null; photo: Blob | null; fond: string; format: 'carte' | 'story' }): Observable<Blob> {
    const form = new FormData();
    if (opts.membreId) form.append('membreId', String(opts.membreId));
    if (opts.photo) form.append('photo', opts.photo, 'photo.jpg');
    form.append('fond', opts.fond);
    form.append('format', opts.format);
    return this.http.post(`${this.API_URL}/${matchId}/hdm`, form, { responseType: 'blob' });
  }

  /** Enregistre une image : dossier Documents sur mobile (puis ouverture), téléchargement sur le web. */
  sauvegarderBlob(blob: Blob, nomFichier: string): void {
    if (Capacitor.isNativePlatform()) {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        try {
          const fichier = await Filesystem.writeFile({ path: nomFichier, data: reader.result as string, directory: Directory.Documents, recursive: true });
          await FileOpener.open({ filePath: fichier.uri, contentType: 'image/png' });
          this.snackBar.open(t('ui.ts_image_enregistree_dans_documents_e8d1'), '✓', { duration: 3000 });
        } catch {
          this.snackBar.open(t('ui.ts_erreur_d_enregistrement_sur_le_t_3061'), '✕', { duration: 3000 });
        }
      };
      return;
    }
    const url = window.URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nomFichier;
    lien.click();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }

  /** Partage une image : feuille de partage native sur mobile, Web Share sinon, téléchargement en dernier recours. */
  async partagerBlob(blob: Blob, nomFichier: string, titre: string): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        const base64: string = await new Promise((ok, ko) => {
          const reader = new FileReader();
          reader.onloadend = () => ok(reader.result as string);
          reader.onerror = ko;
          reader.readAsDataURL(blob);
        });
        const fichier = await Filesystem.writeFile({ path: 'tmp_' + nomFichier, data: base64, directory: Directory.Cache });
        await Share.share({ title: titre, url: fichier.uri, dialogTitle: 'Partager via' });
        return;
      }
      const file = new File([blob], nomFichier, { type: 'image/png' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: titre, files: [file] });
      } else {
        this.sauvegarderBlob(blob, nomFichier);
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') this.snackBar.open(t('ui.ts_erreur_lors_du_partage_ae92'), '✕', { duration: 3000 });
    }
  }

  generatePoster(matchId: number): Observable<Blob> {
    // Appel au endpoint backend qui utilise ImageGeneratorService
    return this.http.get(`/api/matches/${matchId}/poster`, { responseType: 'blob' });
  }
  /**
   * Partager l'image (mobile)
   */
  async shareMatchImage(matchId: number, format: 'full' | 'story' = 'full', fond: string = 'NUIT'): Promise<void> {
  try {
    this.snackBar.open(t('ui.ts_preparation_du_partage_6238'), '', { duration: 2000 });

    // 1. Récupérer l'image depuis ton API
    const blob = await this.http.get(`${this.API_URL}/${matchId}/image?format=${format}&fond=${fond}`, {
      responseType: 'blob'
    }).toPromise();

    if (!blob) throw new Error('Erreur récupération image');

    const fileName = `match-${matchId}-${format}.png`;

    // 2. Logique MOBILE (Capacitor)
    if (Capacitor.isNativePlatform()) {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        const base64data = reader.result as string;

        // On doit d'abord enregistrer le fichier temporairement pour pouvoir le partager
        const savedFile = await Filesystem.writeFile({
          path: `tmp_${fileName}`, // préfixe tmp pour indiquer un fichier temporaire
          data: base64data,
          directory: Directory.Cache // On utilise le dossier Cache pour ne pas encombrer le téléphone
        });

        // Appel de la feuille de partage native
        await Share.share({
          title: t('ui.ts_feuille_de_match_40b2'),
          text: t('ui.ts_voici_le_resume_du_match_cea9'),
          url: savedFile.uri, // Capacitor utilise l'URI interne du fichier enregistré
          dialogTitle: 'Partager via',
        });
      };
    } 
    // 3. Logique WEB (Navigator Share API)
    else if (navigator.share) {
      const file = new File([blob], fileName, { type: 'image/png' });
      const shareData: ShareData = {
        title: t('ui.ts_feuille_de_match_40b2'),
        files: [file]
      };

      if (navigator.canShare && navigator.canShare(shareData)) {
        await navigator.share(shareData);
      } else {
        this.downloadMatchImage(matchId, format, fond);
      }
    } 
    // 4. Fallback (Téléchargement si rien n'est dispo)
    else {
      this.downloadMatchImage(matchId, format, fond);
    }

  } catch (error: any) {
    if (error.name !== 'AbortError') {
      console.error('Erreur partage:', error);
      this.snackBar.open(t('ui.ts_erreur_lors_du_partage_ae92'), '✕', { duration: 3000 });
    }
  }
}

  /**
   * Obtenir l'URL de l'image (pour affichage preview)
   */
  getImageUrl(matchId: number, format: 'full' | 'story' = 'full', fond: string = 'NUIT'): string {
    return `${this.API_URL}/${matchId}/image?format=${format}&fond=${fond}`;
  }
}