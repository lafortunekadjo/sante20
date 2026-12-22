(window as any).global = window;

import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TranslateService } from '@ngx-translate/core';
import { enregistrerTraducteur } from './app/core/i18n/traduire';

registerLocaleData(localeFr, 'fr');

// En production, la console du navigateur reste muette : un console.log oublié ne doit jamais montrer de données (jeton, profil,
// réponses du serveur) à qui ouvre les outils de développement. Les erreurs et avertissements (console.error, console.warn) restent.
if (!isDevMode()) {
  const muet = () => { /* rien */ };
  console.log = muet;
  console.debug = muet;
  console.info = muet;
  console.trace = muet;
}

bootstrapApplication(AppComponent, appConfig)
  .then(ref => enregistrerTraducteur(ref.injector.get(TranslateService)))
  .catch((err) => console.error(err));
