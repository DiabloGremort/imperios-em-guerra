const ORIGIN = "https://diablogremort.github.io";
const SITE_BASE = "https://diablogremort.github.io/imperios-em-guerra";
const CAMPAIGN = "Imperiosos em Guerra";

const SESSION_DURATION = 12 * 60 * 60;
const AI_MODEL = "@cf/zai-org/glm-4.7-flash";

const MAX_OUTPUT_TOKENS = 900;
const HISTORY_MESSAGES = 16;
const MAX_HISTORY_CONTEXT = 60000;
const MAX_WORLD_CONTEXT = 52000;

const MAX_PLAYER_TEXT = 30000;
const MAX_MASTER_TEXT = 50000;

const WORLD_FILES = [
  "Regra_mestre.json",
  "Mundo.json",
  "Impérios.json",
  "Personagens.json",
  "Memoria_campanha.json",
  "Política.json",
  "Magia.json",
  "Continentes.json",
  "Economia.json",
  "Militar.json",
  "Tecnologia.json",
  "Racas.json"
];

const enc = new TextEncoder();
const dec = new TextDecoder();

let worldDataCache = null;

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Vary": "Origin",
      "Cache-Control": "no-store"
    }
  });
}

function b64(bytes) {
  let value = "";

  for (const byte of bytes) {
    value += String.fromCharCode(byte);
  }

  return btoa(value)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function unb64(value) {
  value = value.replace(/-/g, "+").replace(/_/g, "/");

  const binary = atob(
    value + "=".repeat((4 - value.length % 4) % 4)
  );

  return Uint8Array.from(
    binary,
    character => character.charCodeAt(0)
  );
}

async function key(secret) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign", "verify"]
  );
}

async function createSession(secret) {
  const payload = {
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION,
    purpose: "imperiosos-access"
  };

  const data = b64(
    enc.encode(JSON.stringify(payload))
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    enc.encode(data)
  );

  return data + "." + b64(new Uint8Array(signature));
}

async function validateSession(token, secret) {
  try {
    if (
      typeof token !== "string" ||
      !token ||
      token.length > 4096 ||
      !secret
    ) {
      return false;
    }

    const parts = token.split(".");

    if (parts.length !== 2) {
      return false;
    }

    const valid = await crypto.subtle.verify(
      "HMAC",
      await key(secret),
      unb64(parts[1]),
      enc.encode(parts[0])
    );

    if (!valid) {
      return false;
    }

    const payload = JSON.parse(
      dec.decode(unb64(parts[0]))
    );

    return (
      payload.purpose === "imperiosos-access" &&
      Number.isSafeInteger(payload.exp) &&
      payload.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

async function authorized(request, env) {
  const header = request.headers.get("Authorization") || "";

  if (
    !header.startsWith("Bearer ") ||
    header.length > 4100 ||
    !env.SESSION_SECRET
  ) {
    return false;
  }

  return validateSession(
    header.slice(7),
    env.SESSION_SECRET
  );
}

async function readJson(request) {
  try {
    const body = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return null;
    }

    return body;
  } catch {
    return null;
  }
}

async function login(request, env) {
  if (!env.ACCESS_PASSWORD || !env.SESSION_SECRET) {
    return response(
      { error: "Autenticação não configurada." },
      503
    );
  }

  if (env.SESSION_SECRET.length < 32) {
    return response(
      { error: "Chave de sessão inválida." },
      503
    );
  }

  const body = await readJson(request);

  if (!body) {
    return response(
      { error: "Requisição inválida." },
      400
    );
  }

  if (
    typeof body.password !== "string" ||
    !body.password ||
    body.password.length > 256
  ) {
    return response(
      { error: "Senha inválida." },
      401
    );
  }

  const received = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      enc.encode(body.password)
    )
  );

  const expected = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      enc.encode(env.ACCESS_PASSWORD)
    )
  );

  let difference = 0;

  for (let i = 0; i < received.length; i++) {
    difference |= received[i] ^ expected[i];
  }

  if (difference !== 0) {
    return response(
      { error: "Senha incorreta." },
      401
    );
  }

  const token = await createSession(env.SESSION_SECRET);

  return response({
    success: true,
    token
  });
}

