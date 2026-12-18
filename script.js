/* =====================================================
   IMPERIOSOS EM GUERRA
   Interface, dados do mundo e registro permanente
   ===================================================== */

const jogo = {
    personagem: {
        nome: "Diablo Gremort",
        idade: 16,
        raca: "Elfo",
        imperio: "Gremort",
        posicao: "12º na linha de sucessão pretendida",
        nivelMagico: 4,
        cabelo: "Preto",
        olhos: "Azuis",
        situacao: "Quatro anos de serviço militar concluídos",
        talento: "Gênio dos Gênios",
        segredo: "Conhecido apenas por Diablo, pelo Imperador e por Elizabeth"
    },

    campanha: {
        nome: "Imperiosos em Guerra",
        capitulo: "O retorno do filho esquecido"
    },

    dados: {}
};

/* =====================================================
   ARQUIVOS DO UNIVERSO
   ===================================================== */

const arquivosDoMundo = [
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

const PASTA_DADOS = "./Dados/";

let arquivosCarregados = [];
let arquivosComErro = [];

const CHAVE_ACOES = "imperiosos_em_guerra_acoes";
const CHAVE_DIALOGOS = "imperiosos_em_guerra_dialogos";

/* =====================================================
   SERVIDOR E BANCO D1
   ===================================================== */

const API_URL = "https://imperios-em-guerra.ederaugusto988.workers.dev";

function obterTokenAcesso() {
    return window.IMP &&
        typeof window.IMP.obterToken === "function"
        ? window.IMP.obterToken()
        : null;
}

async function requisicaoAPI(caminho, opcoes = {}) {
    const token = obterTokenAcesso();

    if (!token) {
        throw new Error("Sessão não autenticada. Entre novamente no jogo.");
    }

    const cabecalhos = {
        "Authorization": "Bearer " + token,
        ...(opcoes.headers || {})
    };

    const resposta = await fetch(API_URL + caminho, {
        ...opcoes,
        headers: cabecalhos
    });

    let resultado;

    try {
        resultado = await resposta.json();
    } catch {
        throw new Error("O servidor retornou uma resposta inválida.");
    }

    if (!resposta.ok) {
        throw new Error(
            resultado.error || "Erro ao comunicar com o servidor."
        );
    }

    return resultado;
}

/* =====================================================
   ELEMENTOS DA PÁGINA
   ===================================================== */

const narrativa = document.getElementById("conteudo-narrativa");
const dialogos = document.getElementById("conteudo-dialogo");
const campoAcao = document.getElementById("acao-jogador");
const botaoEnviar = document.getElementById("btn-enviar");
const botaoPersonagem = document.getElementById("btn-personagem");
const botaoCronicas = document.getElementById("btn-cronicas");
const statusAcao = document.getElementById("status-acao");

/* =====================================================
   ARMAZENAMENTO LOCAL
   ===================================================== */

function carregarDados(chave) {
    try {
        const dados = localStorage.getItem(chave);
        return dados ? JSON.parse(dados) : [];
    } catch (erro) {
        console.error("Erro ao carregar armazenamento:", erro);
        return [];
    }
}

function salvarDados(chave, dados) {
    try {
        localStorage.setItem(chave, JSON.stringify(dados));
    } catch (erro) {
        console.error("Erro ao salvar dados:", erro);
        mostrarStatus("Não foi possível salvar os dados neste navegador.");
    }
}

let acoes = carregarDados(CHAVE_ACOES);
let mensagens = carregarDados(CHAVE_DIALOGOS);

let enviandoAcao = false;
let recuperandoHistorico = false;

/* =====================================================
   STATUS
   ===================================================== */

function mostrarStatus(mensagem) {
    if (statusAcao) {
        statusAcao.textContent = mensagem;
    }
}

/* =====================================================
   CARREGAMENTO DOS ARQUIVOS DO UNIVERSO
   ===================================================== */

async function carregarMundo() {
    arquivosCarregados = [];
    arquivosComErro = [];

    mostrarStatus("Carregando os arquivos do universo...");

    const resultados = await Promise.allSettled(
        arquivosDoMundo.map(async nomeArquivo => {
            const caminho =
                PASTA_DADOS + encodeURIComponent(nomeArquivo);

            const resposta = await fetch(caminho, {
                cache: "no-store"
            });

            if (!resposta.ok) {
                throw new Error(
                    "Erro HTTP " + resposta.status +
                    " ao acessar " + caminho
                );
            }

            const conteudo = await resposta.json();

            if (
                conteudo === null ||
                typeof conteudo !== "object"
            ) {
                throw new Error("JSON inválido.");
            }

            return {
                nome: nomeArquivo,
                dados: conteudo
            };
        })
    );

    resultados.forEach((resultado, indice) => {
        const nomeArquivo = arquivosDoMundo[indice];

        if (resultado.status === "fulfilled") {
            jogo.dados[resultado.value.nome] =
                resultado.value.dados;

            arquivosCarregados.push(resultado.value.nome);
        } else {
            arquivosComErro.push({
                nome: nomeArquivo,
                erro: resultado.reason.message
            });

            console.error(
                "Falha ao carregar " + nomeArquivo,
                resultado.reason
            );
        }
    });

    if (arquivosCarregados.length === arquivosDoMundo.length) {
        mostrarStatus(
            "Universo carregado: 12 de 12 arquivos disponíveis."
        );
    } else {
        mostrarStatus(
            "Universo carregado parcialmente: " +
            arquivosCarregados.length + " de 12 arquivos."
        );
    }

    return jogo.dados;
}

function consultarArquivo(nomeArquivo) {
    return jogo.dados[nomeArquivo] || null;
}

function listarArquivosCarregados() {
    return arquivosCarregados.slice();
}

/* =====================================================
   DATA E MENSAGENS
   ===================================================== */

function formatarData(data) {
    const dataConvertida = new Date(data);

    if (Number.isNaN(dataConvertida.getTime())) {
        return "";
    }

    return dataConvertida.toLocaleString("pt-BR");
}

function criarMensagem(tipo, autor, texto, data) {
    const elemento = document.createElement("div");

    elemento.className =
        tipo === "jogador"
            ? "mensagem-jogador"
            : "mensagem-sistema";

    const nome = document.createElement("strong");
    nome.textContent = autor;

    const conteudo = document.createElement("p");
    conteudo.textContent = texto;

    const horario = document.createElement("small");
    horario.textContent = formatarData(data);

    elemento.appendChild(nome);
    elemento.appendChild(conteudo);
    elemento.appendChild(horario);

    return elemento;
}

function atualizarDialogos() {
    if (!dialogos) return;

    dialogos.innerHTML = "";

    if (mensagens.length === 0) {
        const aviso = document.createElement("p");

        aviso.className = "mensagem-sistema";
        aviso.textContent =
            "O Mestre está aguardando o início da interação.";

        dialogos.appendChild(aviso);
        return;
    }

    mensagens.forEach(item => {
        dialogos.appendChild(
            criarMensagem(
                item.tipo,
                item.autor,
                item.texto,
                item.data
            )
        );
    });

    dialogos.scrollTop = dialogos.scrollHeight;
}

/* =====================================================
   ENVIO DA AÇÃO DO JOGADOR
   ===================================================== */

async function enviarAcao() {
    if (!campoAcao || enviandoAcao) return;

    const texto = campoAcao.value.trim();

    if (!texto) {
        mostrarStatus("Escreva uma ação antes de enviar.");
        campoAcao.focus();
        return;
    }

    if (!obterTokenAcesso()) {
        mostrarStatus("Entre novamente para enviar sua ação.");
        return;
    }

    enviandoAcao = true;

    if (botaoEnviar) {
        botaoEnviar.disabled = true;
    }

    mostrarStatus("Salvando sua ação no registro permanente...");

    try {
        const resultado = await requisicaoAPI("/api/turn", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                player_text: texto
            })
        });

        if (
            !resultado.turn_number &&
            resultado.turn_number !== 0
        ) {
            throw new Error(
                "O servidor não confirmou o número do turno."
            );
        }

        const registro = {
            texto,
            data: new Date().toISOString(),
            turno: resultado.turn_number
        };

        acoes.push(registro);

        mensagens.push({
            tipo: "jogador",
            autor: "Diablo Gremort",
            texto,
            data: registro.data,
            turno: resultado.turn_number
        });

        salvarDados(CHAVE_ACOES, acoes);
        salvarDados(CHAVE_DIALOGOS, mensagens);

        atualizarDialogos();

        campoAcao.value = "";

        mostrarStatus(
            "Ação salva permanentemente! Turno " +
            resultado.turn_number +
            ". O Mestre com IA ainda não está conectado."
        );

    } catch (erro) {
        console.error("Falha ao salvar ação:", erro);

        mostrarStatus(
            "Não foi possível salvar no servidor: " +
            erro.message +
            " Sua ação continua no campo."
        );

    } finally {
        enviandoAcao = false;

        if (botaoEnviar) {
            botaoEnviar.disabled = false;
        }
    }
}

