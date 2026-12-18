/**
 * IMPERIOSOS EM GUERRA
 * Servidor principal da campanha.
 *
 * Banco: Cloudflare D1
 * Autorização: token secreto configurado no servidor.
 *
 * IMPORTANTE:
 * Este servidor ainda não possui conexão com IA.
 */

const CAMPANHA = "Imperiosos em Guerra";

const ORIGEM_PERMITIDA =
    "https://diablogremort.github.io";

const CABECALHOS = {
    "Content-Type": "application/json; charset=utf-8"
};

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const origem = request.headers.get("Origin");

        const cors = {
            "Access-Control-Allow-Origin":
                origem === ORIGEM_PERMITIDA
                    ? ORIGEM_PERMITIDA
                    : ORIGEM_PERMITIDA,
            "Access-Control-Allow-Methods":
                "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":
                "Content-Type, Authorization",
            "Vary": "Origin"
        };

        if (request.method === "OPTIONS") {
            return new Response(null, {
                status: 204,
                headers: cors
            });
        }

        try {
            if (!env.DB) {
                return resposta({
                    erro: "Banco de dados não configurado."
                }, 500, cors);
            }

            if (!env.ACCESS_TOKEN) {
                return resposta({
                    erro: "Token de acesso não configurado."
                }, 500, cors);
            }

            if (!autorizado(request, env)) {
                return resposta({
                    erro: "Acesso não autorizado."
                }, 401, cors);
            }

            // -------------------------------------------------
            // STATUS DO SERVIDOR
            // GET /api/status
            // -------------------------------------------------

            if (
                request.method === "GET" &&
                url.pathname === "/api/status"
            ) {
                return resposta({
                    funcionando: true,
                    campanha: CAMPANHA,
                    banco: "conectado",
                    inteligencia_artificial: "não conectada",
                    memoria_permanente: "estrutura preparada"
                }, 200, cors);
            }

            // -------------------------------------------------
            // CRIAR UM NOVO TURNO
            // POST /api/turn
            //
            // Corpo:
            // { "player_text": "Ação de Diablo" }
            // -------------------------------------------------

            if (
                request.method === "POST" &&
                url.pathname === "/api/turn"
            ) {
                const corpo = await lerJSON(request);

                if (
                    !corpo ||
                    typeof corpo.player_text !== "string" ||
                    !corpo.player_text.trim()
                ) {
                    return resposta({
                        erro: "A mensagem do jogador está vazia."
                    }, 400, cors);
                }

                if (corpo.player_text.length > 100000) {
                    return resposta({
                        erro: "Mensagem muito grande."
                    }, 413, cors);
                }

                const campaignId =
                    await obterCampanha(env.DB);

                const proximoTurno =
                    await obterProximoTurno(
                        env.DB,
                        campaignId
                    );

                const insercao = await env.DB.prepare(`
                    INSERT INTO turns (
                        campaign_id,
                        turn_number,
                        location,
                        chapter,
                        status
                    )
                    VALUES (?, ?, ?, ?, 'in_progress')
                    RETURNING id
                `).bind(
                    campaignId,
                    proximoTurno,
                    textoSeguro(corpo.location),
                    textoSeguro(corpo.chapter)
                ).first();

                if (!insercao) {
                    throw new Error(
                        "Não foi possível criar o turno."
                    );
                }

                await env.DB.prepare(`
                    INSERT INTO messages (
                        turn_id,
                        sequence_number,
                        speaker,
                        original_text
                    )
                    VALUES (?, 1, 'player', ?)
                `).bind(
                    insercao.id,
                    corpo.player_text
                ).run();

                return resposta({
                    sucesso: true,
                    turno: proximoTurno,
                    mensagem: "Ação original registrada.",
                    resposta_do_mestre: null,
                    observacao:
                        "A inteligência artificial ainda não está conectada."
                }, 201, cors);
            }

            // -------------------------------------------------
            // REGISTRAR RESPOSTA DO MESTRE
            // POST /api/turn/NUMERO/master
            //
            // Corpo:
            // { "text": "Resposta narrativa do Mestre" }
            // -------------------------------------------------

            const rotaMestre =
                url.pathname.match(
                    /^\/api\/turn\/(\d+)\/master$/
                );

            if (
                request.method === "POST" &&
                rotaMestre
            ) {
                const numero = Number(rotaMestre[1]);
                const corpo = await lerJSON(request);

                if (
                    !corpo ||
                    typeof corpo.text !== "string" ||
                    !corpo.text.trim()
                ) {
                    return resposta({
                        erro: "A resposta do Mestre está vazia."
                    }, 400, cors);
                }

                if (corpo.text.length > 200000) {
                    return resposta({
                        erro: "Resposta muito grande."
                    }, 413, cors);
                }

                const campaignId =
                    await obterCampanha(env.DB);

                const turno = await env.DB.prepare(`
                    SELECT id
                    FROM turns
                    WHERE campaign_id = ?
                    AND turn_number = ?
                `).bind(
                    campaignId,
                    numero
                ).first();

                if (!turno) {
                    return resposta({
                        erro: "Turno não encontrado."
                    }, 404, cors);
                }

                const ultimaMensagem =
                    await env.DB.prepare(`
                        SELECT COALESCE(
                            MAX(sequence_number), 0
                        ) AS ultima
                        FROM messages
                        WHERE turn_id = ?
                    `).bind(turno.id).first();

                const sequencia =
                    Number(ultimaMensagem.ultima) + 1;

                await env.DB.prepare(`
                    INSERT INTO messages (
                        turn_id,
                        sequence_number,
                        speaker,
                        original_text
                    )
                    VALUES (?, ?, 'master', ?)
                `).bind(
                    turno.id,
                    sequencia,
                    corpo.text
                ).run();

                await env.DB.prepare(`
                    UPDATE turns
                    SET status = 'completed',
                        completed_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                `).bind(turno.id).run();

                return resposta({
                    sucesso: true,
                    turno: numero,
                    mensagem: "Resposta original do Mestre registrada."
                }, 201, cors);
            }

            // -------------------------------------------------
            // CONSULTAR UM TURNO ESPECÍFICO
            // GET /api/turn/1000
            // -------------------------------------------------

            const rotaTurno =
                url.pathname.match(
                    /^\/api\/turn\/(\d+)$/
                );

            if (
                request.method === "GET" &&
                rotaTurno
            ) {
                const numero = Number(rotaTurno[1]);

                const campaignId =
                    await obterCampanha(env.DB);

                const turno = await env.DB.prepare(`
                    SELECT *
                    FROM turns
                    WHERE campaign_id = ?
                    AND turn_number = ?
                `).bind(
                    campaignId,
                    numero
                ).first();

                if (!turno) {
                    return resposta({
                        erro: "Turno não encontrado."
                    }, 404, cors);
                }

                const mensagens = await env.DB.prepare(`
                    SELECT
                        sequence_number,
                        speaker,
                        original_text,
                        created_at
                    FROM messages
                    WHERE turn_id = ?
                    ORDER BY sequence_number ASC
                `).bind(turno.id).all();

                return resposta({
                    turno: turno.turn_number,
                    local: turno.location,
                    capitulo: turno.chapter,
                    status: turno.status,
                    mensagens: mensagens.results
                }, 200, cors);
            }

            // -------------------------------------------------
            // PESQUISAR INTERVALO DO HISTÓRICO ORIGINAL
            // GET /api/messages?from=1&to=100
            // -------------------------------------------------

            if (
                request.method === "GET" &&
                url.pathname === "/api/messages"
            ) {
                const inicio =
                    Number(url.searchParams.get("from") || 1);

                const fim =
                    Number(url.searchParams.get("to") || inicio);

                if (
                    !Number.isSafeInteger(inicio) ||
                    !Number.isSafeInteger(fim) ||
                    inicio < 1 ||
                    fim < inicio ||
                    fim - inicio > 999
                ) {
                    return resposta({
                        erro:
                            "Intervalo inválido. Consulte no máximo 1000 turnos por pesquisa."
                    }, 400, cors);
                }

                const campaignId =
                    await obterCampanha(env.DB);

                const resultado = await env.DB.prepare(`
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
                        ON messages.turn_id = turns.id
                    WHERE turns.campaign_id = ?
                    AND turns.turn_number BETWEEN ? AND ?
                    ORDER BY
                        turns.turn_number ASC,
                        messages.sequence_number ASC
                    LIMIT 5000
                `).bind(
                    campaignId,
                    inicio,
                    fim
                ).all();

                return resposta({
                    inicio,
                    fim,
                    total: resultado.results.length,
                    mensagens: resultado.results
                }, 200, cors);
            }

            // -------------------------------------------------
            // LISTAR TURNOS RECENTES
            // GET /api/turns?limit=50
            // -------------------------------------------------

            if (
                request.method === "GET" &&
                url.pathname === "/api/turns"
            ) {
                const limiteSolicitado =
                    Number(url.searchParams.get("limit") || 50);

                const limite =
                    Number.isFinite(limiteSolicitado)
                        ? Math.min(
                            100,
                            Math.max(1, Math.floor(limiteSolicitado))
                        )
                        : 50;

                const campaignId =
                    await obterCampanha(env.DB);

                const resultado = await env.DB.prepare(`
                    SELECT
                        turn_number,
                        started_at,
                        completed_at,
                        location,
                        chapter,
                        status
                    FROM turns
                    WHERE campaign_id = ?
                    ORDER BY turn_number DESC
                    LIMIT ?
                `).bind(
                    campaignId,
                    limite
                ).all();

                return resposta({
                    turnos: resultado.results
                }, 200, cors);
            }

            return resposta({
                erro: "Rota não encontrada."
            }, 404, cors);

        } catch (erro) {
            console.error("Erro no servidor:", erro);

            return resposta({
                erro: "Erro interno do servidor."
            }, 500, cors);
        }
    }
};