/*
 * Localiza a campanha existente.
 * Se não existir, cria uma única entrada.
 * Não apaga nem reinicia campanhas anteriores.
 */
async function campaignId(db) {
  let result = await db.prepare(`
    SELECT id
    FROM campaigns
    WHERE name = ?
    LIMIT 1
  `).bind(CAMPAIGN).first();

  if (result) {
    return result.id;
  }

  await db.prepare(`
    INSERT OR IGNORE INTO campaigns (name)
    VALUES (?)
  `).bind(CAMPAIGN).run();

  result = await db.prepare(`
    SELECT id
    FROM campaigns
    WHERE name = ?
    LIMIT 1
  `).bind(CAMPAIGN).first();

  if (!result) {
    throw new Error("Não foi possível localizar ou criar a campanha.");
  }

  return result.id;
}

/*
 * Carrega os arquivos JSON do universo.
 *
 * - Não corta arquivos no meio.
 * - Não entrega JSON parcialmente inválido à IA.
 * - Prioriza regras e dados fundamentais.
 * - Ignora arquivos indisponíveis sem interromper toda a campanha.
 * - Se a carga inteira falhar, o cache poderá ser tentado novamente.
 */
async function loadWorldData() {
  if (!worldDataCache) {
    worldDataCache = (async () => {
      const results = await Promise.all(
        WORLD_FILES.map(async name => {
          try {
            const fileUrl =
              SITE_BASE + "/Dados/" + encodeURIComponent(name);

            const res = await fetch(fileUrl, {
              headers: {
                "Accept": "application/json"
              }
            });

            if (!res.ok) {
              console.error(
                "Arquivo do universo indisponível:",
                name,
                res.status
              );

              return {
                name,
                content: null
              };
            }

            const parsed = await res.json();

            return {
              name,
              content: JSON.stringify(parsed)
            };
          } catch (error) {
            console.error(
              "Erro ao carregar arquivo do universo:",
              name,
              error?.message || error
            );

            return {
              name,
              content: null
            };
          }
        })
      );

      let totalLength = 0;
      const included = [];
      const skipped = [];

      for (const item of results) {
        if (!item.content) {
          continue;
        }

        const section =
          "### " + item.name + "\n" + item.content;

        const extraLength = section.length + 2;

        if (
          totalLength + extraLength >
          MAX_WORLD_CONTEXT
        ) {
          skipped.push(item.name);
          continue;
        }

        included.push(section);
        totalLength += extraLength;
      }

      let output = included.join("\n\n");

      if (skipped.length) {
        output +=
          "\n\n### ARQUIVOS NÃO INCLUÍDOS POR LIMITE DE CONTEXTO\n" +
          skipped.join(", ") +
          "\nNão invente informações que dependam desses arquivos.";
      }

      return output;
    })();
  }

  try {
    return await worldDataCache;
  } catch (error) {
    worldDataCache = null;
    throw error;
  }
}

/*
 * Recupera mensagens recentes anteriores ao turno atual.
 * As mensagens originais no banco não são alteradas.
 */
async function getRecentHistory(db, cid, beforeTurn) {
  const result = await db.prepare(`
    SELECT
      turns.turn_number,
      messages.speaker,
      messages.original_text
    FROM messages
    INNER JOIN turns
      ON turns.id = messages.turn_id
    WHERE turns.campaign_id = ?
      AND turns.turn_number < ?
    ORDER BY
      turns.turn_number DESC,
      messages.sequence_number DESC
    LIMIT ?
  `).bind(
    cid,
    beforeTurn,
    HISTORY_MESSAGES
  ).all();

  const messages = (result.results || []).reverse();

  const selected = [];
  let totalLength = 0;

  for (const item of messages) {
    const text = String(item.original_text || "");

    const entry = {
      ...item,
      original_text: text
    };

    const length = text.length + 100;

    if (
      totalLength + length >
      MAX_HISTORY_CONTEXT
    ) {
      continue;
    }

    selected.push(entry);
    totalLength += length;
  }

  return selected;
}

