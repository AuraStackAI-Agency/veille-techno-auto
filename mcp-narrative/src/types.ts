/**
 * MCP Narrative Types
 * Optimized for long-form narrative generation with minimal token consumption
 */

// ============== CORE ENTITIES ==============

export interface Story {
  id: string;
  title: string;
  genre: string;
  synopsis: string;           // Brief synopsis (< 500 chars)
  themes: string[];           // Main themes to maintain
  tone: string;               // Writing tone (dark, humorous, etc.)
  setting_period: string;     // Time period
  word_count_target: number;
  current_word_count: number;
  status: 'planning' | 'writing' | 'editing' | 'completed';
  created_at: string;
  updated_at: string;
}

export interface Character {
  id: string;
  story_id: string;
  name: string;
  role: 'protagonist' | 'antagonist' | 'supporting' | 'minor';

  // Compact description fields (limited chars for token efficiency)
  physical_summary: string;     // Max 200 chars
  personality_summary: string;  // Max 200 chars
  motivation: string;           // Max 150 chars
  backstory_summary: string;    // Max 300 chars

  // Arc tracking
  arc_description: string;      // Character development arc
  current_state: string;        // Current emotional/situational state

  // Relationships stored as JSON: [{character_id, relation_type, description}]
  relationships: string;

  // Key facts that must remain consistent
  key_facts: string;            // JSON array of facts

  first_appearance_chapter: string | null;
  is_alive: boolean;
  created_at: string;
  updated_at: string;
}

export interface Location {
  id: string;
  story_id: string;
  name: string;
  type: 'city' | 'building' | 'natural' | 'fictional' | 'other';

  // Compact descriptions
  description_summary: string;  // Max 200 chars - key visual elements
  atmosphere: string;           // Max 100 chars

  // Spatial relationships
  parent_location_id: string | null;
  connected_locations: string;  // JSON array of location_ids

  // Key details that must be consistent
  key_details: string;          // JSON array

  created_at: string;
  updated_at: string;
}

export interface Chapter {
  id: string;
  story_id: string;
  number: number;
  title: string;
  status: 'planned' | 'draft' | 'written' | 'revised';

  // Content tracking
  word_count: number;

  // Summaries for context (TOKEN OPTIMIZED)
  plot_summary: string;         // Max 300 chars - what happens
  emotional_beat: string;       // Max 100 chars - emotional tone
  key_events: string;           // JSON array of brief event descriptions

  // Characters and locations in this chapter
  characters_present: string;   // JSON array of character_ids
  locations_used: string;       // JSON array of location_ids

  // Continuity tracking
  cliffhanger: string | null;   // If ends on cliffhanger
  threads_advanced: string;     // JSON array of plot_thread_ids advanced
  threads_introduced: string;   // JSON array of new threads introduced

  // For next chapter context
  ending_state: string;         // Max 200 chars - state at chapter end

  created_at: string;
  updated_at: string;
}

export interface TimelineEvent {
  id: string;
  story_id: string;
  chapter_id: string | null;

  // Event details
  description: string;          // Max 200 chars
  event_type: 'action' | 'revelation' | 'character_change' | 'plot_turn' | 'world_event';

  // Temporal positioning
  story_time: string;           // In-story date/time
  sequence_order: number;       // For ordering events

  // Related entities
  characters_involved: string;  // JSON array
  location_id: string | null;

  // Impact tracking
  consequences: string;         // JSON array of consequences

  created_at: string;
}

export interface PlotThread {
  id: string;
  story_id: string;
  name: string;
  type: 'main_plot' | 'subplot' | 'character_arc' | 'mystery' | 'romance' | 'foreshadowing';

  description: string;          // Max 200 chars
  status: 'setup' | 'developing' | 'climax' | 'resolved' | 'abandoned';

  // Setup and payoff tracking
  setup_chapter_id: string | null;
  resolution_chapter_id: string | null;

  // Key beats
  key_beats: string;            // JSON array of {chapter_id, description}

  // For foreshadowing specifically
  planted_hints: string;        // JSON array of hints planted

  priority: 'critical' | 'important' | 'minor';

  created_at: string;
  updated_at: string;
}

// ============== CONTEXT OPTIMIZATION ==============

/**
 * Compact context for minimal token usage when resuming work
 * This is the key to efficient context loading
 */
