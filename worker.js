const ORIGIN = "https://diablogremort.github.io";
const CAMPAIGN = "Imperiosos em Guerra";
const SESSION_DURATION = 12 * 60 * 60;

const enc = new TextEncoder();
const dec = new TextDecoder();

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
  if (!header.startsWith("Bearer ")) return false;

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

async function createTurn(request, env) {
  const body = await request.json();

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

  return response({
    success: true,
    turn_number: next.number
  }, 201);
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

  const last = await env.DB.prepare(`
    SELECT COALESCE(MAX(sequence_number), 0) + 1 AS number
    FROM messages WHERE turn_id = ?
  `).bind(turn.id).first();

  await env.DB.prepare(`
    INSERT INTO messages
    (turn_id, sequence_number, speaker, original_text)
    VALUES (?, ?, 'master', ?)
  `).bind(turn.id, last.number, body.text).run();

  await env.DB.prepare(`
    UPDATE turns
    SET status = 'completed', completed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(turn.id).run();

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

  if (!Number.isSafeInteger(from) ||
      !Number.isSafeInteger(to) ||
      to - from > 999) {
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
          ai: "not_connected"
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