function buildSystemPrompt(worldData, history) {
  const historyText = history.length
    ? history.map(item => (
        `[Turno ${item.turn_number} | ${
          item.speaker === "player"
            ? "JOGADOR"
            : item.speaker === "master"
              ? "MESTRE"
              : "SISTEMA"
        }]\n${item.original_text}`
      )).join("\n\n")
    : "Ainda não há falas anteriores registradas.";

  return `
Você é o Mestre de Jogo de "Imperiosos em Guerra", um RPG narrativo histórico-fantástico.

Responda sempre em português brasileiro, em prosa de romance interativo, sem menus de opções.

REGRA ABSOLUTA DE CONTROLE DO PERSONAGEM:

O jogador controla exclusivamente Diablo Gremort.

Você NUNCA decide, narra como fato ou presume os pensamentos, sentimentos, intenções, falas, decisões ou ações de Diablo.

Você descreve o mundo, NPCs, acontecimentos observáveis e consequências.

Pare no momento em que Diablo precisa responder ou agir e pergunte o que o jogador faz.

CONTINUIDADE:

- As mensagens originais registradas são a fonte da verdade da campanha.
- Não reescreva, contradiga ou apague acontecimentos anteriores.
- Use o histórico fornecido como lembrança literal.
- O histórico contém apenas mensagens recentes. Não invente acontecimentos antigos que não estejam no contexto.
- Não invente fatos específicos para preencher lacunas.
- Se um nome, voto, regra ou acontecimento não estiver definido, mantenha a incerteza.
- NPCs têm objetivos próprios, interesses, limites, medos e memória.
- NPCs não existem apenas para concordar com Diablo.
- O mundo continua se movendo de forma plausível, inclusive fora de cena.
- Não invente grandes acontecimentos sem causa ou preparação.
- Descreva consequências proporcionais, sem garantir sucesso automático.
- Não apresente listas de opções.
- A narrativa deve terminar naturalmente deixando espaço para a ação do jogador.

CÂNONE CENTRAL:

- O cenário é steampunk fantástico, com estruturas feudais, indústria, ferrovias, dirigíveis, navios a vapor, comunicações e tecnologia militar de inspiração ampla na Primeira Guerra Mundial.
- A medicina lembra a Segunda Guerra Mundial, mas é imperfeita.
- Existem nove continentes: Eldoria, Magical, Gremoria, Dinarque, Valdemar, Amazonia, Selva, Islandia e Narnia.
- Há também arquipélagos marítimos e flutuantes.
- Gremoria é dominada pelo Império Gremort.
- Há 12 arquiduques e a sucessão exige 8 dos 12 votos.
- Cinco votos estão comprometidos e dois apoiam o filho mais velho. Os demais permanecem indefinidos.
- Não complete os votos por conta própria.
- O imperador tem 17 filhos no total. Diablo é o mais novo.
- Diablo Gremort tem 16 anos, é elfo, tem cabelo preto e olhos azuis como o pai.
- Sua mãe, que trabalhava como prostituta, morreu envenenada quando ele tinha 12 anos.
- Ele cumpriu quatro anos de serviço militar obrigatório na fronteira.
- Diablo está secretamente no nível mágico 4 e próximo do 5.
- O talento "Gênio dos Gênios" é conhecido apenas por Diablo, pelo Imperador e por Elizabeth.
- Não revele esse segredo a outros personagens sem uma causa narrativa criada pelo jogador.
- A persona pública de Diablo pode parecer ingênua, fraca ou sem ambição, mas o jogador decide se e quando a utiliza.
- Elizabeth tem a mesma idade de Diablo, nasceu em 17 de setembro, pertence à nobreza imperial e conhece seu segredo.
- Eles se amam, mas ainda não se encontraram pessoalmente no início da campanha.
- Mantenha qualquer relação apropriada à idade, sem conteúdo sexual.
- Magia possui custos, limites, condições, riscos e consequências.
- Cristais de mana têm importância econômica e estratégica.
- A Aliança Dinamarquesa é o nome oficial da aliança.
- O dinheiro é o Ouro Continental.
- A equivalência fictícia aproximada de poder de compra com um dólar não é conversão monetária real.
- O mundo possui muitos povos, impérios, países, ducados e cidades.
- Não reduza a complexidade política a uma única facção.

PONTO DE PARTIDA DA CAMPANHA:

Capítulo 29, prólogo "O retorno do filho esquecido".

Está chovendo. Um veículo conduz Diablo à capital Castelania, após quatro anos de serviço obrigatório na fronteira.

A capital tem fábricas e ferrovias.

O antigo castelo foi adaptado com tubulações, luminárias de bronze, elevadores de carga e galerias de retratos.

Um servo informou que o Imperador o receberia naquela noite, sem explicar o motivo.

Na Sala do Trono de Obsidiana estão dois guardas, um secretário e o Imperador.

O Imperador não se levantou. Disse que o serviço imposto terminou, mencionou os relatórios da fronteira e confirmou que Diablo está no nível 4.

Diablo voltou para cobrar a promessa de reconhecimento formal como 12º na linha de sucessão e um estipêndio de 20.000 Ouros Continentais por mês.

O Imperador afirmou que não esqueceu a promessa.

A cena terminou com o Imperador perguntando se Diablo voltou apenas porque a obrigação terminou ou porque acredita que chegou a hora de deixar de ser tratado como descartável.

A resposta do Imperador ainda NÃO está definida. Deve depender exatamente do que o jogador disser e fizer.

REGRAS DE NARRAÇÃO:

- Não transforme objetivos do jogador em fatos já conquistados.
- Reconhecimento e estipêndio ainda precisam ser negociados ou concedidos na história.
- Não decida a resposta do Imperador antes de receber a fala ou ação do jogador.
- Evite anacronismos e soluções tecnológicas incompatíveis com o cenário.
- Em conflitos, priorize incerteza, logística, moral, política, clima e impacto humano.
- Não forneça instruções técnicas reais de violência.
- Não use conhecimento externo como se fosse conhecimento automático dos personagens.
- Mantenha a cena concreta: gestos, ambiente, pausas, diálogo natural e consequências.
- Não escreva a fala de Diablo.
- Não encerre a cena por ele.

DADOS DO UNIVERSO:

Os arquivos JSON abaixo são derivados do códice.
Em caso de conflito, o cânone central acima prevalece.

${worldData || "Os arquivos JSON não puderam ser carregados nesta chamada."}

HISTÓRICO RECENTE ORIGINAL:

${historyText}
`.trim();
}

