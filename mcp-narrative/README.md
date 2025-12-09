# MCP Narrative

Serveur MCP (Model Context Protocol) pour la génération de textes longs avec cohérence narrative.

Optimisé pour **minimiser la consommation de tokens** lors de la reprise du travail.

## Fonctionnalités

### Gestion narrative complète

| Entité | Description |
|--------|-------------|
| **Stories** | Projets de livre/roman avec synopsis, genre, thèmes |
| **Characters** | Personnages avec traits, relations, arc narratif |
| **Locations** | Lieux avec descriptions, atmosphère |
| **Chapters** | Chapitres avec résumés compacts |
| **Timeline** | Événements chronologiques |
| **Plot Threads** | Arcs narratifs, subplots, foreshadowing |

### Optimisation des tokens

Le système est conçu pour **minimiser les tokens** lors de la reprise du travail :

```
┌─────────────────────────────────────────────────────────┐
│  Niveaux de contexte                                    │
├──────────────┬──────────────────────────────────────────┤
│  minimal     │  ~50 tokens  - Titre, genre, chapitre    │
│  standard    │  ~300 tokens - + personnages, intrigue   │
│  full        │  ~500 tokens - + warnings, tous threads  │
└──────────────┴──────────────────────────────────────────┘
```

### Sauvegarde automatique

- **Auto-save** toutes les 30 secondes d'activité
- **Checkpoints** automatiques à chaque requête de contexte
- **Force save** après les opérations importantes (chapitres, personnages principaux)

## Installation

```bash
cd mcp-narrative
npm install
npm run build
```

## Configuration Claude Desktop

Ajouter dans `claude_desktop_config.json` :

```json
{
  "mcpServers": {
    "mcp-narrative": {
      "command": "node",
      "args": ["/chemin/vers/mcp-narrative/dist/index.js"]
    }
  }
}
```

## Utilisation

### Démarrer un nouveau projet

```
1. narrative_create_story       → Créer l'histoire
2. narrative_create_character   → Ajouter les personnages (descriptions COMPACTES)
3. narrative_create_location    → Définir les lieux
4. narrative_create_chapter     → Planifier les chapitres
5. narrative_create_plot_thread → Définir les arcs narratifs
```

### Reprendre le travail (OPTIMISÉ TOKENS)

```
1. narrative_resume_writing     → Charge le contexte minimal + crée session
   ↳ Retourne ~300 tokens de contexte essentiel

2. Continuer l'écriture...

3. narrative_update_chapter     → Mettre à jour après écriture
   ↳ Auto-save déclenché
```

### Workflow recommandé

```
┌──────────────────────────────────────────────────────────┐
│  DÉBUT DE SESSION                                        │
├──────────────────────────────────────────────────────────┤
│  → narrative_resume_writing(story_id)                    │
│    Retourne :                                            │
│    - story_brief (titre, genre, chapitre actuel)         │
│    - active_characters (noms, états actuels)             │
│    - plot_state (résumé dernier chapitre, threads actifs)│
│    - continuity_warnings (personnages morts, threads)    │
└──────────────────────────────────────────────────────────┘
                          │
                          ▼
┌──────────────────────────────────────────────────────────┐
│  PENDANT L'ÉCRITURE                                      │
├──────────────────────────────────────────────────────────┤
│  → narrative_update_session(session_id, words_written)   │
│    Auto-save toutes les 30s                              │
│                                                          │
│  → narrative_update_character(character_id, new_state)   │
│    Si état du personnage change                          │
│                                                          │
│  → narrative_add_event(story_id, event_details)          │
│    Pour les événements importants de la timeline         │
└──────────────────────────────────────────────────────────┘
                          │
                          ▼
┌──────────────────────────────────────────────────────────┐
│  FIN DE CHAPITRE                                         │
├──────────────────────────────────────────────────────────┤
│  → narrative_update_chapter(chapter_id, {                │
│      status: 'written',                                  │
│      word_count: X,                                      │
│      plot_summary: "Résumé compact...",    ← IMPORTANT   │
│      ending_state: "État à la fin...",     ← IMPORTANT   │
│      key_events: ["event1", "event2"]                    │
│    })                                                    │
│                                                          │
│  → narrative_save_checkpoint(story_id, 'chapter_complete')│
│    Checkpoint manuel pour sécurité                       │
└──────────────────────────────────────────────────────────┘
```

## Outils disponibles

### Stories (4 outils)
- `narrative_create_story` - Créer une histoire
- `narrative_get_story` - Récupérer les détails
- `narrative_list_stories` - Lister les histoires
- `narrative_update_story` - Mettre à jour