/* =====================================================
   RECUPERAÇÃO DO HISTÓRICO DO SERVIDOR
   ===================================================== */

async function carregarHistoricoServidor() {
    if (!obterTokenAcesso() || recuperandoHistorico) return;

    recuperandoHistorico = true;

    try {
        mostrarStatus("Recuperando o histórico permanente...");

        const lista = await requisicaoAPI("/api/turns?limit=1");

        const ultimoTurno =
            lista.turns && lista.turns.length
                ? Number(lista.turns[0].turn_number)
                : 0;

        if (!ultimoTurno) {
            mensagens = carregarDados(CHAVE_DIALOGOS);
            acoes = carregarDados(CHAVE_ACOES);

            atualizarDialogos();

            mostrarStatus(
                "Banco conectado. Nenhum turno registrado ainda."
            );

            return;
        }

        const mensagensServidor = [];

        for (
            let inicio = 1;
            inicio <= ultimoTurno;
            inicio += 1000
        ) {
            const fim = Math.min(inicio + 999, ultimoTurno);

            const dados = await requisicaoAPI(
                "/api/messages?from=" + inicio + "&to=" + fim
            );

            (dados.messages || []).forEach(item => {
                mensagensServidor.push({
                    tipo: item.speaker === "player"
                        ? "jogador"
                        : "sistema",

                    autor: item.speaker === "player"
                        ? "Diablo Gremort"
                        : "Mestre",

                    texto: item.original_text,
                    data: item.created_at,
                    turno: item.turn_number
                });
            });
        }

        const registrosLocaisAntigos = mensagens.filter(local => {
            if (!local.turno) return true;

            return !mensagensServidor.some(remoto =>
                Number(remoto.turno) === Number(local.turno) &&
                remoto.tipo === local.tipo &&
                remoto.texto === local.texto
            );
        });

        mensagens = mensagensServidor.concat(
            registrosLocaisAntigos
        );

        mensagens.sort((a, b) =>
            new Date(a.data).getTime() -
            new Date(b.data).getTime()
        );

        acoes = mensagens
            .filter(item => item.tipo === "jogador")
            .map(item => ({
                texto: item.texto,
                data: item.data,
                turno: item.turno
            }));

        salvarDados(CHAVE_ACOES, acoes);
        salvarDados(CHAVE_DIALOGOS, mensagens);

        atualizarDialogos();

        mostrarStatus(
            "Histórico recuperado: " +
            mensagensServidor.length +
            " mensagens em " +
            ultimoTurno +
            " turnos."
        );

    } catch (erro) {
        console.error("Falha ao recuperar histórico:", erro);

        mostrarStatus(
            "Não foi possível recuperar o histórico: " +
            erro.message
        );

    } finally {
        recuperandoHistorico = false;
    }
}

