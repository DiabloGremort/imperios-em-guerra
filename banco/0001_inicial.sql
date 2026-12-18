-- =====================================================
-- IMPERIOSOS EM GUERRA
-- Estrutura da memória permanente da campanha
-- Compatível com SQLite / Cloudflare D1
-- =====================================================

PRAGMA foreign_keys = ON;

-- -----------------------------------------------------
-- 1. CAMPANHAS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    canon_version TEXT,
    original_codex_reference TEXT
);

-- -----------------------------------------------------
-- 2. TURNOS
-- Cada turno possui uma posição cronológica própria.
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    turn_number INTEGER NOT NULL,
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT,
    location TEXT,
    chapter TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',

    UNIQUE(campaign_id, turn_number),

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id)
        ON DELETE RESTRICT
);

-- -----------------------------------------------------
-- 3. MENSAGENS ORIGINAIS
-- Armazena literalmente o que jogador e Mestre escreveram.
-- Esta é a fonte histórica principal.
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turn_id INTEGER NOT NULL,
    sequence_number INTEGER NOT NULL,
    speaker TEXT NOT NULL,
    original_text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    metadata_json TEXT,

    CHECK (
        speaker IN ('player', 'master', 'system')
    ),

    UNIQUE(turn_id, sequence_number),

    FOREIGN KEY (turn_id)
        REFERENCES turns(id)
        ON DELETE RESTRICT
);

-- Impede alteração das mensagens originais.
CREATE TRIGGER IF NOT EXISTS prevent_message_update
BEFORE UPDATE ON messages
BEGIN
    SELECT RAISE(
        ABORT,
        'Mensagens originais são imutáveis.'
    );
END;

-- Impede exclusão das mensagens originais.
CREATE TRIGGER IF NOT EXISTS prevent_message_delete
BEFORE DELETE ON messages
BEGIN
    SELECT RAISE(
        ABORT,
        'O histórico original não pode ser apagado.'
    );
END;

-- -----------------------------------------------------
-- 4. ACONTECIMENTOS DO MUNDO
-- Registra eventos importantes para pesquisa posterior.
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS world_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    turn_id INTEGER,
    source_message_id INTEGER,
    event_date TEXT,
    location TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    importance INTEGER DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id),

    FOREIGN KEY (turn_id)
        REFERENCES turns(id),

    FOREIGN KEY (source_message_id)
        REFERENCES messages(id)
);

-- -----------------------------------------------------
-- 5. PERSONAGENS E RELAÇÕES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS character_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    character_name TEXT NOT NULL,
    current_location TEXT,
    relationship_with_diablo TEXT,
    trust_context TEXT,
    emotional_context TEXT,
    last_updated_turn INTEGER,

    UNIQUE(campaign_id, character_name),

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id),

    FOREIGN KEY (last_updated_turn)
        REFERENCES turns(id)
);

-- -----------------------------------------------------
-- 6. PROMESSAS, DÍVIDAS E COMPROMISSOS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS commitments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    turn_id INTEGER NOT NULL,
    character_name TEXT,
    description TEXT NOT NULL,
    commitment_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    due_date TEXT,
    resolution_turn INTEGER,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id),

    FOREIGN KEY (turn_id)
        REFERENCES turns(id),

    FOREIGN KEY (resolution_turn)
        REFERENCES turns(id)
);

-- -----------------------------------------------------
-- 7. CONSEQUÊNCIAS PENDENTES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS pending_consequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    origin_turn INTEGER NOT NULL,
    description TEXT NOT NULL,
    affected_characters TEXT,
    expected_context TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    resolution_turn INTEGER,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id),

    FOREIGN KEY (origin_turn)
        REFERENCES turns(id),

    FOREIGN KEY (resolution_turn)
        REFERENCES turns(id)
);

-- -----------------------------------------------------
-- 8. ESTADOS DA CAMPANHA
-- São fotografias do estado do mundo em determinado turno.
-- Não substituem o histórico original.
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS state_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    based_on_turn INTEGER NOT NULL,
    state_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id),

    FOREIGN KEY (based_on_turn)
        REFERENCES turns(id)
);

-- -----------------------------------------------------
-- 9. ÍNDICES DE MEMÓRIA
-- Resumos e palavras-chave para facilitar pesquisas.
-- São auxiliares, nunca substituem mensagens originais.
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS memory_indexes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    first_turn INTEGER,
    last_turn INTEGER,
    subject TEXT NOT NULL,
    summary TEXT NOT NULL,
    keywords TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(id)
);

-- -----------------------------------------------------
-- 10. ÍNDICES DE PESQUISA
-- -----------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_turn_number
ON turns(campaign_id, turn_number);

CREATE INDEX IF NOT EXISTS idx_message_turn
ON messages(turn_id, sequence_number);

CREATE INDEX IF NOT EXISTS idx_message_speaker
ON messages(speaker);

CREATE INDEX IF NOT EXISTS idx_event_date
ON world_events(event_date);

CREATE INDEX IF NOT EXISTS idx_event_location
ON world_events(location);

CREATE INDEX IF NOT EXISTS idx_event_turn
ON world_events(turn_id);

CREATE INDEX IF NOT EXISTS idx_character_name
ON character_records(character_name);

CREATE INDEX IF NOT EXISTS idx_commitment_status
ON commitments(status);

CREATE INDEX IF NOT EXISTS idx_consequence_status
ON pending_consequences(status);

CREATE INDEX IF NOT EXISTS idx_snapshot_turn
ON state_snapshots(based_on_turn);

CREATE INDEX IF NOT EXISTS idx_memory_subject
ON memory_indexes(subject);

-- =====================================================
-- FIM DA ESTRUTURA
-- =====================================================