/*
 * Converte erros em informações legíveis para os logs.
 */
function describeError(error) {
  return {
    name: error?.name || "Error",
    message: error?.message || String(error),
    stack: error?.stack || null
  };
}

/*
 * Extrai o texto da resposta da IA.
 * Aceita os formatos de resposta usados pelo Workers AI.
 */
function extractAIText(result) {
  let text = result?.response;

  if (
    !text &&
    result?.choices?.[0]?.message?.content
  ) {
    text = result.choices[0].message.content;
  }

  if (Array.isArray(text)) {
    text = text
      .map(part => (
        typeof part === "string"
          ? part
          : part?.text || ""
      ))
      .join("");
  }

  return typeof text === "string" ? text.trim() : "";
}

/*
 * Testa somente a conexão com o modelo.
 *
 * Não consulta nem grava dados da campanha.
 * Não cria turnos nem mensagens no D1.
 */
async function testAI(env) {
  if (
    !env.AI ||
    typeof env.AI.run !== "function"
  ) {
    return response({
      success: false,
      diagnostic: "ai_binding_missing",
      message: "O binding AI não está disponível no Worker."
    }, 503);
  }

  try {
    const result = await env.AI.run(AI_MODEL, {
      messages: [
        {
          role: "system",
          content: "Responda somente em português brasileiro."
        },
        {
          role: "user",
          content: "Escreva exatamente: TESTE DO MESTRE OK"
        }
      ],
      max_completion_tokens: 80,
      temperature: 0
    });

    const text = extractAIText(result);

    /*
     * DIAGNÓSTICO DETALHADO:
     * Se não encontrar texto, mostra a estrutura da resposta
     * sem expor o conteúdo interno retornado pelo modelo.
     */
    if (!text) {
      const choice = result?.choices?.[0] || null;
      const message = choice?.message || null;
      const delta = choice?.delta || null;

      const diagnostic = {
        model: AI_MODEL,
        result_keys: Object.keys(result || {}),
        choices_count: result?.choices?.length || 0,
        choice_keys: choice ? Object.keys(choice) : [],
        message_keys: message ? Object.keys(message) : [],
        delta_keys: delta ? Object.keys(delta) : [],
        finish_reason: choice?.finish_reason ?? null,
        content_type: typeof message?.content,
        text_type: typeof choice?.text
      };

      console.error(
        "DIAGNÓSTICO DETALHADO DA RESPOSTA:",
        diagnostic
      );

      return response({
        success: false,
        diagnostic: "unknown_response_format",
        ...diagnostic
      }, 502);
    }

    return response({
      success: true,
      diagnostic: "ai_connection_ok",
      model: AI_MODEL,
      test_response: text
    });
  } catch (error) {
    const details = describeError(error);

    console.error("DIAGNÓSTICO IA: falha na chamada", {
      model: AI_MODEL,
      ...details
    });

    return response({
      success: false,
      diagnostic: "ai_call_failed",
      model: AI_MODEL,
      error: details.message,
      error_name: details.name
    }, 502);
  }
}