/* =====================================================
   SISTEMA DE MODAIS
   ===================================================== */

function fecharModal() {
    const modal = document.getElementById("modal-jogo");

    if (modal) {
        modal.remove();
    }
}

function criarModal(titulo) {
    fecharModal();

    const fundo = document.createElement("div");
    fundo.id = "modal-jogo";

    Object.assign(fundo.style, {
        position: "fixed",
        inset: "0",
        zIndex: "1000",
        background: "rgba(0,0,0,.85)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "20px"
    });

    const janela = document.createElement("div");

    Object.assign(janela.style, {
        width: "min(650px, 100%)",
        maxHeight: "85vh",
        overflowY: "auto",
        background: "#1b1c20",
        border: "1px solid #c49a45",
        padding: "22px",
        borderRadius: "5px",
        color: "#e8e3d8"
    });

    const cabecalho = document.createElement("div");

    Object.assign(cabecalho.style, {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "15px",
        marginBottom: "20px"
    });

    const tituloElemento = document.createElement("h2");
    tituloElemento.textContent = titulo;
    tituloElemento.style.color = "#e2bd70";

    const botaoFechar = document.createElement("button");
    botaoFechar.textContent = "FECHAR";
    botaoFechar.addEventListener("click", fecharModal);

    const corpo = document.createElement("div");

    cabecalho.appendChild(tituloElemento);
    cabecalho.appendChild(botaoFechar);

    janela.appendChild(cabecalho);
    janela.appendChild(corpo);

    fundo.appendChild(janela);

    fundo.addEventListener("click", evento => {
        if (evento.target === fundo) {
            fecharModal();
        }
    });

    document.body.appendChild(fundo);

    return {
        fundo,
        corpo
    };
}

