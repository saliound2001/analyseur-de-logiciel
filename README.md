# LogScope — Analyseur de logs Apache/Nginx

Un tableau de bord web pour analyser des fichiers de logs serveur (format Common ou Combined Log Format) : trafic dans le temps, codes de statut HTTP, IPs et URLs les plus actives, détection de bots, erreurs, bande passante, etc.

## Installation

```bash
cd log-analyzer
python3 -m venv venv
source venv/bin/activate        # Windows : venv\Scripts\activate
pip install -r requirements.txt
```

## Lancer l'application

```bash
python3 app.py
```

Puis ouvre **http://localhost:5000** dans ton navigateur.

## Utilisation

1. Dépose un fichier `.log` ou `.txt` (Apache/Nginx access log) dans la zone de dépôt, ou clique sur **"Essayer avec un exemple"** pour tester avec 2 500 lignes générées.
2. Le dashboard affiche automatiquement :
   - le nombre de requêtes, d'IPs uniques, d'URLs distinctes, la bande passante totale
   - le trafic heure par heure (graphique)
   - la répartition des codes de statut (2xx / 3xx / 4xx / 5xx)
   - les méthodes HTTP utilisées
   - le top 10 des IPs et des URLs les plus demandées
   - les URLs qui génèrent le plus d'erreurs
   - les User-Agents les plus fréquents (avec estimation du trafic bot)
   - les 25 dernières requêtes du fichier

## Format de logs supporté

**Combined Log Format** (le plus courant, utilisé par défaut par Apache et Nginx) :

```
127.0.0.1 - frank [10/Oct/2023:13:55:36 +0000] "GET /apache_pb.gif HTTP/1.0" 200 2326 "http://ref.com" "Mozilla/5.0"
```

**Common Log Format** (sans referer/user-agent) fonctionne aussi.

## Structure du projet

```
log-analyzer/
├── app.py              # Serveur Flask (routes + API)
├── parser.py           # Parsing des logs et calcul des statistiques
├── requirements.txt
├── sample_logs/
│   └── sample_access.log
├── templates/
│   └── index.html
└── static/
    ├── css/style.css
    └── js/app.js
```

## Aller plus loin (idées d'évolution)

- Support du format JSON (logs structurés)
- Export des rapports en PDF/CSV
- Filtrage par plage de dates ou par IP directement dans l'interface
- Alertes en temps réel (tail -f d'un fichier en direct via WebSocket)
- Détection d'anomalies (pics de trafic, tentatives de brute-force)
