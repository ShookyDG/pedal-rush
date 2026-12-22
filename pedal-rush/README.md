# 🏁 Pedal Rush — version multi-écrans (Cloudflare)

Votre jeu d'origine, avec un nouveau mode **« Plusieurs écrans »** :

1. **Écran principal** (TV / PC) : choix *1 écran* ou *Plusieurs écrans*.
2. En multi-écrans, un **QR code** s'affiche. Chaque joueur le scanne avec son smartphone.
3. Sur le **smartphone** : pseudo + couleur + bouton **Let's go 🚀**.
4. Sur l'écran principal, les pseudos prêts apparaissent. On règle les options (robots, tours, garage, météo…) puis **GO 🏁**.
5. L'écran principal affiche les **circuits** ; on en choisit un.
6. Pendant la course : la piste est sur l'écran principal, et **le tableau de bord (rapports, cartes, réactions, atelier…) est sur chaque téléphone, aux couleurs de la voiture**.

Le mode « 1 écran » d'origine est conservé tel quel.

## Plein écran

- **Écran principal** : bouton ⛶ en haut à droite, ou touche **F**.
- **Téléphones** : bouton ⛶ en haut. Sur iPhone, Safari n'autorise pas le plein écran d'une page web : utilisez *Partager → Sur l'écran d'accueil*, puis ouvrez le jeu depuis l'icône.

## Carte du circuit en plein écran

- **Écran principal** : bouton **⛶ Carte plein écran** sur la piste (sous « Vue d’ensemble »), ou touche **C**. Seule la carte occupe l'écran et le circuit s'affiche en entier ; votre vue (Suivre / Ensemble) est rétablie en quittant. « Vue d’ensemble / Suivre » reste utilisable. Pour quitter : **🗗 Quitter**, la touche **C** ou **Échap**.
- **Téléphones** : dans la vue 🗺 Piste, bouton **⛶ Plein écran** (absent sur iPhone, où la vue Piste occupe déjà tout l'écran).

## Anti-veille

L'écran principal et les téléphones empêchent la mise en veille tant que la page est ouverte : API *Wake Lock* du navigateur (HTTPS requis, ce qui est le cas sur Cloudflare), avec en secours une mini-vidéo muette invisible pour les navigateurs sans Wake Lock. Le verrou est repris automatiquement quand on revient sur la page. Limite : si le joueur verrouille lui-même son téléphone avec le bouton latéral, ou si l'économiseur de batterie l'impose, le système reprend la main.

## Musique

La musique d'ambiance est `public/turbo-circuit.mp3` (*Turbo Circuit*), jouée en boucle par l'écran principal uniquement (volume plus bas pendant la course). Le bouton 🎵 l'active ou la coupe. Pour changer de morceau, remplacez ce fichier en gardant le même nom.

## Déployer sur Cloudflare (gratuit)

Prérequis : un compte Cloudflare et Node.js 18+.

```bash
npm install
npx wrangler login      # une seule fois, ouvre le navigateur
npx wrangler deploy
```

Wrangler affiche l'adresse du jeu, du type `https://pedal-rush.<votre-compte>.workers.dev`.
Ouvrez cette adresse sur l'écran principal : c'est tout. Le nom `pedal-rush` se change dans `wrangler.jsonc` (`"name"`).

## Tester en local

```bash
npm run dev
```

Ouvrez le jeu sur l'écran principal avec **l'adresse IP de votre ordinateur** (ex. `http://192.168.1.20:8787`), pas `localhost`, sinon le QR code pointerait vers `localhost` et les téléphones (sur le même Wi-Fi) ne pourraient pas se connecter. Un avertissement s'affiche dans ce cas.

## Comment ça marche

```
 Smartphones  ──WebSocket──►  Worker + Durable Object "Room"  ◄──WebSocket──  Écran principal
 (manettes)                   (simple relais, 1 salle = 1 code)                (le jeu tourne ici)
```

- **Tout le jeu (règles, tirages, robots) tourne sur l'écran principal**, qui est l'arbitre : pas de triche possible depuis un téléphone.
- Pour chaque joueur, l'écran principal fabrique son tableau de bord et en envoie une copie HTML à son téléphone ; les appuis du téléphone sont renvoyés et exécutés sur l'écran principal. Toutes les fonctions du jeu (cartes, rapports, réactions, boost, aspiration, atelier, sponsors, championnat…) restent donc identiques.
- Les téléphones se reconnectent automatiquement (écran verrouillé, perte de réseau) et retrouvent leur tableau de bord en cours.
- Le code de salle (5 caractères) est mémorisé sur l'écran principal : recharger la page garde le même QR code. Un code appartient au premier écran principal qui l'utilise.

## Différences avec le mode « 1 écran »

- **Planification simultanée** : tous les joueurs choisissent leurs cartes en même temps (plus d'« passez-moi l'appareil »). Le tour se joue ensuite dans l'ordre habituel.
- **Le coup planifié reste secret** : le « fantôme jaune » de l'aperçu n'est pas affiché sur l'écran principal pendant la planification. Chaque joueur le voit sur son téléphone avec le bouton **🗺 Piste** (circuit, toutes les voitures, et le fantôme de son coup en cours ; boutons *Ensemble / Suivre*). Le fantôme s'affiche toujours sur l'écran principal pour l'aspiration, qui est publique.
- Les bulles d'astuces flottantes de l'écran principal sont coupées ; les astuces restent dans le tableau de bord du téléphone (bouton 💡 pour les masquer).
- Les cartes révélées s'affichent sur l'écran principal ; la main reste privée.
- Si un téléphone se déconnecte en pleine partie, la partie l'attend (un bandeau l'indique).

## Fichiers

| Fichier | Rôle |
|---|---|
| `public/index.html` | Écran principal (le jeu + salle multi-écrans + QR code) |
| `public/play/index.html` | Page manette des smartphones |
| `src/worker.js` | Worker + Durable Object (relais WebSocket) |
| `wrangler.jsonc` | Configuration Cloudflare |
| `tools/build.py` | Régénère `public/` à partir du jeu d'origine : `python3 tools/build.py tools/Pedal_Rush_original.html` |
| `tools/mock-relay.js` | Relais local de test (`npm i ws`, puis `node tools/mock-relay.js` → http://localhost:8799) |

## Remarques

- Le QR code est généré par la bibliothèque `qrcode-generator` chargée depuis jsDelivr (cdnjs en secours) : l'écran principal doit avoir accès à Internet. Si elle est indisponible, le code de salle et l'adresse restent affichés et les joueurs peuvent aller sur `/play/` et saisir le code. Pour un usage hors-ligne, copiez `qrcode.js` dans `public/` et changez l'URL du `<script>` dans `index.html`.
- Maximum 6 voitures (joueurs + robots), comme dans le jeu d'origine.
- Vérifiez les quotas actuels du plan gratuit Cloudflare (Workers / Durable Objects) sur leur site si vous organisez de grosses soirées.