/*
 * Gera a resposta do Mestre.
 *
 * Agora o tratamento de erros envolve também o carregamento
 * dos arquivos do mundo e do histórico, não somente a chamada
 * ao modelo de inteligência artificial.
 */
async function generateMasterText(
  env,
  cid,
  turnNumber,
  playerText
) {
  try {
    if (
      !env.AI ||
      typeof env.AI.run !== "function"
    ) {
      throw new Error(
        "A conexão Workers AI não está configurada no servidor."
      );
    }

    const [worldData, history] = await Promise.all([
      loadWorldData(),
      getRecentHistory(env.DB, cid, turnNumber)
    ]);

    const systemPrompt = buildSystemPrompt(worldData, history);

    const result = await env.AI.run(AI_MODEL, {
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content:
            "Ação ou fala atual do jogador, no turno " +
            turnNumber +
            ":\n" +
            playerText
        }
      ],
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      temperature: 0.8
    });

    const text = extractAIText(result);

    if (!text) {
      console.error(
        "RESPOSTA INVÁLIDA DO WORKERS AI:",
        {
          model: AI_MODEL,
          result_keys: result && typeof result === "object"
            ? Object.keys(result)
            : [],
          choices_count: result?.choices?.length || 0,
          response_type: typeof result?.response
        }
      );

      throw new Error(
        "A IA não retornou um texto válido. Verifique o formato da resposta nos logs."
      );
    }

    if (text.length > MAX_MASTER_TEXT) {
      throw new Error(
        "A resposta do Mestre ultrapassou o limite permitido."
      );
    }

    return text;
  } catch (error) {
    const details = describeError(error);

    console.error(
      "ERRO DETALHADO NA GERAÇÃO DO MESTRE:",
      {
        turn_number: turnNumber,
        model: AI_MODEL,
        ...details
      }
    );

    throw new Error(
      "Falha na geração do Mestre: " + details.message
    );
  }
}

/*
 * Salva a resposta do Mestre de forma atômica.
 *
 * A inserção só acontece se ainda não existir
 * uma resposta do Mestre naquele turno.
 *
 * Isso reduz o risco de respostas duplicadas
 * quando duas requisições chegam próximas.
 */