export interface CompactContext {
  story_id: string;
  generated_at: string;

  // Story essentials (< 100 tokens)
  story_brief: {
    title: string;
    genre: string;
    tone: string;
    current_chapter: number;
    total_planned_chapters: number;
  };

  // Active characters only (< 200 tokens)
  active_characters: Array<{
    name: string;
    role: string;
    current_state: string;
    key_facts: string[];
  }>;

  // Current location context (< 50 tokens)
  current_location: {
    name: string;
    atmosphere: string;
  } | null;

  // Recent plot state (< 150 tokens)
  plot_state: {
    last_chapter_summary: string;
    active_threads: string[];
    pending_payoffs: string[];
    next_planned_events: string[];
  };

  // Continuity alerts (< 50 tokens)
  continuity_warnings: string[];

  // Token count estimate
  estimated_tokens: number;
}

/**
 * Auto-save checkpoint
 */
export interface SaveCheckpoint {
  id: string;
  story_id: string;
  checkpoint_type: 'auto' | 'manual' | 'chapter_complete';
  compact_context: string;      // JSON of CompactContext
  full_state_hash: string;      // For detecting changes
  created_at: string;
}

/**
 * Writing session tracking
 */
export interface WritingSession {
  id: string;
  story_id: string;
  started_at: string;
  last_activity_at: string;
  chapters_worked_on: string;   // JSON array
  words_written: number;
  auto_saves_count: number;
}

// ============== INPUT TYPES ==============

export interface CreateStoryInput {
  title: string;
  genre: string;
  synopsis: string;
  themes?: string[];
  tone?: string;
  setting_period?: string;
  word_count_target?: number;
}

export interface CreateCharacterInput {
  story_id: string;
  name: string;
  role: 'protagonist' | 'antagonist' | 'supporting' | 'minor';
  physical_summary: string;
  personality_summary: string;
  motivation: string;
  backstory_summary?: string;
  arc_description?: string;
  key_facts?: string[];
}

export interface UpdateCharacterInput {
  character_id: string;
  current_state?: string;
  arc_description?: string;
  is_alive?: boolean;
  key_facts?: string[];
}

export interface AddRelationshipInput {
  character_id: string;
  related_character_id: string;
  relation_type: string;        // e.g., "enemy", "lover", "mentor"
  description: string;
}

export interface CreateLocationInput {
  story_id: string;
  name: string;
  type: 'city' | 'building' | 'natural' | 'fictional' | 'other';
  description_summary: string;
  atmosphere: string;
  parent_location_id?: string;
  key_details?: string[];
}

export interface CreateChapterInput {
  story_id: string;
  number: number;
  title: string;
  plot_summary?: string;
  emotional_beat?: string;
  characters_present?: string[];
  locations_used?: string[];
}

export interface UpdateChapterInput {
  chapter_id: string;
  status?: 'planned' | 'draft' | 'written' | 'revised';
  word_count?: number;
  plot_summary?: string;
  emotional_beat?: string;
  key_events?: string[];
  ending_state?: string;
  cliffhanger?: string;
}

export interface AddEventInput {
  story_id: string;
  chapter_id?: string;
  description: string;
  event_type: 'action' | 'revelation' | 'character_change' | 'plot_turn' | 'world_event';
  story_time: string;
  characters_involved?: string[];
  location_id?: string;
  consequences?: string[];
}

export interface CreatePlotThreadInput {
  story_id: string;
  name: string;
  type: 'main_plot' | 'subplot' | 'character_arc' | 'mystery' | 'romance' | 'foreshadowing';
  description: string;
  priority?: 'critical' | 'important' | 'minor';
  setup_chapter_id?: string;
}

export interface UpdatePlotThreadInput {
  thread_id: string;
  status?: 'setup' | 'developing' | 'climax' | 'resolved' | 'abandoned';
  resolution_chapter_id?: string;
  key_beats?: Array<{ chapter_id: string; description: string }>;
  planted_hints?: string[];
}

export interface GetContextInput {
  story_id: string;
  context_level: 'minimal' | 'standard' | 'full';
  chapter_focus?: number;       // Focus on specific chapter context
  include_characters?: boolean;
  include_locations?: boolean;
  include_threads?: boolean;
}

// ============== RESPONSE TYPES ==============

export interface ToolResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  auto_saved?: boolean;
  token_estimate?: number;
}
