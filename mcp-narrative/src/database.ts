/**
 * MCP Narrative Database Layer
 * SQLite persistence with auto-save functionality
 */
import initSqlJs, { Database } from 'sql.js';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

let db: Database | null = null;
let lastSaveTime: number = 0;
const AUTO_SAVE_INTERVAL_MS = 30000; // Auto-save every 30 seconds of activity
const DB_DIR = path.join(os.homedir(), '.mcp-narrative');
const DB_PATH = path.join(DB_DIR, 'narrative.db');

/**
 * Initialize the database
 */
export async function initDatabase(): Promise<void> {
  const SQL = await initSqlJs();

  // Ensure directory exists
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  // Load existing database or create new
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
    console.error('Loaded existing narrative database');
  } else {
    db = new SQL.Database();
    console.error('Created new narrative database');
  }

  // Create tables
  createTables();

  // Initial save
  saveDatabase();
}

/**
 * Create all required tables
 */
function createTables(): void {
  if (!db) throw new Error('Database not initialized');

  // Stories table
  db.run(`
    CREATE TABLE IF NOT EXISTS stories (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      genre TEXT NOT NULL,
      synopsis TEXT NOT NULL,
      themes TEXT DEFAULT '[]',
      tone TEXT DEFAULT 'neutral',
      setting_period TEXT,
      word_count_target INTEGER DEFAULT 50000,
      current_word_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'planning',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  // Characters table with compact fields
  db.run(`
    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      physical_summary TEXT,
      personality_summary TEXT,
      motivation TEXT,
      backstory_summary TEXT,
      arc_description TEXT,
      current_state TEXT DEFAULT 'introduced',
      relationships TEXT DEFAULT '[]',
      key_facts TEXT DEFAULT '[]',
      first_appearance_chapter TEXT,
      is_alive INTEGER DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
    )
  `);

  // Locations table
  db.run(`
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      description_summary TEXT,
      atmosphere TEXT,
      parent_location_id TEXT,
      connected_locations TEXT DEFAULT '[]',
      key_details TEXT DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
    )
  `);

  // Chapters table with summary fields for token optimization
  db.run(`
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      number INTEGER NOT NULL,
      title TEXT NOT NULL,
      status TEXT DEFAULT 'planned',
      word_count INTEGER DEFAULT 0,
      plot_summary TEXT,
      emotional_beat TEXT,
      key_events TEXT DEFAULT '[]',
      characters_present TEXT DEFAULT '[]',
      locations_used TEXT DEFAULT '[]',
      cliffhanger TEXT,
      threads_advanced TEXT DEFAULT '[]',
      threads_introduced TEXT DEFAULT '[]',
      ending_state TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
    )
  `);

  // Timeline events
  db.run(`
    CREATE TABLE IF NOT EXISTS timeline_events (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      chapter_id TEXT,
      description TEXT NOT NULL,
      event_type TEXT NOT NULL,
      story_time TEXT,
      sequence_order INTEGER,
      characters_involved TEXT DEFAULT '[]',
      location_id TEXT,
      consequences TEXT DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
    )
  `);

  // Plot threads
  db.run(`
    CREATE TABLE IF NOT EXISTS plot_threads (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'setup',
      setup_chapter_id TEXT,
      resolution_chapter_id TEXT,
      key_beats TEXT DEFAULT '[]',
      planted_hints TEXT DEFAULT '[]',
      priority TEXT DEFAULT 'important',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
    )
  `);

  // Save checkpoints for context restoration
  db.run(`
    CREATE TABLE IF NOT EXISTS save_checkpoints (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      checkpoint_type TEXT NOT NULL,
      compact_context TEXT NOT NULL,
      full_state_hash TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
    )
  `);

  // Writing sessions
  db.run(`
    CREATE TABLE IF NOT EXISTS writing_sessions (
      id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      started_at TEXT NOT NULL,
      last_activity_at TEXT NOT NULL,
      chapters_worked_on TEXT DEFAULT '[]',
      words_written INTEGER DEFAULT 0,
      auto_saves_count INTEGER DEFAULT 0,
      FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
    )
  `);

  // Indexes for performance
  db.run('CREATE INDEX IF NOT EXISTS idx_characters_story ON characters(story_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_locations_story ON locations(story_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_chapters_story ON chapters(story_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_chapters_number ON chapters(story_id, number)');
  db.run('CREATE INDEX IF NOT EXISTS idx_events_story ON timeline_events(story_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_events_chapter ON timeline_events(chapter_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_threads_story ON plot_threads(story_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_checkpoints_story ON save_checkpoints(story_id)');
}

/**
 * Save database to disk
 */
export function saveDatabase(): void {
  if (!db) return;

  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
  lastSaveTime = Date.now();
  console.error(`Database saved at ${new Date().toISOString()}`);
}

/**
 * Auto-save if enough time has passed
 */
export function autoSaveIfNeeded(): boolean {
  const now = Date.now();
  if (now - lastSaveTime >= AUTO_SAVE_INTERVAL_MS) {
    saveDatabase();
    return true;
  }
  return false;
}

/**
 * Force save (for important operations)
 */
export function forceSave(): void {
  saveDatabase();
}

/**
 * Get database instance
 */
export function getDb(): Database {
  if (!db) throw new Error('Database not initialized');
  return db;
}

/**
 * Execute a query and save
 */
export function runAndSave(sql: string, params: any[] = []): void {
  if (!db) throw new Error('Database not initialized');
  db.run(sql, params);
  autoSaveIfNeeded();
}

/**
 * Query multiple rows
 */
export function queryAll<T>(sql: string, params: any[] = []): T[] {
  if (!db) throw new Error('Database not initialized');

  const stmt = db.prepare(sql);
  stmt.bind(params);

  const results: T[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject() as T);
  }
  stmt.free();

  return results;
}

/**
 * Query single row
 */
export function queryOne<T>(sql: string, params: any[] = []): T | null {
  const results = queryAll<T>(sql, params);
  return results.length > 0 ? results[0] : null;
}

/**
 * Count rows
 */
export function countRows(table: string, where?: string, params: any[] = []): number {
  if (!db) throw new Error('Database not initialized');

  const sql = where
    ? `SELECT COUNT(*) as count FROM ${table} WHERE ${where}`
    : `SELECT COUNT(*) as count FROM ${table}`;

  const result = queryOne<{ count: number }>(sql, params);
  return result?.count ?? 0;
}

/**
 * Check if record exists
 */
export function exists(table: string, id: string): boolean {
  return countRows(table, 'id = ?', [id]) > 0;
}

/**
 * Get last save time
 */
export function getLastSaveTime(): number {
  return lastSaveTime;
}

/**
 * Calculate simple hash for state comparison
 */
export function calculateStateHash(storyId: string): string {
  const counts = {
    characters: countRows('characters', 'story_id = ?', [storyId]),
    locations: countRows('locations', 'story_id = ?', [storyId]),
    chapters: countRows('chapters', 'story_id = ?', [storyId]),
    events: countRows('timeline_events', 'story_id = ?', [storyId]),
    threads: countRows('plot_threads', 'story_id = ?', [storyId]),
  };

  return Buffer.from(JSON.stringify(counts)).toString('base64');
}
