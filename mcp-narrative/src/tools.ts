/**
 * MCP Narrative Tools Implementation
 * All narrative management tools with auto-save and context optimization
 */
import { v4 as uuidv4 } from 'uuid';
import {
  runAndSave, queryAll, queryOne, forceSave, autoSaveIfNeeded,
  calculateStateHash, countRows, exists
} from './database.js';
import {
  Story, Character, Location, Chapter, TimelineEvent, PlotThread,
  CompactContext, SaveCheckpoint, WritingSession,
  CreateStoryInput, CreateCharacterInput, UpdateCharacterInput,
  AddRelationshipInput, CreateLocationInput, CreateChapterInput,
  UpdateChapterInput, AddEventInput, CreatePlotThreadInput,
  UpdatePlotThreadInput, GetContextInput, ToolResponse
} from './types.js';

// ============== HELPER FUNCTIONS ==============

function now(): string {
  return new Date().toISOString();
}

function estimateTokens(text: string): number {
  // Rough estimate: ~4 chars per token
  return Math.ceil(text.length / 4);
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}

// ============== STORY TOOLS ==============

export function createStory(input: CreateStoryInput): ToolResponse<Story> {
  const id = uuidv4();
  const timestamp = now();

  runAndSave(
    `INSERT INTO stories (id, title, genre, synopsis, themes, tone, setting_period, word_count_target, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'planning', ?, ?)`,
    [
      id,
      input.title,
      input.genre,
      truncate(input.synopsis, 500),
      JSON.stringify(input.themes || []),
      input.tone || 'neutral',
      input.setting_period || '',
      input.word_count_target || 50000,
      timestamp,
      timestamp
    ]
  );

  forceSave(); // Important operation

  const story = queryOne<Story>('SELECT * FROM stories WHERE id = ?', [id]);
  return { success: true, data: story!, auto_saved: true };
}

export function getStory(storyId: string): ToolResponse<Story> {
  const story = queryOne<Story>('SELECT * FROM stories WHERE id = ?', [storyId]);
  if (!story) {
    return { success: false, error: 'Story not found' };
  }
  return { success: true, data: story };
}

export function listStories(status?: string): ToolResponse<Story[]> {
  const sql = status
    ? 'SELECT * FROM stories WHERE status = ? ORDER BY updated_at DESC'
    : 'SELECT * FROM stories ORDER BY updated_at DESC';
  const params = status ? [status] : [];
  const stories = queryAll<Story>(sql, params);
  return { success: true, data: stories };
}