/* =====================================================
   FICHA DO PERSONAGEM
   ===================================================== */

function abrirFicha() {
    const modal = criarModal("FICHA COMPLETA");

    const conteudo = document.createElement("div");
    conteudo.className = "conteudo-ficha";

    const dados = [
        ["Nome", jogo.personagem.nome],
        ["Idade", jogo.personagem.idade],
        ["Raça", jogo.personagem.raca],
        ["Império", jogo.personagem.imperio],
        ["Posição", jogo.personagem.posicao],
        ["Nível mágico conhecido", jogo.personagem.nivelMagico],
        ["Cabelo", jogo.personagem.cabelo],
        ["Olhos", jogo.personagem.olhos],
        ["Situação", jogo.personagem.situacao],
        ["Talento excepcional", jogo.personagem.talento],
        ["Segredo", jogo.personagem.segredo]
    ];

    dados.forEach(([titulo, valor]) => {
        const linha = document.createElement("div");
        linha.className = "linha-ficha";

        const nome = document.createElement("strong");
        nome.textContent = titulo;

        const informacao = document.createElement("span");
        informacao.textContent = valor;

        linha.appendChild(nome);
        linha.appendChild(informacao);

        conteudo.appendChild(linha);
    });

    modal.corpo.appendChild(conteudo);
}

/* =====================================================
   HISTÓRICO DAS CRÔNICAS
   ===================================================== */

function abrirHistorico() {
    const modal = criarModal("REGISTRO DAS CRÔNICAS");

    if (acoes.length === 0) {
        const aviso = document.createElement("p");

        aviso.textContent =
            "Nenhuma ação foi registrada até agora.";

        modal.corpo.appendChild(aviso);
        return;
    }

    acoes.slice().reverse().forEach((acao, indice) => {
        const bloco = document.createElement("div");
        bloco.className = "registro-historico";

        const titulo = document.createElement("strong");
        titulo.textContent = "Registro " + (acoes.length - indice);

        const data = document.createElement("small");
        data.textContent = formatarData(acao.data);

        const texto = document.createElement("p");
        texto.textContent = acao.texto;

        bloco.appendChild(titulo);
        bloco.appendChild(data);
        bloco.appendChild(texto);

        modal.corpo.appendChild(bloco);
    });
}

/* =====================================================
   EVENTOS
   ===================================================== */

if (botaoEnviar) {
    botaoEnviar.addEventListener("click", enviarAcao);
}

if (botaoPersonagem) {
    botaoPersonagem.addEventListener("click", abrirFicha);
}

if (botaoCronicas) {
    botaoCronicas.addEventListener("click", abrirHistorico);
}

if (campoAcao) {
    campoAcao.addEventListener("keydown", evento => {
        if (evento.key === "Enter" && evento.ctrlKey) {
            enviarAcao();
        }
    });
}

/* =====================================================
   INICIALIZAÇÃO
   ===================================================== */

atualizarDialogos();

carregarMundo();

window.addEventListener("imperios-login-sucesso", () => {
    carregarHistoricoServidor();
});

console.log("Imperiosos em Guerra: interface inicializada.");
console.log("Banco permanente: aguardando autenticação.");
console.log("Mestre com IA: ainda não conectado.");
