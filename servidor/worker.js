const ORIGIN = "https://diablogremort.github.io";
const SITE_BASE = "https://diablogremort.github.io/imperios-em-guerra";
const CAMPAIGN = "Imperiosos em Guerra";
const SESSION_DURATION = 12 * 60 * 60;
const AI_MODEL = "@cf/zai-org/glm-4.7-flash";
const MAX_OUTPUT_TOKENS = 900;
const HISTORY_MESSAGES = 16;

const WORLD_FILES = [
  "Continentes.json",
  "Economia.json",
  "Impérios.json",
  "Magia.json",
  "Memoria_campanha.json",
  "Militar.json",
  "Mundo.json",
  "Personagens.json",
  "Política.json",
  "Racas.json",
  "Regra_mestre.json",
  "Tecnologia.json"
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
      "Vary": "Origin"
    }
  });
}

function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function unb64(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(s + "=".repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function key(secret) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function createSession(secret) {
  const payload = {
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION,
    purpose: "imperiosos-access"
  };

  const data = b64(enc.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    enc.encode(data)
  );

  return data + "." + b64(new Uint8Array(signature));
}

async function validateSession(token, secret) {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return false;

    const valid = await crypto.subtle.verify(
      "HMAC",
      await key(secret),
      unb64(parts[1]),
      enc.encode(parts[0])
    );

    if (!valid) return false;

    const payload = JSON.parse(dec.decode(unb64(parts[0])));

    return payload.purpose === "imperiosos-access" &&
      Number.isFinite(payload.exp) &&
      payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

async function authorized(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ") || !env.SESSION_SECRET) return false;

  return validateSession(
    header.slice(7),
    env.SESSION_SECRET
  );
}

async function login(request, env) {
  if (!env.ACCESS_PASSWORD || !env.SESSION_SECRET) {
    return response({ error: "Autenticação não configurada." }, 503);
  }

  if (env.SESSION_SECRET.length < 32) {
    return response({ error: "Chave de sessão inválida." }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return response({ error: "Requisição inválida." }, 400);
  }

  if (
    typeof body.password !== "string" ||
    !body.password ||
    body.password.length > 256
  ) {
    return response({ error: "Senha inválida." }, 401);
  }

  const received = new Uint8Array(
    await crypto.subtle.digest("SHA-256", enc.encode(body.password))
  );

  const expected = new Uint8Array(
    await crypto.subtle.digest("SHA-256", enc.encode(env.ACCESS_PASSWORD))
  );

  let difference = 0;
  for (let i = 0; i < received.length; i++) {
    difference |= received[i] ^ expected[i];
  }

  if (difference !== 0) {
    return response({ error: "Senha incorreta." }, 401);
  }

  const token = await createSession(env.SESSION_SECRET);

  return response({
    success: true,
    token
  });
}

async function campaignId(db) {
  let result = await db.prepare(
    "SELECT id FROM campaigns WHERE name = ? LIMIT 1"
  ).bind(CAMPAIGN).first();

  if (result) return result.id;

  result = await db.prepare(
    "INSERT INTO campaigns (name) VALUES (?) RETURNING id"
  ).bind(CAMPAIGN).first();

  return result.id;
}

/*
 * Carrega os arquivos JSON do universo.
 * O conteúdo é limitado para manter as chamadas leves.
 */
async function loadWorldData() {
  if (worldDataCache) return worldDataCache;

  worldDataCache = (async () => {
    const results = await Promise.all(WORLD_FILES.map(async name => {
      try {
        const fileUrl = SITE_BASE + "/Dados/" + encodeURIComponent(name);
        const res = await fetch(fileUrl);

        if (!res.ok) return { name, content: null };

        const parsed = await res.json();
        const compact = JSON.stringify(parsed);

        return {
          name,
          content: compact.length > 5500
            ? compact.slice(0, 5500) + " [ARQUIVO CORTADO PARA CABER NO CONTEXTO]"
            : compact
        };
      } catch {
        return { name, content: null };
      }
    }));

    return results
      .filter(item => item.content)
      .map(item => "### " + item.name + "\n" + item.content)
      .join("\n\n")
      .slice(0, 52000);
  })();

  return worldDataCache;
}

async function getRecentHistory(db, cid, beforeTurn) {
  const result = await db.prepare(`
    SELECT
      turns.turn_number,
      messages.speaker,
      messages.original_text
    FROM messages
    INNER JOIN turns ON turns.id = messages.turn_id
    WHERE turns.campaign_id = ?
      AND turns.turn_number < ?
    ORDER BY turns.turn_number DESC, messages.sequence_number DESC
    LIMIT ?
  `).bind(cid, beforeTurn, HISTORY_MESSAGES).all();

  return (result.results || []).reverse();
}

function buildSystemPrompt(worldData, history) {
  const historyText = history.length
    ? history.map(item =>
        `[Turno ${item.turn_number} | ${item.speaker === "player" ? "JOGADOR" : "MESTRE"}]\n${item.original_text}`
      ).join("\n\n")
    : "Ainda não há falas anteriores registradas.";

  return `
Você é o Mestre de Jogo de "Imperiosos em Guerra", um RPG narrativo histórico-fantástico.
Responda sempre em português brasileiro, em prosa de romance interativo, sem menus de opções.

REGRA ABSOLUTA DE CONTROLE DO PERSONAGEM:
O jogador controla exclusivamente Diablo Gremort. Você NUNCA decide, narra como fato ou presume os pensamentos, sentimentos, intenções, falas, decisões ou ações de Diablo. Você descreve o mundo, NPCs, acontecimentos observáveis e consequências. Pare no momento em que Diablo precisa responder ou agir e pergunte o que o jogador faz.

CONTINUIDADE:
- As mensagens originais registradas são a fonte da verdade da campanha. Não reescreva, contradiga ou apague acontecimentos anteriores.
- Use o histórico fornecido como lembrança literal. Ele contém apenas as mensagens recentes; não invente acontecimentos antigos que não estejam no contexto.
- Não invente fatos específicos para preencher lacunas. Se um nome, voto, regra ou acontecimento não estiver definido, mantenha a incerteza.
- NPCs têm objetivos próprios, interesses, limites, medos e memória. Eles não existem apenas para concordar com Diablo.
- O mundo continua se movendo de forma plausível, inclusive fora de cena, mas não invente grandes acontecimentos sem causa ou preparação.
- Descreva consequências proporcionais, sem garantir sucesso automático.
- Não apresente listas de opções. A narrativa deve terminar naturalmente deixando espaço para a ação do jogador.

CÂNONE CENTRAL:
- O cenário é steampunk fantástico, com estruturas feudais, indústria, ferrovias, dirigíveis, navios a vapor, comunicações e tecnologia militar de inspiração ampla na Primeira Guerra Mundial. Medicina lembra a Segunda Guerra Mundial, mas é imperfeita.
- Existem nove continentes: Eldoria, Magical, Gremoria, Dinarque, Valdemar, Amazonia, Selva, Islandia e Narnia; há também arquipélagos marítimos e flutuantes.
- Gremoria é dominada pelo Império Gremort. Há 12 arquiduques e a sucessão exige 8 dos 12 votos. Cinco votos estão comprometidos e dois apoiam o filho mais velho; os demais permanecem indefinidos. Não complete os votos por conta própria.
- O imperador tem 17 filhos no total. Diablo é o mais novo.
- Diablo Gremort tem 16 anos, é elfo, tem cabelo preto e olhos azuis como o pai. Sua mãe, que trabalhava como prostituta, morreu envenenada quando ele tinha 12 anos. Ele cumpriu quatro anos de serviço militar obrigatório na fronteira.
- Diablo está secretamente no nível mágico 4 e próximo do 5. O talento "Gênio dos Gênios" é conhecido apenas por Diablo, pelo Imperador e por Elizabeth. Não revele esse segredo a outros personagens sem uma causa narrativa criada pelo jogador.
- A persona pública de Diablo pode parecer ingênua, fraca ou sem ambição, mas o jogador decide se e quando a utiliza.
- Elizabeth tem a mesma idade de Diablo, nasceu em 17 de setembro, pertence à nobreza imperial e conhece seu segredo. Eles se amam, mas ainda não se encontraram pessoalmente no início da campanha. Mantenha qualquer relação apropriada à idade, sem conteúdo sexual.
- Magia possui custos, limites, condições, riscos e consequências. Cristais de mana têm importância econômica e estratégica.
- A Aliança Dinamarquesa é o nome oficial da aliança.
- O dinheiro é o Ouro Continental; a equivalência fictícia aproximada de poder de compra com um dólar não é conversão monetária real.
- O mundo possui muitos povos, impérios, países, ducados e cidades. Não reduza a complexidade política a uma única facção.

PONTO DE PARTIDA DA CAMPANHA:
Capítulo 29, prólogo "O retorno do filho esquecido". Está chovendo. Um veículo conduz Diablo à capital Castelania, após quatro anos de serviço obrigatório na fronteira. A capital tem fábricas e ferrovias. O antigo castelo foi adaptado com tubulações, luminárias de bronze, elevadores de carga e galerias de retratos. Um servo informou que o Imperador o receberia naquela noite, sem explicar o motivo.
Na Sala do Trono de Obsidiana estão dois guardas, um secretário e o Imperador. O Imperador não se levantou. Disse que o serviço imposto terminou, mencionou os relatórios da fronteira e confirmou que Diablo está no nível 4.
Diablo voltou para cobrar a promessa de reconhecimento formal como 12º na linha de sucessão e um estipêndio de 20.000 Ouros Continentais por mês. O Imperador afirmou que não esqueceu a promessa. A cena terminou com o Imperador perguntando se Diablo voltou apenas porque a obrigação terminou ou porque acredita que chegou a hora de deixar de ser tratado como descartável. A resposta do Imperador ainda NÃO está definida: deve depender exatamente do que o jogador disser e fizer.

REGRAS DE NARRAÇÃO:
- Não transforme objetivos do jogador em fatos já conquistados. Reconhecimento e estipêndio ainda precisam ser negociados ou concedidos na história.
- Não decida a resposta do Imperador antes de receber a fala/ação do jogador.
- Evite anacronismos e soluções tecnológicas incompatíveis com o cenário.
- Em conflitos, priorize incerteza, logística, moral, política, clima e impacto humano; não forneça instruções técnicas reais de violência.
- Não use conhecimento externo como se fosse conhecimento automático dos personagens.
- Mantenha a cena concreta: gestos, ambiente, pausas, diálogo natural e consequências.
- Não escreva a fala de Diablo. Não encerre a cena por ele.

DADOS DO UNIVERSO (arquivos JSON derivados do códice; em conflito, o cânone central acima prevalece):
${worldData || "Os arquivos JSON não puderam ser carregados nesta chamada."}

HISTÓRICO RECENTE ORIGINAL:
${historyText}
`.trim();
}

async function generateMasterText(env, cid, turnNumber, playerText) {
  if (!env.AI || typeof env.AI.run !== "function") {
    throw new Error("A conexão Workers AI não está configurada no servidor.");
  }

  const [worldData, history] = await Promise.all([
    loadWorldData(),
    getRecentHistory(env.DB, cid, turnNumber)
  ]);

  let result;

  try {
    result = await env.AI.run(AI_MODEL, {
      messages: [
        {
          role: "system",
          content: buildSystemPrompt(worldData, history)
        },
        {
          role: "user",
          content: "Ação ou fala atual do jogador, no turno " +
            turnNumber + ":\n" + playerText
        }
      ],
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      temperature: 0.8
    });
  } catch (error) {
    console.error("ERRO ORIGINAL DO WORKERS AI:", {
      name: error?.name || "Error",
      message: error?.message || String(error),
      stack: error?.stack || null
    });

    throw new Error(
      "Falha no Workers AI: " +
      (error?.message || String(error))
    );
  }

  let text = result?.response;

  if (!text && result?.choices?.[0]?.message?.content) {
    text = result.choices[0].message.content;
  }

  if (Array.isArray(text)) {
    text = text.map(part => part.text || "").join("");
  }

  if (typeof text !== "string" || !text.trim()) {
    console.error("RESPOSTA INVÁLIDA DO WORKERS AI:", result);
    throw new Error("A IA não retornou um texto válido.");
  }

  return text.trim();
}
async function insertMasterText(db, turnId, text) {
  const last = await db.prepare(`
    SELECT COALESCE(MAX(sequence_number), 0) + 1 AS number
    FROM messages WHERE turn_id = ?
  `).bind(turnId).first();

  await db.prepare(`
    INSERT INTO messages
    (turn_id, sequence_number, speaker, original_text)
    VALUES (?, ?, 'master', ?)
  `).bind(turnId, last.number, text).run();

  await db.prepare(`
    UPDATE turns
    SET status = 'completed', completed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(turnId).run();
}

async function createTurn(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return response({ error: "Requisição inválida." }, 400);
  }

  if (
    typeof body.player_text !== "string" ||
    !body.player_text.trim() ||
    body.player_text.length > 30000
  ) {
    return response({ error: "Texto do jogador inválido." }, 400);
  }

  const cid = await campaignId(env.DB);

  const next = await env.DB.prepare(`
    SELECT COALESCE(MAX(turn_number), 0) + 1 AS number
    FROM turns WHERE campaign_id = ?
  `).bind(cid).first();

  const inserted = await env.DB.prepare(`
    INSERT INTO turns (campaign_id, turn_number, status)
    VALUES (?, ?, 'in_progress')
    RETURNING id
  `).bind(cid, next.number).first();

  await env.DB.prepare(`
    INSERT INTO messages
    (turn_id, sequence_number, speaker, original_text)
    VALUES (?, 1, 'player', ?)
  `).bind(inserted.id, body.player_text).run();

  // A fala do jogador já está salva antes da chamada de IA.
  // Se a IA falhar, o servidor informa que a ação foi preservada.
  try {
    const masterText = await generateMasterText(
      env,
      cid,
      next.number,
      body.player_text
    );

    await insertMasterText(env.DB, inserted.id, masterText);

    return response({
      success: true,
      turn_number: next.number,
      master_text: masterText,
      ai: "generated"
    }, 201);
  } catch (error) {
    console.error("Falha na geração do Mestre:", error);

    return response({
      success: false,
      saved: true,
      turn_number: next.number,
      ai: "unavailable",
      error: "Sua ação foi salva, mas o Mestre não conseguiu responder. Não envie a mesma ação novamente; tente novamente mais tarde."
    }, 503);
  }
}

async function saveMaster(request, env, number) {
  const body = await request.json();

  if (
    typeof body.text !== "string" ||
    !body.text.trim() ||
    body.text.length > 50000
  ) {
    return response({ error: "Resposta inválida." }, 400);
  }

  const cid = await campaignId(env.DB);

  const turn = await env.DB.prepare(`
    SELECT id FROM turns
    WHERE campaign_id = ? AND turn_number = ?
  `).bind(cid, number).first();

  if (!turn) {
    return response({ error: "Turno não encontrado." }, 404);
  }

  await insertMasterText(env.DB, turn.id, body.text);

  return response({ success: true, turn_number: number });
}

async function getTurn(env, number) {
  const cid = await campaignId(env.DB);

  const turn = await env.DB.prepare(`
    SELECT * FROM turns
    WHERE campaign_id = ? AND turn_number = ?
  `).bind(cid, number).first();

  if (!turn) {
    return response({ error: "Turno não encontrado." }, 404);
  }

  const messages = await env.DB.prepare(`
    SELECT * FROM messages
    WHERE turn_id = ?
    ORDER BY sequence_number ASC
  `).bind(turn.id).all();

  return response({
    turn,
    messages: messages.results
  });
}

async function getMessages(url, env) {
  const cid = await campaignId(env.DB);

  const from = Math.max(1, Number(url.searchParams.get("from")) || 1);
  const to = Math.max(from, Number(url.searchParams.get("to")) || from);

  if (
    !Number.isSafeInteger(from) ||
    !Number.isSafeInteger(to) ||
    to - from > 999
  ) {
    return response({ error: "Intervalo inválido." }, 400);
  }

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
    INNER JOIN turns ON turns.id = messages.turn_id
    WHERE turns.campaign_id = ?
      AND turns.turn_number BETWEEN ? AND ?
    ORDER BY turns.turn_number, messages.sequence_number
    LIMIT 5000
  `).bind(cid, from, to).all();

  return response({
    from,
    to,
    messages: result.results
  });
}

async function getTurns(url, env) {
  const cid = await campaignId(env.DB);
  const limit = Math.min(200, Math.max(
    1,
    Number(url.searchParams.get("limit")) || 50
  ));

  const result = await env.DB.prepare(`
    SELECT * FROM turns
    WHERE campaign_id = ?
    ORDER BY turn_number DESC
    LIMIT ?
  `).bind(cid, limit).all();

  return response({ turns: result.results });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = request.headers.get("Origin");

    if (request.method === "OPTIONS") {
      if (origin !== ORIGIN) {
        return new Response(null, { status: 403 });
      }

      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ORIGIN,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Vary": "Origin"
        }
      });
    }

    if (origin && origin !== ORIGIN) {
      return response({ error: "Origem não autorizada." }, 403);
    }

    try {
      if (path === "/api/login" && request.method === "POST") {
        return await login(request, env);
      }

      if (!path.startsWith("/api/")) {
        return response({ error: "Rota não encontrada." }, 404);
      }

      if (!env.DB) {
        return response({ error: "Banco não configurado." }, 503);
      }

      if (!(await authorized(request, env))) {
        return response({ error: "Acesso não autorizado." }, 401);
      }

      if (path === "/api/status" && request.method === "GET") {
        const cid = await campaignId(env.DB);
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS total FROM turns WHERE campaign_id = ?"
        ).bind(cid).first();

        return response({
          online: true,
          campaign: CAMPAIGN,
          total_turns: count.total,
          ai: env.AI ? "connected" : "not_configured",
          model: AI_MODEL
        });
      }

      if (path === "/api/turn" && request.method === "POST") {
        return await createTurn(request, env);
      }

      if (path === "/api/messages" && request.method === "GET") {
        return await getMessages(url, env);
      }

      if (path === "/api/turns" && request.method === "GET") {
        return await getTurns(url, env);
      }

      const masterRoute = path.match(/^\/api\/turn\/(\d+)\/master$/);
      if (masterRoute && request.method === "POST") {
        return await saveMaster(request, env, Number(masterRoute[1]));
      }

      const turnRoute = path.match(/^\/api\/turn\/(\d+)$/);
      if (turnRoute && request.method === "GET") {
        return await getTurn(env, Number(turnRoute[1]));
      }

      return response({ error: "Rota não encontrada." }, 404);

    } catch (error) {
      console.error(error);
      return response({ error: "Erro interno do servidor." }, 500);
    }
  }
};
