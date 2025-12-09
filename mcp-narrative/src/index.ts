#!/usr/bin/env node
/**
 * MCP Narrative Server
 * Long-form narrative generation with context persistence and token optimization
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

import { initDatabase } from './database.js';
import {
  // Story tools
  createStory, getStory, listStories, updateStory,
  // Character tools
  createCharacter, getCharacter, listCharacters, updateCharacter, addRelationship,
  // Location tools
  createLocation, getLocation, listLocations,
  // Chapter tools
  createChapter, getChapter, getChapterByNumber, listChapters, updateChapter,
  // Timeline tools
  addEvent, getTimeline,
  // Plot thread tools
  createPlotThread, getPlotThread, listPlotThreads, updatePlotThread,
  // Context optimization tools
  getCompactContext, saveContextCheckpoint, getLatestCheckpoint, resumeWriting, updateSession,
  // Utility tools
  forceSaveAll, getStoryStats
} from './tools.js';

const server = new Server(
  {
    name: 'mcp-narrative',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ============== TOOL DEFINITIONS ==============

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      // ============== STORY TOOLS ==============
      {
        name: 'narrative_create_story',
        description: 'Create a new story/book project. This is the first step to start writing.',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Story title' },
            genre: { type: 'string', description: 'Genre (fantasy, sci-fi, romance, thriller, etc.)' },
            synopsis: { type: 'string', description: 'Brief synopsis (max 500 chars)' },
            themes: { type: 'array', items: { type: 'string' }, description: 'Main themes' },
            tone: { type: 'string', description: 'Writing tone (dark, humorous, serious, etc.)' },
            setting_period: { type: 'string', description: 'Time period setting' },
            word_count_target: { type: 'number', description: 'Target word count' }
          },
          required: ['title', 'genre', 'synopsis']
        }
      },
      {
        name: 'narrative_get_story',
        description: 'Get story details by ID.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' }
          },
          required: ['story_id']
        }
      },
      {
        name: 'narrative_list_stories',
        description: 'List all stories, optionally filtered by status.',
        inputSchema: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['planning', 'writing', 'editing', 'completed'] }
          }
        }
      },
      {
        name: 'narrative_update_story',
        description: 'Update story properties or word count.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            title: { type: 'string' },
            synopsis: { type: 'string' },
            status: { type: 'string', enum: ['planning', 'writing', 'editing', 'completed'] },
            current_word_count: { type: 'number' }
          },
          required: ['story_id']
        }
      },

      // ============== CHARACTER TOOLS ==============
      {
        name: 'narrative_create_character',
        description: 'Create a new character. Keep descriptions concise for token efficiency.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            name: { type: 'string', description: 'Character name' },
            role: { type: 'string', enum: ['protagonist', 'antagonist', 'supporting', 'minor'] },
            physical_summary: { type: 'string', description: 'Physical description (max 200 chars)' },
            personality_summary: { type: 'string', description: 'Personality traits (max 200 chars)' },
            motivation: { type: 'string', description: 'Core motivation (max 150 chars)' },
            backstory_summary: { type: 'string', description: 'Brief backstory (max 300 chars)' },
            arc_description: { type: 'string', description: 'Character arc description' },
            key_facts: { type: 'array', items: { type: 'string' }, description: 'Key facts that must stay consistent' }
          },
          required: ['story_id', 'name', 'role', 'physical_summary', 'personality_summary', 'motivation']
        }
      },
      {
        name: 'narrative_get_character',
        description: 'Get character details.',
        inputSchema: {
          type: 'object',
          properties: {
            character_id: { type: 'string', description: 'Character ID' }
          },
          required: ['character_id']
        }
      },
      {
        name: 'narrative_list_characters',
        description: 'List characters in a story.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            role: { type: 'string', enum: ['protagonist', 'antagonist', 'supporting', 'minor'] }
          },
          required: ['story_id']
        }
      },
      {
        name: 'narrative_update_character',
        description: 'Update character state, arc, or key facts. Use to track character development.',
        inputSchema: {
          type: 'object',
          properties: {
            character_id: { type: 'string', description: 'Character ID' },
            current_state: { type: 'string', description: 'Current emotional/situational state' },
            arc_description: { type: 'string', description: 'Updated character arc' },
            is_alive: { type: 'boolean', description: 'Character alive status' },
            key_facts: { type: 'array', items: { type: 'string' }, description: 'Updated key facts' }
          },
          required: ['character_id']
        }
      },
      {
        name: 'narrative_add_relationship',
        description: 'Add a relationship between two characters.',
        inputSchema: {
          type: 'object',
          properties: {
            character_id: { type: 'string', description: 'Source character ID' },
            related_character_id: { type: 'string', description: 'Related character ID' },
            relation_type: { type: 'string', description: 'Type: enemy, ally, lover, mentor, rival, etc.' },
            description: { type: 'string', description: 'Brief description of relationship' }
          },
          required: ['character_id', 'related_character_id', 'relation_type', 'description']
        }
      },

      // ============== LOCATION TOOLS ==============
      {
        name: 'narrative_create_location',
        description: 'Create a new location in the story.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            name: { type: 'string', description: 'Location name' },
            type: { type: 'string', enum: ['city', 'building', 'natural', 'fictional', 'other'] },
            description_summary: { type: 'string', description: 'Key visual elements (max 200 chars)' },
            atmosphere: { type: 'string', description: 'Atmosphere/mood (max 100 chars)' },
            parent_location_id: { type: 'string', description: 'Parent location ID if nested' },
            key_details: { type: 'array', items: { type: 'string' }, description: 'Details that must stay consistent' }
          },
          required: ['story_id', 'name', 'type', 'description_summary', 'atmosphere']
        }
      },
      {
        name: 'narrative_get_location',
        description: 'Get location details.',
        inputSchema: {
          type: 'object',
          properties: {
            location_id: { type: 'string', description: 'Location ID' }
          },
          required: ['location_id']
        }
      },
      {
        name: 'narrative_list_locations',
        description: 'List all locations in a story.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' }
          },
          required: ['story_id']
        }
      },

      // ============== CHAPTER TOOLS ==============
      {
        name: 'narrative_create_chapter',
        description: 'Create a new chapter. Define plot summary and characters involved.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            number: { type: 'number', description: 'Chapter number' },
            title: { type: 'string', description: 'Chapter title' },
            plot_summary: { type: 'string', description: 'What happens in this chapter (max 300 chars)' },
            emotional_beat: { type: 'string', description: 'Emotional tone (max 100 chars)' },
            characters_present: { type: 'array', items: { type: 'string' }, description: 'Character IDs' },
            locations_used: { type: 'array', items: { type: 'string' }, description: 'Location IDs' }
          },
          required: ['story_id', 'number', 'title']
        }
      },
      {
        name: 'narrative_get_chapter',
        description: 'Get chapter details by ID.',
        inputSchema: {
          type: 'object',
          properties: {
            chapter_id: { type: 'string', description: 'Chapter ID' }
          },
          required: ['chapter_id']
        }
      },
      {
        name: 'narrative_get_chapter_by_number',
        description: 'Get chapter by story and number.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            number: { type: 'number', description: 'Chapter number' }
          },
          required: ['story_id', 'number']
        }
      },
      {
        name: 'narrative_list_chapters',
        description: 'List all chapters in a story.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' }
          },
          required: ['story_id']
        }
      },
      {
        name: 'narrative_update_chapter',
        description: 'Update chapter after writing. IMPORTANT: Update plot_summary and ending_state for continuity.',
        inputSchema: {
          type: 'object',
          properties: {
            chapter_id: { type: 'string', description: 'Chapter ID' },
            status: { type: 'string', enum: ['planned', 'draft', 'written', 'revised'] },
            word_count: { type: 'number', description: 'Words written' },
            plot_summary: { type: 'string', description: 'Summary of what happened (max 300 chars)' },
            emotional_beat: { type: 'string', description: 'Emotional outcome' },
            key_events: { type: 'array', items: { type: 'string' }, description: 'Key events list' },
            ending_state: { type: 'string', description: 'State at chapter end (max 200 chars)' },
            cliffhanger: { type: 'string', description: 'Cliffhanger if any' }
          },
          required: ['chapter_id']
        }
      },

      // ============== TIMELINE TOOLS ==============
      {
        name: 'narrative_add_event',
        description: 'Add an event to the story timeline for chronological consistency.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            chapter_id: { type: 'string', description: 'Chapter ID if applicable' },
            description: { type: 'string', description: 'Event description (max 200 chars)' },
            event_type: { type: 'string', enum: ['action', 'revelation', 'character_change', 'plot_turn', 'world_event'] },
            story_time: { type: 'string', description: 'In-story date/time' },
            characters_involved: { type: 'array', items: { type: 'string' }, description: 'Character IDs' },
            location_id: { type: 'string', description: 'Location ID' },
            consequences: { type: 'array', items: { type: 'string' }, description: 'Consequences of this event' }
          },
          required: ['story_id', 'description', 'event_type', 'story_time']
        }
      },
      {
        name: 'narrative_get_timeline',
        description: 'Get story timeline, optionally filtered by chapter.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            chapter_id: { type: 'string', description: 'Filter by chapter ID' }
          },
          required: ['story_id']
        }
      },

      // ============== PLOT THREAD TOOLS ==============
      {
        name: 'narrative_create_plot_thread',
        description: 'Create a plot thread (main plot, subplot, mystery, foreshadowing, etc.).',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            name: { type: 'string', description: 'Thread name' },
            type: { type: 'string', enum: ['main_plot', 'subplot', 'character_arc', 'mystery', 'romance', 'foreshadowing'] },
            description: { type: 'string', description: 'Thread description (max 200 chars)' },
            priority: { type: 'string', enum: ['critical', 'important', 'minor'] },
            setup_chapter_id: { type: 'string', description: 'Chapter where thread is introduced' }
          },
          required: ['story_id', 'name', 'type', 'description']
        }
      },
      {
        name: 'narrative_get_plot_thread',
        description: 'Get plot thread details.',
        inputSchema: {
          type: 'object',
          properties: {
            thread_id: { type: 'string', description: 'Thread ID' }
          },
          required: ['thread_id']
        }
      },
      {
        name: 'narrative_list_plot_threads',
        description: 'List plot threads, optionally filtered by status.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            status: { type: 'string', enum: ['setup', 'developing', 'climax', 'resolved', 'abandoned'] }
          },
          required: ['story_id']
        }
      },
      {
        name: 'narrative_update_plot_thread',
        description: 'Update plot thread status or add key beats. Use for foreshadowing payoffs.',
        inputSchema: {
          type: 'object',
          properties: {
            thread_id: { type: 'string', description: 'Thread ID' },
            status: { type: 'string', enum: ['setup', 'developing', 'climax', 'resolved', 'abandoned'] },
            resolution_chapter_id: { type: 'string', description: 'Chapter where resolved' },
            key_beats: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  chapter_id: { type: 'string' },
                  description: { type: 'string' }
                }
              },
              description: 'Key story beats for this thread'
            },
            planted_hints: { type: 'array', items: { type: 'string' }, description: 'Foreshadowing hints planted' }
          },
          required: ['thread_id']
        }
      },

      // ============== CONTEXT OPTIMIZATION TOOLS (KEY FOR TOKEN EFFICIENCY) ==============
      {
        name: 'narrative_get_context',
        description: 'Get compact context for continuing writing. USE THIS AT SESSION START to minimize token usage. Returns only essential information.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            context_level: {
              type: 'string',
              enum: ['minimal', 'standard', 'full'],
              description: 'minimal (~50 tokens), standard (~300 tokens), full (~500 tokens)'
            },
            chapter_focus: { type: 'number', description: 'Focus on specific chapter number' },
            include_characters: { type: 'boolean', description: 'Include active characters (default: true)' },
            include_locations: { type: 'boolean', description: 'Include locations (default: true)' },
            include_threads: { type: 'boolean', description: 'Include plot threads (default: true)' }
          },
          required: ['story_id', 'context_level']
        }
      },
      {
        name: 'narrative_resume_writing',
        description: 'Resume a writing session. Returns compact context and creates/updates session tracking. AUTO-SAVES on every call.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID to resume' }
          },
          required: ['story_id']
        }
      },
      {
        name: 'narrative_save_checkpoint',
        description: 'Manually save a checkpoint. Use after important milestones.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' },
            checkpoint_type: { type: 'string', enum: ['manual', 'chapter_complete'], description: 'Type of checkpoint' }
          },
          required: ['story_id', 'checkpoint_type']
        }
      },
      {
        name: 'narrative_get_latest_checkpoint',
        description: 'Get the latest saved checkpoint for a story.',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' }
          },
          required: ['story_id']
        }
      },
      {
        name: 'narrative_update_session',
        description: 'Update session with words written. Called during writing to track progress.',
        inputSchema: {
          type: 'object',
          properties: {
            session_id: { type: 'string', description: 'Session ID' },
            words_written: { type: 'number', description: 'Words written since last update' },
            chapter_id: { type: 'string', description: 'Chapter being worked on' }
          },
          required: ['session_id', 'words_written']
        }
      },

      // ============== UTILITY TOOLS ==============
      {
        name: 'narrative_force_save',
        description: 'Force save all data immediately.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'narrative_get_stats',
        description: 'Get statistics for a story (characters, chapters, threads, etc.).',
        inputSchema: {
          type: 'object',
          properties: {
            story_id: { type: 'string', description: 'Story ID' }
          },
          required: ['story_id']
        }
      }
    ]
  };
});

// ============== TOOL HANDLERS ==============

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: any;

    switch (name) {
      // Story tools
      case 'narrative_create_story':
        result = createStory(args as any);
        break;
      case 'narrative_get_story':
        result = getStory((args as any).story_id);
        break;
      case 'narrative_list_stories':
        result = listStories((args as any)?.status);
        break;
      case 'narrative_update_story':
        const { story_id: sid, ...storyUpdates } = args as any;
        result = updateStory(sid, storyUpdates);
        break;

      // Character tools
      case 'narrative_create_character':
        result = createCharacter(args as any);
        break;
      case 'narrative_get_character':
        result = getCharacter((args as any).character_id);
        break;
      case 'narrative_list_characters':
        result = listCharacters((args as any).story_id, (args as any)?.role);
        break;
      case 'narrative_update_character':
        result = updateCharacter(args as any);
        break;
      case 'narrative_add_relationship':
        result = addRelationship(args as any);
        break;

      // Location tools
      case 'narrative_create_location':
        result = createLocation(args as any);
        break;
      case 'narrative_get_location':
        result = getLocation((args as any).location_id);
        break;
      case 'narrative_list_locations':
        result = listLocations((args as any).story_id);
        break;

      // Chapter tools
      case 'narrative_create_chapter':
        result = createChapter(args as any);
        break;
      case 'narrative_get_chapter':
        result = getChapter((args as any).chapter_id);
        break;
      case 'narrative_get_chapter_by_number':
        result = getChapterByNumber((args as any).story_id, (args as any).number);
        break;
      case 'narrative_list_chapters':
        result = listChapters((args as any).story_id);
        break;
      case 'narrative_update_chapter':
        result = updateChapter(args as any);
        break;

      // Timeline tools
      case 'narrative_add_event':
        result = addEvent(args as any);
        break;
      case 'narrative_get_timeline':
        result = getTimeline((args as any).story_id, (args as any)?.chapter_id);
        break;

      // Plot thread tools
      case 'narrative_create_plot_thread':
        result = createPlotThread(args as any);
        break;
      case 'narrative_get_plot_thread':
        result = getPlotThread((args as any).thread_id);
        break;
      case 'narrative_list_plot_threads':
        result = listPlotThreads((args as any).story_id, (args as any)?.status);
        break;
      case 'narrative_update_plot_thread':
        result = updatePlotThread(args as any);
        break;

      // Context optimization tools
      case 'narrative_get_context':
        result = getCompactContext(args as any);
        break;
      case 'narrative_resume_writing':
        result = resumeWriting((args as any).story_id);
        break;
      case 'narrative_save_checkpoint':
        const contextResult = getCompactContext({
          story_id: (args as any).story_id,
          context_level: 'standard'
        });
        if (contextResult.success) {
          result = saveContextCheckpoint(
            (args as any).story_id,
            contextResult.data!,
            (args as any).checkpoint_type
          );
        } else {
          result = contextResult;
        }
        break;
      case 'narrative_get_latest_checkpoint':
        result = getLatestCheckpoint((args as any).story_id);
        break;
      case 'narrative_update_session':
        result = updateSession(
          (args as any).session_id,
          (args as any).words_written,
          (args as any)?.chapter_id
        );
        break;

      // Utility tools
      case 'narrative_force_save':
        result = forceSaveAll();
        break;
      case 'narrative_get_stats':
        result = getStoryStats((args as any).story_id);
        break;

      default:
        return {
          content: [{ type: 'text', text: `Unknown tool: ${name}` }],
          isError: true
        };
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      isError: !result.success
    };

  } catch (error) {
    return {
      content: [{ type: 'text', text: `Error: ${error}` }],
      isError: true
    };
  }
});

// ============== SERVER STARTUP ==============

async function main() {
  // Initialize database
  await initDatabase();
  console.error('MCP Narrative database initialized');

  // Start server
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('MCP Narrative Server running on stdio');
}

main().catch(console.error);
