-- SQL de création des tables pour Ma Classe Interactive
CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  teacher_id INTEGER,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id)
);

CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  class_id INTEGER NOT NULL,
  color TEXT DEFAULT '#6b7280',
  FOREIGN KEY (class_id) REFERENCES classes(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_name_class
ON groups(name, class_id);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  firstname TEXT NOT NULL,
  class_id INTEGER,
  group_id INTEGER,
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (group_id) REFERENCES groups(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_class_name_firstname
ON students(class_id, name, firstname);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  content TEXT,
  status TEXT,
  js_file TEXT,
  discipline TEXT,
  category TEXT
);

CREATE TABLE IF NOT EXISTS words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  echelon_db INTEGER,
  nature TEXT,
  category TEXT,
  school_class TEXT,
  level INTEGER,
  source TEXT DEFAULT 'Dubois-Buyse'
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_words_unique_entry
ON words(word, echelon_db, nature, category, school_class, level, source);

CREATE TABLE IF NOT EXISTS generated_sentences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sentence TEXT NOT NULL,
  level TEXT,
  theme TEXT,
  provider TEXT,
  model TEXT,
  payload TEXT NOT NULL,
  compteur INTEGER DEFAULT 0,
  type TEXT DEFAULT 'grammaire',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_generated_sentences_lookup
ON generated_sentences(level, theme, compteur, id);

CREATE INDEX IF NOT EXISTS idx_generated_sentences_compteur
ON generated_sentences(compteur, id);

CREATE TABLE IF NOT EXISTS vocabulary_sequences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  theme TEXT DEFAULT '',
  level TEXT NOT NULL DEFAULT 'CE1',
  position INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_vocabulary_sequences_level_pos
ON vocabulary_sequences(level, status, position, id);

CREATE TABLE IF NOT EXISTS vocabulary_words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sequence_id INTEGER NOT NULL,
  word TEXT NOT NULL,
  nature TEXT DEFAULT '',
  definition TEXT NOT NULL DEFAULT '',
  sentence1_cloze TEXT NOT NULL DEFAULT '',
  sentence1_id INTEGER,
  sentence2_cloze TEXT NOT NULL DEFAULT '',
  sentence2_id INTEGER,
  distractors TEXT NOT NULL DEFAULT '[]',
  image_url TEXT DEFAULT '',
  image_prompt TEXT DEFAULT '',
  position INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (sequence_id) REFERENCES vocabulary_sequences(id) ON DELETE CASCADE,
  FOREIGN KEY (sentence1_id) REFERENCES generated_sentences(id) ON DELETE SET NULL,
  FOREIGN KEY (sentence2_id) REFERENCES generated_sentences(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_vocabulary_words_sequence
ON vocabulary_words(sequence_id, position, id);

CREATE TABLE IF NOT EXISTS vocabulary_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  word_id INTEGER NOT NULL,
  sequence_id INTEGER NOT NULL,
  stage TEXT NOT NULL DEFAULT 'learning',
  tier_index INTEGER NOT NULL DEFAULT 0,
  interval_days INTEGER NOT NULL DEFAULT 1,
  next_review_date TEXT,
  consecutive_successes INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at TEXT,
  UNIQUE(student_id, word_id),
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (word_id) REFERENCES vocabulary_words(id) ON DELETE CASCADE,
  FOREIGN KEY (sequence_id) REFERENCES vocabulary_sequences(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_vocabulary_progress_student
ON vocabulary_progress(student_id, stage, next_review_date);

CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER,
  activity_id INTEGER,
  score INTEGER,
  activity_level TEXT,
  activity_level_label TEXT,
  completed_at TEXT,
  game_state TEXT,
  game_state_summary TEXT,
  screenshot_path TEXT,
  FOREIGN KEY (student_id) REFERENCES students(id),
  FOREIGN KEY (activity_id) REFERENCES activities(id)
);

CREATE INDEX IF NOT EXISTS idx_results_student_id
ON results(student_id);

CREATE INDEX IF NOT EXISTS idx_results_activity_id
ON results(activity_id);

CREATE TABLE IF NOT EXISTS student_tablets (
  student_id INTEGER PRIMARY KEY,
  device_id TEXT NOT NULL,
  device_name TEXT DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'neos',
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_student_tablets_device_id
ON student_tablets(provider, device_id);