### Characters (5 outils)
- `narrative_create_character` - Créer un personnage
- `narrative_get_character` - Récupérer les détails
- `narrative_list_characters` - Lister par histoire
- `narrative_update_character` - Mettre à jour état/arc
- `narrative_add_relationship` - Ajouter une relation

### Locations (3 outils)
- `narrative_create_location` - Créer un lieu
- `narrative_get_location` - Récupérer les détails
- `narrative_list_locations` - Lister par histoire

### Chapters (5 outils)
- `narrative_create_chapter` - Créer un chapitre
- `narrative_get_chapter` - Récupérer par ID
- `narrative_get_chapter_by_number` - Récupérer par numéro
- `narrative_list_chapters` - Lister par histoire
- `narrative_update_chapter` - Mettre à jour (résumé, état final)

### Timeline (2 outils)
- `narrative_add_event` - Ajouter un événement
- `narrative_get_timeline` - Récupérer la chronologie

### Plot Threads (4 outils)
- `narrative_create_plot_thread` - Créer un arc narratif
- `narrative_get_plot_thread` - Récupérer les détails
- `narrative_list_plot_threads` - Lister par histoire
- `narrative_update_plot_thread` - Mettre à jour (status, payoffs)

### Context Optimization (5 outils) ⚡
- `narrative_get_context` - **Contexte compact** (minimal/standard/full)
- `narrative_resume_writing` - **Reprendre session** avec contexte optimisé
- `narrative_save_checkpoint` - Sauvegarder checkpoint manuel
- `narrative_get_latest_checkpoint` - Récupérer dernier checkpoint
- `narrative_update_session` - Mettre à jour stats de session

### Utility (2 outils)
- `narrative_force_save` - Forcer sauvegarde immédiate
- `narrative_get_stats` - Statistiques de l'histoire

## Limites de caractères (pour optimisation tokens)

| Champ | Limite | Raison |
|-------|--------|--------|
| `synopsis` | 500 chars | Résumé global |
| `physical_summary` | 200 chars | Description physique essentielle |
| `personality_summary` | 200 chars | Traits de personnalité clés |
| `motivation` | 150 chars | Motivation core |
| `backstory_summary` | 300 chars | Contexte personnage |
| `description_summary` | 200 chars | Description lieu |
| `atmosphere` | 100 chars | Ambiance |
| `plot_summary` | 300 chars | Résumé chapitre |
| `emotional_beat` | 100 chars | Ton émotionnel |
| `ending_state` | 200 chars | État fin de chapitre |
| `event_description` | 200 chars | Description événement |

## Structure des données

```
~/.mcp-narrative/
└── narrative.db       ← Base SQLite
```

## Bonnes pratiques

### Pour minimiser les tokens

1. **Toujours utiliser `narrative_resume_writing`** en début de session
2. **Garder les résumés compacts** - Être concis dans plot_summary et ending_state
3. **Mettre à jour régulièrement** - Après chaque chapitre, mettre à jour le contexte
4. **Utiliser les key_facts** - Stocker uniquement les faits critiques pour la cohérence

### Pour la cohérence narrative

1. **Définir les personnages dès le début** avec leurs traits essentiels
2. **Créer les plot_threads** pour suivre les arcs
3. **Utiliser les timeline_events** pour les événements majeurs
4. **Vérifier les continuity_warnings** dans le contexte full

## Exemple de contexte retourné

```json
{
  "story_id": "abc-123",
  "generated_at": "2024-01-15T10:30:00Z",
  "story_brief": {
    "title": "Les Ombres de Kyrath",
    "genre": "fantasy",
    "tone": "dark",
    "current_chapter": 5,
    "total_planned_chapters": 20
  },
  "active_characters": [
    {
      "name": "Elara",
      "role": "protagonist",
      "current_state": "Blessée, cache son pouvoir",
      "key_facts": ["Cicatrice main gauche", "Orpheline", "Peut voir les âmes"]
    }
  ],
  "current_location": {
    "name": "Forêt de Whispers",
    "atmosphere": "Brume permanente, silence inquiétant"
  },
  "plot_state": {
    "last_chapter_summary": "Elara découvre le temple abandonné...",
    "active_threads": ["Quête de l'artefact", "Trahison du mentor"],
    "pending_payoffs": ["Médaillon de sa mère", "Vision du chapitre 2"],
    "next_planned_events": []
  },
  "continuity_warnings": [
    "Threads needing development: Secret de la guilde"
  ],
  "estimated_tokens": 287
}
```

## Licence

MIT