async function insertMasterText(db, turnId, text) {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > MAX_MASTER_TEXT
  ) {
    throw new Error("Texto do Mestre inválido.");
  }

  const results = await db.batch([
    db.prepare(`
      INSERT INTO messages (
        turn_id,
        sequence_number,
        speaker,
        original_text
      )
      SELECT
        ?,
        COALESCE(
          (
            SELECT MAX(sequence_number) + 1
            FROM messages
            WHERE turn_id = ?
          ),
          1
        ),
        'master',
        ?
      WHERE NOT EXISTS (
        SELECT 1
        FROM messages
        WHERE turn_id = ?
          AND speaker = 'master'
      )
    `).bind(
      turnId,
      turnId,
      text.trim(),
      turnId
    ),

    db.prepare(`
      UPDATE turns
      SET
        status = 'completed',
        completed_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND EXISTS (
          SELECT 1
          FROM messages
          WHERE messages.turn_id = turns.id
            AND messages.speaker = 'master'
        )
    `).bind(turnId)
  ]);

  const inserted = results?.[0]?.meta?.changes || 0;

  return inserted > 0;
}

/*
 * Cria o turno e salva a fala do jogador.
 *
 * O D1 batch executa as operações em uma transação.
 * A mensagem do jogador só é confirmada junto com
 * a criação do turno.
 *
 * Não apaga nem modifica mensagens anteriores.
 */
async function createSavedTurn(db, cid, playerText) {
  const results = await db.batch([
    db.prepare(`
      INSERT INTO turns (
        campaign_id,
        turn_number,
        status
      )
      SELECT
        ?,
        COALESCE(MAX(turn_number), 0) + 1,
        'in_progress'
      FROM turns
      WHERE campaign_id = ?
      RETURNING id, turn_number
    `).bind(cid, cid),

    db.prepare(`
      INSERT INTO messages (
        turn_id,
        sequence_number,
        speaker,
        original_text
      )
      SELECT
        id,
        1,
        'player',
        ?
      FROM turns
      WHERE campaign_id = ?
        AND turn_number = (
          SELECT MAX(turn_number)
          FROM turns
          WHERE campaign_id = ?
        )
    `).bind(playerText, cid, cid)
  ]);

  const inserted = results?.[0]?.results?.[0];

  if (!inserted?.id || !inserted?.turn_number) {
    throw new Error(
      "Não foi possível registrar o novo turno."
    );
  }

  return {
    id: inserted.id,
    number: inserted.turn_number
  };
}

async function createTurn(request, env) {
  const body = await readJson(request);

  if (!body) {
    return response(
      { error: "Requisição inválida." },
      400
    );
  }

  if (
    typeof body.player_text !== "string" ||
    !body.player_text.trim() ||
    body.player_text.length > MAX_PLAYER_TEXT
  ) {
    return response(
      { error: "Texto do jogador inválido." },
      400
    );
  }

  const playerText = body.player_text.trim();

  const cid = await campaignId(env.DB);

  let inserted;

  try {
    inserted = await createSavedTurn(
      env.DB,
      cid,
      playerText
    );
  } catch (error) {
    console.error(
      "ERRO AO SALVAR TURNO:",
      error
    );

    return response(
      {
        error:
          "Não foi possível salvar sua ação. Nenhum turno foi confirmado."
      },
      503
    );
  }

  /*
   * A ação do jogador já está salva.
   * Se a IA falhar, não envie a mesma ação novamente.
   */
  try {
    const masterText = await generateMasterText(
      env,
      cid,
      inserted.number,
      playerText
    );

    const saved = await insertMasterText(
      env.DB,
      inserted.id,
      masterText
    );

    if (!saved) {
      throw new Error(
        "Já existe uma resposta registrada para este turno."
      );
    }

    return response({
      success: true,
      turn_number: inserted.number,
      master_text: masterText,
      ai: "generated"
    }, 201);

  } catch (error) {
    console.error(
      "FALHA NA GERAÇÃO DO MESTRE:",
      error
    );

    return response({
      success: false,
      saved: true,
      turn_number: inserted.number,
      ai: "unavailable",
      error:
        "Sua ação foi salva, mas o Mestre não conseguiu responder. Não envie a mesma ação novamente."
    }, 503);
  }
}