// =====================================================
// FUNÇÕES AUXILIARES
// =====================================================

function resposta(dados, status, cors = {}) {
    return new Response(
        JSON.stringify(dados),
        {
            status,
            headers: {
                ...CABECALHOS,
                ...cors
            }
        }
    );
}

function autorizado(request, env) {
    const cabecalho =
        request.headers.get("Authorization") || "";

    const esperado = "Bearer " + env.ACCESS_TOKEN;

    return cabecalho === esperado;
}

async function lerJSON(request) {
    try {
        return await request.json();
    } catch {
        return null;
    }
}

function textoSeguro(valor) {
    if (typeof valor !== "string") {
        return null;
    }

    return valor.trim().slice(0, 500);
}

async function obterCampanha(db) {
    let campanha = await db.prepare(`
        SELECT id
        FROM campaigns
        WHERE name = ?
        LIMIT 1
    `).bind(CAMPANHA).first();

    if (campanha) {
        return campanha.id;
    }

    campanha = await db.prepare(`
        INSERT INTO campaigns (name)
        VALUES (?)
        RETURNING id
    `).bind(CAMPANHA).first();

    if (!campanha) {
        throw new Error(
            "Não foi possível inicializar a campanha."
        );
    }

    return campanha.id;
}

async function obterProximoTurno(db, campaignId) {
    const resultado = await db.prepare(`
        SELECT COALESCE(
            MAX(turn_number), 0
        ) + 1 AS proximo
        FROM turns
        WHERE campaign_id = ?
    `).bind(campaignId).first();

    return Number(resultado.proximo);
}