export function updateStory(storyId: string, updates: Partial<Story>): ToolResponse<Story> {
  if (!exists('stories', storyId)) {
    return { success: false, error: 'Story not found' };
  }

  const fields: string[] = [];
  const values: any[] = [];

  if (updates.title) { fields.push('title = ?'); values.push(updates.title); }
  if (updates.synopsis) { fields.push('synopsis = ?'); values.push(truncate(updates.synopsis, 500)); }
  if (updates.status) { fields.push('status = ?'); values.push(updates.status); }
  if (updates.current_word_count !== undefined) {
    fields.push('current_word_count = ?');
    values.push(updates.current_word_count);
  }

  if (fields.length > 0) {
    fields.push('updated_at = ?');
    values.push(now());
    values.push(storyId);

    runAndSave(`UPDATE stories SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  return getStory(storyId);
}

// ============== CHARACTER TOOLS ==============

export function createCharacter(input: CreateCharacterInput): ToolResponse<Character> {
  const id = uuidv4();
  const timestamp = now();

  runAndSave(
    `INSERT INTO characters (id, story_id, name, role, physical_summary, personality_summary, motivation, backstory_summary, arc_description, key_facts, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.story_id,
      input.name,
      input.role,
      truncate(input.physical_summary, 200),
      truncate(input.personality_summary, 200),
      truncate(input.motivation, 150),
      truncate(input.backstory_summary || '', 300),
      input.arc_description || '',
      JSON.stringify(input.key_facts || []),
      timestamp,
      timestamp
    ]
  );

  autoSaveIfNeeded();

  const character = queryOne<Character>('SELECT * FROM characters WHERE id = ?', [id]);
  return { success: true, data: character!, auto_saved: true };
}

export function getCharacter(characterId: string): ToolResponse<Character> {
  const character = queryOne<Character>('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!character) {
    return { success: false, error: 'Character not found' };
  }
  return { success: true, data: character };
}

export function listCharacters(storyId: string, role?: string): ToolResponse<Character[]> {
  const sql = role
    ? 'SELECT * FROM characters WHERE story_id = ? AND role = ? ORDER BY name'
    : 'SELECT * FROM characters WHERE story_id = ? ORDER BY role, name';
  const params = role ? [storyId, role] : [storyId];
  const characters = queryAll<Character>(sql, params);
  return { success: true, data: characters };
}

export function updateCharacter(input: UpdateCharacterInput): ToolResponse<Character> {
  if (!exists('characters', input.character_id)) {
    return { success: false, error: 'Character not found' };
  }

  const fields: string[] = [];
  const values: any[] = [];

  if (input.current_state) { fields.push('current_state = ?'); values.push(input.current_state); }
  if (input.arc_description) { fields.push('arc_description = ?'); values.push(input.arc_description); }
  if (input.is_alive !== undefined) { fields.push('is_alive = ?'); values.push(input.is_alive ? 1 : 0); }
  if (input.key_facts) { fields.push('key_facts = ?'); values.push(JSON.stringify(input.key_facts)); }

  if (fields.length > 0) {
    fields.push('updated_at = ?');
    values.push(now());
    values.push(input.character_id);

    runAndSave(`UPDATE characters SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  return getCharacter(input.character_id);
}

export function addRelationship(input: AddRelationshipInput): ToolResponse<Character> {
  const character = queryOne<Character>('SELECT * FROM characters WHERE id = ?', [input.character_id]);
  if (!character) {
    return { success: false, error: 'Character not found' };
  }

  const relationships = JSON.parse(character.relationships || '[]');
  relationships.push({
    character_id: input.related_character_id,
    relation_type: input.relation_type,
    description: truncate(input.description, 100)
  });

  runAndSave(
    'UPDATE characters SET relationships = ?, updated_at = ? WHERE id = ?',
    [JSON.stringify(relationships), now(), input.character_id]
  );

  return getCharacter(input.character_id);
}

// ============== LOCATION TOOLS ==============

export function createLocation(input: CreateLocationInput): ToolResponse<Location> {
  const id = uuidv4();
  const timestamp = now();

  runAndSave(
    `INSERT INTO locations (id, story_id, name, type, description_summary, atmosphere, parent_location_id, key_details, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.story_id,
      input.name,
      input.type,
      truncate(input.description_summary, 200),
      truncate(input.atmosphere, 100),
      input.parent_location_id || null,
      JSON.stringify(input.key_details || []),
      timestamp,
      timestamp
    ]
  );

  autoSaveIfNeeded();

  const location = queryOne<Location>('SELECT * FROM locations WHERE id = ?', [id]);
  return { success: true, data: location!, auto_saved: true };
}

export function getLocation(locationId: string): ToolResponse<Location> {
  const location = queryOne<Location>('SELECT * FROM locations WHERE id = ?', [locationId]);
  if (!location) {
    return { success: false, error: 'Location not found' };
  }
  return { success: true, data: location };
}

export function listLocations(storyId: string): ToolResponse<Location[]> {
  const locations = queryAll<Location>(
    'SELECT * FROM locations WHERE story_id = ? ORDER BY name',
    [storyId]
  );
  return { success: true, data: locations };
}

// ============== CHAPTER TOOLS ==============

export function createChapter(input: CreateChapterInput): ToolResponse<Chapter> {
  const id = uuidv4();
  const timestamp = now();

  runAndSave(
    `INSERT INTO chapters (id, story_id, number, title, plot_summary, emotional_beat, characters_present, locations_used, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.story_id,
      input.number,
      input.title,
      truncate(input.plot_summary || '', 300),
      truncate(input.emotional_beat || '', 100),
      JSON.stringify(input.characters_present || []),
      JSON.stringify(input.locations_used || []),
      timestamp,
      timestamp
    ]
  );

  forceSave(); // Chapters are important

  const chapter = queryOne<Chapter>('SELECT * FROM chapters WHERE id = ?', [id]);
  return { success: true, data: chapter!, auto_saved: true };
}

export function getChapter(chapterId: string): ToolResponse<Chapter> {
  const chapter = queryOne<Chapter>('SELECT * FROM chapters WHERE id = ?', [chapterId]);
  if (!chapter) {
    return { success: false, error: 'Chapter not found' };
  }
  return { success: true, data: chapter };
}

export function getChapterByNumber(storyId: string, number: number): ToolResponse<Chapter> {
  const chapter = queryOne<Chapter>(
    'SELECT * FROM chapters WHERE story_id = ? AND number = ?',
    [storyId, number]
  );
  if (!chapter) {
    return { success: false, error: 'Chapter not found' };
  }
  return { success: true, data: chapter };
}

export function listChapters(storyId: string): ToolResponse<Chapter[]> {
  const chapters = queryAll<Chapter>(
    'SELECT * FROM chapters WHERE story_id = ? ORDER BY number',
    [storyId]
  );
  return { success: true, data: chapters };
}

export function updateChapter(input: UpdateChapterInput): ToolResponse<Chapter> {
  if (!exists('chapters', input.chapter_id)) {
    return { success: false, error: 'Chapter not found' };
  }

  const fields: string[] = [];
  const values: any[] = [];

  if (input.status) { fields.push('status = ?'); values.push(input.status); }
  if (input.word_count !== undefined) { fields.push('word_count = ?'); values.push(input.word_count); }
  if (input.plot_summary) { fields.push('plot_summary = ?'); values.push(truncate(input.plot_summary, 300)); }
  if (input.emotional_beat) { fields.push('emotional_beat = ?'); values.push(truncate(input.emotional_beat, 100)); }
  if (input.key_events) { fields.push('key_events = ?'); values.push(JSON.stringify(input.key_events)); }
  if (input.ending_state) { fields.push('ending_state = ?'); values.push(truncate(input.ending_state, 200)); }
  if (input.cliffhanger) { fields.push('cliffhanger = ?'); values.push(input.cliffhanger); }

  if (fields.length > 0) {
    fields.push('updated_at = ?');
    values.push(now());
    values.push(input.chapter_id);

    runAndSave(`UPDATE chapters SET ${fields.join(', ')} WHERE id = ?`, values);
    forceSave(); // Chapter updates are important
  }

  return getChapter(input.chapter_id);
}

// ============== TIMELINE EVENT TOOLS ==============

export function addEvent(input: AddEventInput): ToolResponse<TimelineEvent> {
  const id = uuidv4();
  const timestamp = now();

  // Get max sequence order
  const maxOrder = queryOne<{ max_order: number }>(
    'SELECT MAX(sequence_order) as max_order FROM timeline_events WHERE story_id = ?',
    [input.story_id]
  );
  const sequenceOrder = (maxOrder?.max_order || 0) + 1;

  runAndSave(
    `INSERT INTO timeline_events (id, story_id, chapter_id, description, event_type, story_time, sequence_order, characters_involved, location_id, consequences, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.story_id,
      input.chapter_id || null,
      truncate(input.description, 200),
      input.event_type,
      input.story_time,
      sequenceOrder,
      JSON.stringify(input.characters_involved || []),
      input.location_id || null,
      JSON.stringify(input.consequences || []),
      timestamp
    ]
  );

  autoSaveIfNeeded();

  const event = queryOne<TimelineEvent>('SELECT * FROM timeline_events WHERE id = ?', [id]);
  return { success: true, data: event!, auto_saved: true };
}

export function getTimeline(storyId: string, chapterId?: string): ToolResponse<TimelineEvent[]> {
  const sql = chapterId
    ? 'SELECT * FROM timeline_events WHERE story_id = ? AND chapter_id = ? ORDER BY sequence_order'
    : 'SELECT * FROM timeline_events WHERE story_id = ? ORDER BY sequence_order';
  const params = chapterId ? [storyId, chapterId] : [storyId];
  const events = queryAll<TimelineEvent>(sql, params);
  return { success: true, data: events };
}

// ============== PLOT THREAD TOOLS ==============

export function createPlotThread(input: CreatePlotThreadInput): ToolResponse<PlotThread> {
  const id = uuidv4();
  const timestamp = now();

  runAndSave(
    `INSERT INTO plot_threads (id, story_id, name, type, description, priority, setup_chapter_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.story_id,
      input.name,
      input.type,
      truncate(input.description, 200),
      input.priority || 'important',
      input.setup_chapter_id || null,
      timestamp,
      timestamp
    ]
  );

  autoSaveIfNeeded();

  const thread = queryOne<PlotThread>('SELECT * FROM plot_threads WHERE id = ?', [id]);
  return { success: true, data: thread!, auto_saved: true };
}

export function getPlotThread(threadId: string): ToolResponse<PlotThread> {
  const thread = queryOne<PlotThread>('SELECT * FROM plot_threads WHERE id = ?', [threadId]);
  if (!thread) {
    return { success: false, error: 'Plot thread not found' };
  }
  return { success: true, data: thread };
}

export function listPlotThreads(storyId: string, status?: string): ToolResponse<PlotThread[]> {
  const sql = status
    ? 'SELECT * FROM plot_threads WHERE story_id = ? AND status = ? ORDER BY priority, name'
    : 'SELECT * FROM plot_threads WHERE story_id = ? ORDER BY priority, name';
  const params = status ? [storyId, status] : [storyId];
  const threads = queryAll<PlotThread>(sql, params);
  return { success: true, data: threads };
}

export function updatePlotThread(input: UpdatePlotThreadInput): ToolResponse<PlotThread> {
  if (!exists('plot_threads', input.thread_id)) {
    return { success: false, error: 'Plot thread not found' };
  }

  const fields: string[] = [];
  const values: any[] = [];

  if (input.status) { fields.push('status = ?'); values.push(input.status); }
  if (input.resolution_chapter_id) {
    fields.push('resolution_chapter_id = ?');
    values.push(input.resolution_chapter_id);
  }
  if (input.key_beats) { fields.push('key_beats = ?'); values.push(JSON.stringify(input.key_beats)); }
  if (input.planted_hints) { fields.push('planted_hints = ?'); values.push(JSON.stringify(input.planted_hints)); }

  if (fields.length > 0) {
    fields.push('updated_at = ?');
    values.push(now());
    values.push(input.thread_id);

    runAndSave(`UPDATE plot_threads SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  return getPlotThread(input.thread_id);
}

// ============== CONTEXT OPTIMIZATION TOOLS ==============

/**
 * Generate compact context for minimal token usage
 * This is the KEY function for efficient context loading
 */
export function getCompactContext(input: GetContextInput): ToolResponse<CompactContext> {
  const story = queryOne<Story>('SELECT * FROM stories WHERE id = ?', [input.story_id]);
  if (!story) {
    return { success: false, error: 'Story not found' };
  }

  // Get chapter count and current chapter
  const chapters = queryAll<Chapter>(
    'SELECT * FROM chapters WHERE story_id = ? ORDER BY number DESC LIMIT 1',
    [input.story_id]
  );
  const lastChapter = chapters[0];
  const totalChapters = countRows('chapters', 'story_id = ?', [input.story_id]);

  // Build compact context based on level
  const context: CompactContext = {
    story_id: input.story_id,
    generated_at: now(),
    story_brief: {
      title: story.title,
      genre: story.genre,
      tone: story.tone,
      current_chapter: lastChapter?.number || 0,
      total_planned_chapters: totalChapters
    },
    active_characters: [],
    current_location: null,
    plot_state: {
      last_chapter_summary: '',
      active_threads: [],
      pending_payoffs: [],
      next_planned_events: []
    },
    continuity_warnings: [],
    estimated_tokens: 0
  };

  // MINIMAL: Just story brief (< 50 tokens)
  if (input.context_level === 'minimal') {
    context.estimated_tokens = estimateTokens(JSON.stringify(context));
    return { success: true, data: context, token_estimate: context.estimated_tokens };
  }

  // STANDARD: Add active characters and recent plot state
  if (input.include_characters !== false) {
    // Get main characters (protagonist, antagonist) and recently mentioned
    const mainCharacters = queryAll<Character>(
      `SELECT name, role, current_state, key_facts
       FROM characters
       WHERE story_id = ? AND (role IN ('protagonist', 'antagonist') OR is_alive = 1)
       ORDER BY role
       LIMIT 10`,
      [input.story_id]
    );

    context.active_characters = mainCharacters.map(c => ({
      name: c.name,
      role: c.role,
      current_state: c.current_state,
      key_facts: JSON.parse(c.key_facts || '[]').slice(0, 3) // Max 3 key facts
    }));
  }

  // Add last chapter summary
  if (lastChapter) {
    context.plot_state.last_chapter_summary = lastChapter.plot_summary || '';

    // Get characters in last chapter for location context
    if (lastChapter.locations_used) {
      const locationIds = JSON.parse(lastChapter.locations_used || '[]');
      if (locationIds.length > 0) {
        const location = queryOne<Location>(
          'SELECT name, atmosphere FROM locations WHERE id = ?',
          [locationIds[locationIds.length - 1]]
        );
        if (location) {
          context.current_location = {
            name: location.name,
            atmosphere: location.atmosphere
          };
        }
      }
    }
  }

  // Add active plot threads
  if (input.include_threads !== false) {
    const activeThreads = queryAll<PlotThread>(
      `SELECT name, status FROM plot_threads
       WHERE story_id = ? AND status NOT IN ('resolved', 'abandoned')
       ORDER BY priority
       LIMIT 5`,
      [input.story_id]
    );

    context.plot_state.active_threads = activeThreads.map(t => t.name);

    // Get pending payoffs (foreshadowing not yet resolved)
    const pendingPayoffs = queryAll<PlotThread>(
      `SELECT planted_hints FROM plot_threads
       WHERE story_id = ? AND type = 'foreshadowing' AND status != 'resolved'`,
      [input.story_id]
    );

    context.plot_state.pending_payoffs = pendingPayoffs
      .flatMap(p => JSON.parse(p.planted_hints || '[]'))
      .slice(0, 5);
  }

  // FULL: Add continuity warnings
  if (input.context_level === 'full') {
    // Check for potential continuity issues
    const deadCharacters = queryAll<Character>(
      'SELECT name FROM characters WHERE story_id = ? AND is_alive = 0',
      [input.story_id]
    );

    if (deadCharacters.length > 0) {
      context.continuity_warnings.push(
        `Dead characters: ${deadCharacters.map(c => c.name).join(', ')}`
      );
    }

    // Check for unresolved threads
    const oldThreads = queryAll<PlotThread>(
      `SELECT name FROM plot_threads
       WHERE story_id = ? AND status = 'setup'
       ORDER BY created_at
       LIMIT 3`,
      [input.story_id]
    );

    if (oldThreads.length > 0) {
      context.continuity_warnings.push(
        `Threads needing development: ${oldThreads.map(t => t.name).join(', ')}`
      );
    }
  }

  context.estimated_tokens = estimateTokens(JSON.stringify(context));

  // Auto-save checkpoint
  saveContextCheckpoint(input.story_id, context, 'auto');

  return {
    success: true,
    data: context,
    token_estimate: context.estimated_tokens,
    auto_saved: true
  };
}

/**
 * Save a context checkpoint
 */
export function saveContextCheckpoint(
  storyId: string,
  context: CompactContext,
  type: 'auto' | 'manual' | 'chapter_complete'
): ToolResponse<SaveCheckpoint> {
  const id = uuidv4();

  runAndSave(
    `INSERT INTO save_checkpoints (id, story_id, checkpoint_type, compact_context, full_state_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      storyId,
      type,
      JSON.stringify(context),
      calculateStateHash(storyId),
      now()
    ]
  );

  // Keep only last 10 auto checkpoints
  runAndSave(
    `DELETE FROM save_checkpoints
     WHERE story_id = ? AND checkpoint_type = 'auto'
     AND id NOT IN (
       SELECT id FROM save_checkpoints
       WHERE story_id = ? AND checkpoint_type = 'auto'
       ORDER BY created_at DESC
       LIMIT 10
     )`,
    [storyId, storyId]
  );

  forceSave();

  const checkpoint = queryOne<SaveCheckpoint>('SELECT * FROM save_checkpoints WHERE id = ?', [id]);
  return { success: true, data: checkpoint! };
}

/**
 * Get latest checkpoint for a story
 */
export function getLatestCheckpoint(storyId: string): ToolResponse<SaveCheckpoint> {
  const checkpoint = queryOne<SaveCheckpoint>(
    'SELECT * FROM save_checkpoints WHERE story_id = ? ORDER BY created_at DESC LIMIT 1',
    [storyId]
  );

  if (!checkpoint) {
    return { success: false, error: 'No checkpoint found' };
  }

  return { success: true, data: checkpoint };
}

/**
 * Resume writing session - returns minimal context to continue
 */
export function resumeWriting(storyId: string): ToolResponse<{
  context: CompactContext;
  session: WritingSession;
}> {
  // Get or create session
  let session = queryOne<WritingSession>(
    `SELECT * FROM writing_sessions
     WHERE story_id = ?
     ORDER BY last_activity_at DESC
     LIMIT 1`,
    [storyId]
  );

  const timestamp = now();

  if (!session || new Date(session.last_activity_at).getTime() < Date.now() - 3600000) {
    // Create new session if none or last was >1 hour ago
    const sessionId = uuidv4();
    runAndSave(
      `INSERT INTO writing_sessions (id, story_id, started_at, last_activity_at)
       VALUES (?, ?, ?, ?)`,
      [sessionId, storyId, timestamp, timestamp]
    );
    session = queryOne<WritingSession>('SELECT * FROM writing_sessions WHERE id = ?', [sessionId])!;
  } else {
    // Update last activity
    runAndSave(
      'UPDATE writing_sessions SET last_activity_at = ? WHERE id = ?',
      [timestamp, session.id]
    );
  }

  // Get compact context
  const contextResult = getCompactContext({
    story_id: storyId,
    context_level: 'standard'
  });

  if (!contextResult.success) {
    return { success: false, error: contextResult.error };
  }

  return {
    success: true,
    data: {
      context: contextResult.data!,
      session: session
    },
    token_estimate: contextResult.token_estimate
  };
}

/**
 * Update writing session stats
 */
export function updateSession(sessionId: string, wordsWritten: number, chapterId?: string): ToolResponse<WritingSession> {
  const session = queryOne<WritingSession>('SELECT * FROM writing_sessions WHERE id = ?', [sessionId]);
  if (!session) {
    return { success: false, error: 'Session not found' };
  }

  const chaptersWorkedOn = JSON.parse(session.chapters_worked_on || '[]');
  if (chapterId && !chaptersWorkedOn.includes(chapterId)) {
    chaptersWorkedOn.push(chapterId);
  }

  runAndSave(
    `UPDATE writing_sessions
     SET last_activity_at = ?, words_written = words_written + ?, chapters_worked_on = ?, auto_saves_count = auto_saves_count + 1
     WHERE id = ?`,
    [now(), wordsWritten, JSON.stringify(chaptersWorkedOn), sessionId]
  );

  forceSave();

  const updated = queryOne<WritingSession>('SELECT * FROM writing_sessions WHERE id = ?', [sessionId]);
  return { success: true, data: updated!, auto_saved: true };
}

// ============== UTILITY TOOLS ==============

/**
 * Force save all data
 */
export function forceSaveAll(): ToolResponse<{ saved_at: string }> {
  forceSave();
  return { success: true, data: { saved_at: now() } };
}

/**
 * Get story statistics
 */
export function getStoryStats(storyId: string): ToolResponse<{
  characters: number;
  locations: number;
  chapters: number;
  written_chapters: number;
  events: number;
  active_threads: number;
  resolved_threads: number;
  total_words: number;
  checkpoints: number;
}> {
  if (!exists('stories', storyId)) {
    return { success: false, error: 'Story not found' };
  }

  const story = queryOne<Story>('SELECT current_word_count FROM stories WHERE id = ?', [storyId]);

  const stats = {
    characters: countRows('characters', 'story_id = ?', [storyId]),
    locations: countRows('locations', 'story_id = ?', [storyId]),
    chapters: countRows('chapters', 'story_id = ?', [storyId]),
    written_chapters: countRows('chapters', "story_id = ? AND status IN ('written', 'revised')", [storyId]),
    events: countRows('timeline_events', 'story_id = ?', [storyId]),
    active_threads: countRows('plot_threads', "story_id = ? AND status NOT IN ('resolved', 'abandoned')", [storyId]),
    resolved_threads: countRows('plot_threads', "story_id = ? AND status = 'resolved'", [storyId]),
    total_words: story?.current_word_count || 0,
    checkpoints: countRows('save_checkpoints', 'story_id = ?', [storyId])
  };

  return { success: true, data: stats };
}