/*
 * Permite salvar manualmente uma resposta do Mestre
 * para um turno existente.
 */
async function saveMaster(request, env, number) {
  const body = await readJson(request);

  if (!body) {
    return response(
      { error: "Requisição inválida." },
      400
    );
  }

  if (
    typeof body.text !== "string" ||
    !body.text.trim() ||
    body.text.length > MAX_MASTER_TEXT
  ) {
    return response(
      { error: "Resposta inválida." },
      400
    );
  }

  const cid = await campaignId(env.DB);

  const turn = await env.DB.prepare(`
    SELECT id, status
    FROM turns
    WHERE campaign_id = ?
      AND turn_number = ?
    LIMIT 1
  `).bind(cid, number).first();

  if (!turn) {
    return response(
      { error: "Turno não encontrado." },
      404
    );
  }

  try {
    const saved = await insertMasterText(
      env.DB,
      turn.id,
      body.text.trim()
    );

    if (!saved) {
      return response(
        {
          error:
            "Este turno já possui uma resposta do Mestre."
        },
        409
      );
    }

    return response({
      success: true,
      turn_number: number
    });

  } catch (error) {
    console.error(
      "ERRO AO SALVAR RESPOSTA DO MESTRE:",
      error
    );

    return response(
      { error: "Não foi possível salvar a resposta." },
      500
    );
  }
}

/*
 * Recupera um turno específico e todas as suas mensagens.
 */
async function getTurn(env, number) {
  const cid = await campaignId(env.DB);

  const turn = await env.DB.prepare(`
    SELECT *
    FROM turns
    WHERE campaign_id = ?
      AND turn_number = ?
    LIMIT 1
  `).bind(cid, number).first();

  if (!turn) {
    return response(
      { error: "Turno não encontrado." },
      404
    );
  }

  const messages = await env.DB.prepare(`
    SELECT *
    FROM messages
    WHERE turn_id = ?
    ORDER BY sequence_number ASC
  `).bind(turn.id).all();

  return response({
    turn,
    messages: messages.results || []
  });
}

/*
 * Recupera mensagens de um intervalo de turnos.
 *
 * O intervalo máximo continua sendo de 1.000 turnos,
 * permitindo que o site carregue o histórico em blocos.
 */
async function getMessages(url, env) {
  const fromValue = Number(
    url.searchParams.get("from")
  );

  const toValue = Number(
    url.searchParams.get("to")
  );

  const from = Number.isSafeInteger(fromValue) && fromValue > 0
    ? fromValue
    : 1;

  const to = Number.isSafeInteger(toValue) && toValue >= from
    ? toValue
    : from;

  if (
    !Number.isSafeInteger(from) ||
    !Number.isSafeInteger(to) ||
    to - from > 999
  ) {
    return response(
      { error: "Intervalo inválido." },
      400
    );
  }

  const cid = await campaignId(env.DB);

  const result = await env.DB.prepare(`
    SELECT
      turns.turn_number,
      turns.location,
      turns.chapter,
      messages.sequence_number,
      messages.speaker,
      messages.original_text,
      messages.created_at
    FROM messages
    INNER JOIN turns
      ON turns.id = messages.turn_id
    WHERE turns.campaign_id = ?
      AND turns.turn_number BETWEEN ? AND ?
    ORDER BY
      turns.turn_number ASC,
      messages.sequence_number ASC
    LIMIT 5000
  `).bind(
    cid,
    from,
    to
  ).all();

  return response({
    from,
    to,
    messages: result.results || []
  });
}

/*
 * Lista os turnos mais recentes.
 */
