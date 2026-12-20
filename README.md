# Ocazbike

Application de gestion pour un magasin de vélos : une API Bun/Elysia et une
interface web React. L'API utilise SQLite pour ses données.

## Démarrage local

Prérequis : Git, [Bun](https://bun.sh/docs/installation), OpenSSL et unzip.
Depuis la racine du dépôt, si `da/.env` n'existe pas encore :

```sh
cp da/.env.example da/.env
```

Dans `da/.env`, renseigner :

- `JWT_SECRET` : une valeur aléatoire privée d'au moins 32 caractères ;
- `ENCRYPTION_KEY` : une clé aléatoire de 64 caractères hexadécimaux ;
- `BOOTSTRAP_ADMIN_PASSWORD` : un mot de passe d'au moins 12 caractères pour
  créer le premier administrateur.

Pour générer séparément les deux premières valeurs, lancer deux fois
`openssl rand -hex 32` et copier chaque résultat dans la variable correspondante.
Ne pas partager ni versionner ces valeurs. Conserver la clé de chiffrement :
la remplacer rend les données déjà chiffrées illisibles.

Dans un premier terminal, démarrer l'API :

```sh
cd da
bun install
bun run dev
```

Dans un second terminal, depuis la racine du dépôt, démarrer l'interface :

```sh
unzip -p /chemin/vers/Chillax_Complete.zip \
  Chillax_Complete/Fonts/WEB/fonts/Chillax-Variable.woff2 \
  > spa/public/assets/fonts/Chillax-Variable.woff2
cd spa
bun install
bun run dev
```

La police Chillax doit être téléchargée directement depuis Fontshare par chaque
utilisateur autorisé. Sa licence permet l'auto-hébergement, mais interdit sa
redistribution : le fichier de police est ignoré par Git. Il doit aussi être
fourni avant chaque build CI ou Docker, dans le contexte de build de la SPA.

Ouvrir [http://localhost:3111](http://localhost:3111). L'API est disponible
sur [http://localhost:3000](http://localhost:3000) et sa documentation sur
[http://localhost:3000/docs](http://localhost:3000/docs). Au premier
démarrage, le compte `admin@example.com` (ou `BOOTSTRAP_ADMIN_EMAIL`) est créé
avec le mot de passe configuré et doit le changer à la première connexion. Il
n'est ensuite plus modifié au démarrage. Arrêter chaque serveur
avec `Ctrl+C`.

Ces commandes de développement démarrent les serveurs directement, sans reverse
proxy ; elles ne constituent pas une configuration de production. Derrière un
reverse proxy, `TRUSTED_PROXIES` doit lister ses adresses (ou plages CIDR) :
l'API lit alors l'adresse du client dans `X-Forwarded-For`, sans quoi les
limites de requêtes et de connexion s'appliqueraient à tous les utilisateurs
ensemble. Les variables disponibles sont décrites dans
[`da/.env.example`](da/.env.example).

Les téléphones clients et magasin acceptent 7 à 15 chiffres, un `+` initial
facultatif et les espaces, parenthèses, points ou tirets comme séparateurs.
Pour un client, un email valide ou un téléphone valide reste obligatoire.

Pour prévisualiser successivement les notifications en développement, ajouter
`?toastPreview=1` à une URL de l'administration. Retirer le paramètre pour
arrêter l'aperçu ; il n'est pas disponible dans le build de production.

## Docker et informations complémentaires

### Déployer sans checkout sur le VPS

Le workflow [`deploy-release.yml`](.github/workflows/deploy-release.yml) construit,
teste et publie les images API, SPA et Garage sur GHCR depuis GitHub Actions.
Il transfère ensuite au VPS un bundle versionné contenant uniquement Compose,
les configurations d'infrastructure et les scripts de release : le serveur ne
clone ni ne récupère le dépôt. Les images doivent être publiques sur GHCR, ou
le compte Docker du VPS doit disposer d'un accès en lecture aux packages privés.

Pour préparer le serveur :

- installer Docker avec le plugin Compose et créer le réseau externe `proxying`
  utilisé par le reverse proxy ;
- configurer `VPS_DIR` comme chemin absolu, déjà existant et accessible au
  compte de déploiement (UID/GID `1002`) ;
- conserver la configuration persistante dans `VPS_DIR/da/.env` et les secrets
  dans `VPS_DIR/secrets/`. Les métadonnées de release sont
  conservées dans `VPS_DIR/data/release/` ; les données applicatives restent
  dans les volumes Docker nommés et ne doivent pas être supprimées. La police
  Chillax sous licence doit être présente dans
  `VPS_DIR/secrets/Chillax-Variable.woff2` avant le lancement du workflow ;
- si les images GHCR sont privées, connecter une fois le compte de déploiement
  au registre avec un jeton de lecture des packages (`read:packages`) ;
- configurer les secrets et variables de l'environnement GitHub `release`
  utilisés dans le workflow, notamment les accès SSH, les secrets applicatifs,
  `SPA_API_URL` et `CORS_ORIGIN`.
- pour envoyer les e-mails via Gmail, activer la validation en deux étapes sur
  le compte Google puis créer un mot de passe d'application. Dans
  l'environnement GitHub `release`, définir les variables `SMTP_HOST=smtp.gmail.com`,
  `SMTP_PORT=465`, `SMTP_SECURE=true`,
  `SMTP_TLS_REJECT_UNAUTHORIZED=true`, `SMTP_USER` avec l'adresse Gmail complète
  et `SMTP_FROM` avec `Ocazbike <cette-adresse>`. `SMTP_USER` sert à
  l'authentification Gmail ; `SMTP_FROM` est l'expéditeur visible. Les garder
  identiques, sauf si l'autre adresse est configurée comme alias d'envoi
  autorisé dans Gmail. Enregistrer le mot de passe d'application, sans espaces,
  dans le secret GitHub `SMTP_PASSWORD`, jamais dans une variable ni dans `.env`.
  Le workflow l'installe dans un fichier monté par l'API ; le mot de passe
  interne de Mailpit reste distinct. Mailpit peut rester lancé, mais l'API
  enverra les e-mails via Gmail.
- définir `BOOTSTRAP_ADMIN_EMAIL` comme variable GitHub avec l'adresse réelle du
  compte administrateur initial. Son mot de passe est le secret
  `BOOTSTRAP_ADMIN_PASSWORD`.

Pour la production, le Compose reste uniquement sur le VPS : le workflow
`Deploy production Ocazbike` ne le copie pas et ne modifie pas les secrets du
serveur. Depuis `PRODUCTION_VPS_DIR`, `docker compose` doit déjà fonctionner
avec son fichier `.env` et les secrets installés dans `secrets/` à la racine de
`PRODUCTION_VPS_DIR` ; les fichiers Compose `secrets.file` doivent pointer vers
ce répertoire. Le Compose doit utiliser les images
`ghcr.io/kilecon/ocazbike-api:release`,
`ghcr.io/kilecon/ocazbike-spa:release` et
`ghcr.io/kilecon/ocazbike-garage:release`. La CI release met à jour ces tags
après avoir publié les images versionnées. Le workflow de production, lancé
manuellement depuis `main`, vérifie que la dernière CI release a réussi puis
exécute `docker compose pull` et `docker compose up -d` sur le VPS.

L'environnement GitHub `production` ne contient que les paramètres d'accès
SSH (`PRODUCTION_VPS_HOST`, `PRODUCTION_VPS_USERNAME`,
`PRODUCTION_VPS_SSH_KEY`) et les variables `PRODUCTION_VPS_DIR` et
`PRODUCTION_VPS_HOST_FINGERPRINT` (port SSH optionnel :
`PRODUCTION_VPS_SSH_PORT`). Aucun secret applicatif n'est transmis par GitHub;
si les packages GHCR sont privés, le VPS doit déjà pouvoir s'y authentifier.

Lancer ensuite le workflow `Deploy release Ocazbike` depuis la branche
`develop` dans l'onglet Actions de GitHub. Pour un rollback manuel depuis le
VPS, avec le compte de déploiement :

```sh
export VPS_DIR=/chemin/absolu/vers/ocazbike
bash "$VPS_DIR/data/release/manage-release.sh" rollback
```

À chaque release, le workflow place les fichiers de déploiement dans
`VPS_DIR/releases/<commit>` et les images sont tirées par digest. Ces bundles
doivent être conservés pour permettre le rollback. Une installation existante
peut garder son ancien checkout pendant la migration : le nouveau déploiement
ne l'utilise plus. Ne supprimer d'anciens fichiers qu'après avoir vérifié que
secrets, sauvegardes et données persistantes sont bien conservés.

Les gabarits de devis et de factures et le calcul des montants des lignes sont
partagés par l'API et l'interface dans
[`packages/billing-documents`](packages/billing-documents). Les deux
applications l'importent sous l'alias `@ocazbike/billing-documents` (champ
`paths` de leur `tsconfig.json`), sans installation. Ses tests se lancent avec
`cd packages/billing-documents && bun test src`.

L'API ([`da/src`](da/src)) est découpée par fonctionnalité dans `features/`
(`auth`, `billing`, `clients`, `store-information`, `support`), chacune avec
les mêmes couches :

- `domain/` : règles métier et erreurs, sans framework, base de données ni
  outillage technique ;
- `application/` : cas d'usage (services) et `ports.ts`, les interfaces dont
  ils ont besoin (dépôts, notificateurs, émetteurs de jetons…), nommées sans
  préfixe `I` ;
- `infrastructure/` : adaptateurs des ports (Drizzle, Discord, JWT, bcrypt…),
  qui ne font que lire et écrire et valident les valeurs stockées qu'ils
  relisent (`storedValue`, schémas zod), sans cast ;
- `presentation/` (facturation) : mise en forme des documents et courriels,
  derrière le port `BillingDocumentFormatter` ;
- `routes.ts` (ou `routes/`) : HTTP, validation des requêtes et contrôle
  d'accès ;
- `module.ts` : assemble les services de la fonctionnalité à partir de ses
  ports et renvoie ses routes.

Le domaine ne dépend de rien d'autre ; l'application dépend du domaine et de
ses ports ; les routes dépendent de l'application. Une fonctionnalité
n'importe ni le code ni les tables d'une autre : elle déclare un port (par
exemple `ClientDirectory` ou `DocumentIssuerSource` dans la facturation) que
l'autre implémente, et [`app.ts`](da/src/app.ts) les relie. Seule exception :
`auth` est transverse, ses `AccessControl` protègent les routes des autres
fonctionnalités
([`authorization.ts`](da/src/features/auth/routes/authorization.ts)).

[`appFactory.ts`](da/src/appFactory.ts) monte les plugins HTTP transverses de
`shared/http/` (CORS, UTF-8, journalisation et limite de requêtes, erreurs,
documentation) puis les modules. `kernel/` contient les primitives métier pures
partagées (montants, dates, téléphones, erreurs) ; `shared/` contient l'outillage technique
(base, chiffrement, HTTP, courriel, PDF, observabilité) et ne dépend d'aucune
fonctionnalité. La télémétrie n'est démarrée que par le serveur
(`startTelemetry`), jamais par les tests. Seuls les points d'entrée
([`server.ts`](da/src/server.ts) et [`migrate.ts`](da/src/migrate.ts)) lisent
`process.env`, via `loadRuntimeEnvironment` ; ils transmettent ensuite cet
environnement à tous les autres modules et configurent le journal
(`configureLogger`).

Le schéma SQLite est déclaré dans `shared/database/schema/` et créé par une
migration initiale unique ; les tables de facturation suivent le vocabulaire
métier : `operations`, `operation_lines`, `quotes`, `invoices`,
`document_emails`, `document_sequences`. Une base créée par une version
antérieure est refusée au démarrage : repartir d'une base neuve
(`SQLITE_DB_PATH`).

Les ports sont asynchrones, sauf ceux utilisés dans une transaction SQLite
(`OperationTransaction`, `ClientDirectory`), synchrones comme le pilote. Un
adaptateur appelé dans une transaction lit et écrit dans cette transaction
(`within(executor)` côté clients). Les limites de requêtes et de connexion sont
gardées en mémoire : l'API suppose une seule instance, comme SQLite.

Les [analyses des choix techniques et des conteneurs](tech/README.md)
expliquent l'architecture, les alternatives et les limites du projet.

### Observabilité : OpenObserve et Garage

Les Compose local et release incluent `infra/compose.observability.yaml`.
OpenObserve remplace Grafana, Loki, Tempo et Prometheus ; le Collector
OpenTelemetry reçoit les traces et métriques OTLP et collecte les logs JSON.
L'interface est accessible sur `http://127.0.0.1:5080` uniquement (tunnel SSH
sur les VPS). L'ingestion reste sur le réseau Docker privé. Utiliser Docker
Compose 2.20 ou plus récent pour la directive `include`.

Garage conserve deux buckets indépendants : `sqlite-backups` pour Litestream,
`openobserve` pour les données d'observabilité. Au démarrage, Garage crée le
second bucket et importe une clé dédiée, autorisée en lecture/écriture
uniquement sur ce bucket. Ne pas réutiliser les identifiants de sauvegarde.
OpenObserve reste single-node avec les métadonnées SQLite, le WAL et le cache
dans `openobserve-data` ; les objets sont stockés dans Garage. **Le bucket seul
ne suffit pas à restaurer OpenObserve** : sauvegarder aussi ce volume et la
configuration. Un bucket sur le même VPS n'est pas une sauvegarde hors site.

#### Local

Après avoir renseigné les variables Garage et le mot de passe Mailpit dans
`da/.env`, préparer les nouveaux identifiants sans écraser ceux déjà présents :

```sh
bash infra/docker/init-observability-secrets.sh da/secrets --generate
mkdir -p da/logs
docker compose --env-file da/.env -f infra/compose.yaml up -d --build --remove-orphans
```

Créer `da/logs` avec l'utilisateur qui lance Bun avant le premier démarrage
Docker. Le montage refuse de créer ce dossier automatiquement pour éviter
qu'il appartienne à root. Si un ancien démarrage l'a déjà créé avec ce
propriétaire, depuis la racine du dépôt :

```sh
sudo chown "$(id -u):$(id -g)" da/logs
```

Accès locaux uniquement :
- OpenObserve : `http://127.0.0.1:5080` (port défini dans le Compose partagé,
  personnalisable avec `OPENOBSERVE_UI_PORT`).
- API S3 Garage : `http://127.0.0.1:3900` (authentification S3 requise ;
  Garage ne fournit pas d'interface web).

Le compte initial est `ops@ocazbike.local` (ou `OPENOBSERVE_ROOT_EMAIL` exporté
avant la génération). Son mot de passe est dans
`da/secrets/openobserve_root_password`. Le générateur prépare aussi les
identifiants S3, le fichier natif `openobserve.env` monté par OpenObserve et
`openobserve_authorization` lu par le Collector. Les fichiers restent dans
le répertoire privé `da/secrets` ; ne jamais les versionner.

Les nouvelles valeurs de `da/.env.example` sont à reporter dans un `.env`
existant : `LOG_FILE=./logs/api.jsonl` permet de collecter l'API Bun lancée hors
Docker, en conservant la sortie console. `OBSERVABILITY_ENVIRONMENT=local` et
`OPENOBSERVE_RETENTION_DAYS=3` identifient l'environnement et bornent la rétention.
Le fichier de logs local doit être tourné/purgé périodiquement.

#### Release

Remplacer les secrets GitHub Grafana par :

- `OPENOBSERVE_ROOT_EMAIL` ;
- `OPENOBSERVE_ROOT_PASSWORD` : 16 à 128 caractères, avec minuscule, majuscule,
  chiffre et caractère spécial ;
- `OPENOBSERVE_S3_ACCESS_KEY` : `GK` suivi de 24 caractères hexadécimaux
  (`printf 'GK%s\n' "$(openssl rand -hex 12)"`) ;
- `OPENOBSERVE_S3_SECRET_KEY` : 64 caractères hexadécimaux (`openssl rand -hex 32`).

La CI installe ces secrets et prépare les fichiers dérivés sur le VPS.
Elle impose `OBSERVABILITY_ENVIRONMENT=release` et une rétention de 7 jours
(variable GitHub `OPENOBSERVE_RETENTION_DAYS`). Les identifiants existants
ne sont pas remplacés silencieusement : une rotation doit être explicite.
Le Collector utilise initialement l'authentification du compte OpenObserve ;
son fichier d'autorisation doit être protégé comme le mot de passe administrateur.
Mailpit reste le SMTP par défaut de release.

#### Production et basculement

Le Compose de production reste **hors Git**, sur le VPS. Avant la promotion
des nouvelles images, remplacer ce Compose et y déposer les configurations
actualisées d'infrastructure. Préparer sur ce VPS les quatre fichiers
`openobserve_root_email`, `openobserve_root_password`,
`openobserve_s3_access_key` et `openobserve_s3_secret_key` dans
`PRODUCTION_VPS_DIR/secrets`,
puis lancer manuellement :

```sh
bash infra/docker/init-observability-secrets.sh "$PRODUCTION_VPS_DIR/secrets"
mkdir -p da/logs
```

On peut utiliser `--generate` pour une première installation. Définir dans
le `.env` du VPS `OBSERVABILITY_ENVIRONMENT=production` et
`OPENOBSERVE_RETENTION_DAYS=30`. Le workflow production ne transmet ni ne
génère ces secrets. Les déploiements vérifient la disponibilité HTTP
d'OpenObserve et du Collector avant d'annoncer leur réussite.

Les services applicatifs utilisent `json-file` avec rotation (3 fichiers de
10 Mo par conteneur) et labels Compose. Le Collector ignore les autres projets
Docker. Il s'exécute exceptionnellement en UID 0 avec la seule capacité
`DAC_READ_SEARCH`, car les répertoires de logs Docker sont privés à root :
montage en lecture seule, aucun accès au socket Docker. Adapter
`DOCKER_CONTAINERS_PATH` si Docker utilise un autre répertoire de données.
Les logs du Collector et d'OpenObserve restent consultables via `docker logs`
mais ne sont pas réingérés, pour éviter une boucle. Le volume `otel-data`
conserve les positions de lecture et les files d'export bornées.

Aucun historique n'est migré. `--remove-orphans` arrête les anciens services,
sans effacer leurs volumes : ne pas utiliser `down -v`. Le plugin Docker Loki
peut être désinstallé manuellement après vérification qu'aucun autre projet ne
l'utilise. SQLite, les sauvegardes Litestream, le SMTP et Falco ne sont pas
réinitialisés par ce remplacement.

Pour démarrer la stack Docker de développement, avec Garage pour les sauvegardes
et les services d'observabilité, suivre les prérequis et commandes du
[guide API](da/README.md#démarrer-la-stack-docker-de-développement). Ce guide
décrit aussi les variables, les tests, les sauvegardes et la release.

Pour tester l'API et vérifier ses types :

```sh
cd da
bun run test
bun run typecheck
```