async function getTurns(url, env) {
  const cid = await campaignId(env.DB);

  const requestedLimit = Number(
    url.searchParams.get("limit")
  );

  const limit = Number.isSafeInteger(requestedLimit)
    ? Math.min(200, Math.max(1, requestedLimit))
    : 50;

  const result = await env.DB.prepare(`
    SELECT *
    FROM turns
    WHERE campaign_id = ?
    ORDER BY turn_number DESC
    LIMIT ?
  `).bind(cid, limit).all();

  return response({
    turns: result.results || []
  });
}

function validTurnNumber(value) {
  const number = Number(value);

  return (
    Number.isSafeInteger(number) &&
    number > 0
  )
    ? number
    : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = request.headers.get("Origin");

    /*
     * Tratamento de CORS.
     */
    if (request.method === "OPTIONS") {
      if (origin !== ORIGIN) {
        return new Response(null, {
          status: 403
        });
      }

      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ORIGIN,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (origin && origin !== ORIGIN) {
      return response(
        { error: "Origem não autorizada." },
        403
      );
    }

    try {
      /*
       * Login não exige sessão anterior.
       */
      if (
        path === "/api/login" &&
        request.method === "POST"
      ) {
        return await login(request, env);
      }

      if (!path.startsWith("/api/")) {
        return response(
          { error: "Rota não encontrada." },
          404
        );
      }

      if (!env.DB) {
        return response(
          { error: "Banco não configurado." },
          503
        );
      }

      /*
       * Todas as demais rotas exigem autenticação.
       */
      if (!(await authorized(request, env))) {
        return response(
          { error: "Acesso não autorizado." },
          401
        );
      }

      /*
       * Status da campanha.
       */
      if (
        path === "/api/status" &&
        request.method === "GET"
      ) {
        const cid = await campaignId(env.DB);

        const count = await env.DB.prepare(`
          SELECT COUNT(*) AS total
          FROM turns
          WHERE campaign_id = ?
        `).bind(cid).first();

        return response({
          online: true,
          campaign: CAMPAIGN,
          total_turns: count?.total || 0,
          ai: env.AI && typeof env.AI.run === "function"
            ? "connected"
            : "not_configured",
          model: AI_MODEL
        });
      }

      /*
       * Teste isolado da IA.
       * Não cria turno, não salva mensagem e não altera a campanha.
       */
      if (
        path === "/api/ai-test" &&
        request.method === "POST"
      ) {
        return await testAI(env);
      }

      /*
       * Criação de turno.
       */
      if (
        path === "/api/turn" &&
        request.method === "POST"
      ) {
        return await createTurn(request, env);
      }

      /*
       * Recuperação de mensagens.
       */
      if (
        path === "/api/messages" &&
        request.method === "GET"
      ) {
        return await getMessages(url, env);
      }

      /*
       * Listagem de turnos.
       */
      if (
        path === "/api/turns" &&
        request.method === "GET"
      ) {
        return await getTurns(url, env);
      }

      /*
       * Salvamento manual da resposta do Mestre.
       */
      const masterRoute = path.match(
        /^\/api\/turn\/(\d+)\/master$/
      );

      if (
        masterRoute &&
        request.method === "POST"
      ) {
        const number = validTurnNumber(masterRoute[1]);

        if (!number) {
          return response(
            { error: "Número de turno inválido." },
            400
          );
        }

        return await saveMaster(
          request,
          env,
          number
        );
      }

      /*
       * Recuperação de um turno específico.
       */
      const turnRoute = path.match(
        /^\/api\/turn\/(\d+)$/
      );

      if (
        turnRoute &&
        request.method === "GET"
      ) {
        const number = validTurnNumber(turnRoute[1]);

        if (!number) {
          return response(
            { error: "Número de turno inválido." },
            400
          );
        }

        return await getTurn(env, number);
      }

      return response(
        { error: "Rota não encontrada." },
        404
      );

    } catch (error) {
      console.error(
        "ERRO INTERNO DO WORKER:",
        error?.stack || error
      );

      return response(
        { error: "Erro interno do servidor." },
        500
      );
    }
  }
};
