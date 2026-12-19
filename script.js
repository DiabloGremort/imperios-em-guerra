/* =====================================================
   IMPERIOSOS EM GUERRA
   Interface, universo, histórico e Mestre com IA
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
        ano: 1200,
        capitulo: "O retorno do filho esquecido"
    },
    dados: {}
};

/* =====================================================
   CONFIGURAÇÕES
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
const API_URL = "https://imperios-em-guerra.ederaugusto988.workers.dev";

const CHAVE_ACOES = "imperiosos_em_guerra_acoes";
const CHAVE_DIALOGOS = "imperiosos_em_guerra_dialogos";
const CHAVE_NARRATIVA = "imperiosos_em_guerra_narrativa";

let arquivosCarregados = [];
let arquivosComErro = [];
let enviandoAcao = false;
let recuperandoHistorico = false;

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

const narrativaInicial = narrativa
    ? narrativa.innerHTML
    : "";

/* =====================================================
   AUTENTICAÇÃO
   ===================================================== */

function obterTokenAcesso() {
    return window.IMP &&
        typeof window.IMP.obterToken === "function"
        ? window.IMP.obterToken()
        : null;
}

/* =====================================================
   COMUNICAÇÃO COM O WORKER
   ===================================================== */

async function requisicaoAPI(caminho, opcoes = {}) {
    const token = obterTokenAcesso();

    if (!token) {
        throw new Error(
            "Sessão não autenticada. Entre novamente no jogo."
        );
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
        throw new Error(
            "O servidor retornou uma resposta inválida."
        );
    }

    if (!resposta.ok) {
        const erro = new Error(
            resultado.error ||
            "Erro ao comunicar com o servidor."
        );

        erro.status = resposta.status;
        erro.data = resultado;

        throw erro;
    }

    return resultado;
}

/* =====================================================
   ARMAZENAMENTO LOCAL
   O D1 é o registro principal da campanha.
   ===================================================== */

function carregarDados(chave) {
    try {
        const dados = localStorage.getItem(chave);

        if (!dados) return [];

        const resultado = JSON.parse(dados);

        return Array.isArray(resultado) ? resultado : [];

    } catch (erro) {
        console.error(
            "Erro ao carregar armazenamento:",
            erro
        );

        return [];
    }
}

function salvarDados(chave, dados) {
    try {
        localStorage.setItem(
            chave,
            JSON.stringify(dados)
        );

        return true;

    } catch (erro) {
        console.error("Erro ao salvar dados:", erro);

        mostrarStatus(
            "Não foi possível salvar os dados neste navegador."
        );

        return false;
    }
}

let acoes = carregarDados(CHAVE_ACOES);
let mensagens = carregarDados(CHAVE_DIALOGOS);

/* =====================================================
   STATUS
   ===================================================== */

function mostrarStatus(mensagem) {
    if (statusAcao) {
        statusAcao.textContent = mensagem;
    }
}

/* =====================================================
   NARRATIVA CENTRAL DO MESTRE
   ===================================================== */

/*
 * A narrativa do Mestre fica separada dos diálogos.
 *
 * Ela aparece no centro da página e não é adicionada
 * ao painel lateral de mensagens do jogador.
 *
 * O conteúdo é inserido usando textContent para evitar
 * interpretar respostas da IA como código HTML.
 */

function salvarNarrativaLocal(texto, turno) {
    try {
        const registro = {
            texto,
            turno: turno ?? null,
            data: new Date().toISOString()
        };

        localStorage.setItem(
            CHAVE_NARRATIVA,
            JSON.stringify(registro)
        );

    } catch (erro) {
        console.error(
            "Erro ao salvar narrativa local:",
            erro
        );
    }
}

function carregarNarrativaLocal() {
    try {
        const dados = localStorage.getItem(
            CHAVE_NARRATIVA
        );

        if (!dados) return null;

        const registro = JSON.parse(dados);

        if (
            !registro ||
            typeof registro.texto !== "string"
        ) {
            return null;
        }

        return registro;

    } catch (erro) {
        console.error(
            "Erro ao recuperar narrativa local:",
            erro
        );

        return null;
    }
}

function atualizarNarrativa(texto, turno = null) {
    if (!narrativa) return;

    narrativa.innerHTML = "";

    if (
        typeof texto !== "string" ||
        !texto.trim()
    ) {
        narrativa.innerHTML = narrativaInicial;
        return;
    }

    const titulo = document.createElement("h3");

    titulo.textContent = turno
        ? "Resposta do Mestre — Turno " + turno
        : "Narrativa do Mestre";

    const conteudo = document.createElement("p");

    conteudo.textContent = texto;
    conteudo.style.whiteSpace = "pre-wrap";
    conteudo.style.lineHeight = "1.9";

    narrativa.appendChild(titulo);
    narrativa.appendChild(conteudo);

    narrativa.scrollTop = 0;
}

function recuperarNarrativaLocal() {
    const registro = carregarNarrativaLocal();

    if (registro) {
        atualizarNarrativa(
            registro.texto,
            registro.turno
        );

        return;
    }

    /*
     * Compatibilidade com versões anteriores:
     * procura a última resposta do Mestre que tenha
     * sido armazenada junto com os diálogos antigos.
     */

    const ultimaResposta = mensagens
        .slice()
        .reverse()
        .find(item =>
            item.tipo !== "jogador" &&
            typeof item.texto === "string" &&
            item.texto.trim()
        );

    if (ultimaResposta) {
        atualizarNarrativa(
            ultimaResposta.texto,
            ultimaResposta.turno
        );

        salvarNarrativaLocal(
            ultimaResposta.texto,
            ultimaResposta.turno
        );
    }
}

/* =====================================================
   CARREGAMENTO DOS ARQUIVOS DO UNIVERSO
   ===================================================== */

async function carregarMundo() {
    arquivosCarregados = [];
    arquivosComErro = [];

    jogo.dados = {};

    mostrarStatus(
        "Carregando os arquivos do universo..."
    );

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
                throw new Error(
                    "O arquivo não contém um JSON válido."
                );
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
            const item = resultado.value;

            jogo.dados[item.nome] = item.dados;

            arquivosCarregados.push(item.nome);

            console.log(
                "Arquivo carregado:",
                item.nome
            );

        } else {
            arquivosComErro.push({
                nome: nomeArquivo,
                erro: resultado.reason?.message ||
                    "Erro desconhecido"
            });

            console.error(
                "Falha ao carregar " + nomeArquivo + ":",
                resultado.reason
            );
        }
    });

    console.log(
        "Resultado do carregamento:",
        arquivosCarregados.length + " de " +
        arquivosDoMundo.length
    );

    if (arquivosCarregados.length === 12) {
        mostrarStatus(
            "Universo carregado: 12 de 12 arquivos."
        );

    } else {
        mostrarStatus(
            "Universo carregado parcialmente: " +
            arquivosCarregados.length + " de 12 arquivos."
        );
    }

    return jogo.dados;
}

/* =====================================================
   CONSULTA DOS DADOS DO UNIVERSO
   ===================================================== */

function consultarArquivo(nomeArquivo) {
    if (!Object.prototype.hasOwnProperty.call(
        jogo.dados,
        nomeArquivo
    )) {
        console.warn(
            "Arquivo ainda não carregado:",
            nomeArquivo
        );

        return null;
    }

    return jogo.dados[nomeArquivo];
}

function listarArquivosCarregados() {
    return arquivosCarregados.slice();
}

/* =====================================================
   FORMATAÇÃO DE DATAS
   ===================================================== */

function formatarData(data) {
    if (!data) return "";

    const dataConvertida = new Date(data);

    if (Number.isNaN(dataConvertida.getTime())) {
        return "";
    }

    return dataConvertida.toLocaleString("pt-BR");
}

/* =====================================================
   CRIAÇÃO DAS MENSAGENS
   ===================================================== */

function criarMensagem(tipo, autor, texto, data) {
    const mensagem = document.createElement("div");

    mensagem.className =
        tipo === "jogador"
            ? "mensagem-jogador"
            : "mensagem-sistema";

    const nome = document.createElement("strong");
    nome.textContent = autor;

    const conteudo = document.createElement("p");
    conteudo.textContent = texto;

    const horario = document.createElement("small");
    horario.textContent = formatarData(data);

    mensagem.appendChild(nome);
    mensagem.appendChild(conteudo);
    mensagem.appendChild(horario);

    return mensagem;
}

/* =====================================================
   ATUALIZAÇÃO DOS DIÁLOGOS
   ===================================================== */

/*
 * O painel lateral agora mostra exclusivamente
 * as mensagens enviadas pelo jogador.
 *
 * As respostas do Mestre ficam na narrativa central.
 */

function atualizarDialogos() {
    if (!dialogos) return;

    dialogos.innerHTML = "";

    const mensagensJogador = mensagens.filter(
        item => item.tipo === "jogador"
    );

    if (mensagensJogador.length === 0) {
        const aviso = document.createElement("p");

        aviso.className = "mensagem-sistema";

        aviso.textContent =
            "Suas ações e falas aparecerão aqui.";

        dialogos.appendChild(aviso);

        return;
    }

    mensagensJogador.forEach(item => {
        dialogos.appendChild(
            criarMensagem(
                "jogador",
                item.autor || "Diablo Gremort",
                item.texto,
                item.data
            )
        );
    });

    dialogos.scrollTop = dialogos.scrollHeight;
}

/* =====================================================
   REGISTRO DAS AÇÕES
   ===================================================== */

function registrarMensagemJogador(texto, turno) {
    const data = new Date().toISOString();

    const registro = {
        texto,
        data,
        turno
    };

    acoes.push(registro);

    mensagens.push({
        tipo: "jogador",
        autor: "Diablo Gremort",
        texto,
        data,
        turno
    });

    salvarDados(CHAVE_ACOES, acoes);
    salvarDados(CHAVE_DIALOGOS, mensagens);

    atualizarDialogos();
}

function registrarRespostaMestre(texto, turno) {
    if (
        typeof texto !== "string" ||
        !texto.trim()
    ) {
        return;
    }

    /*
     * A resposta do Mestre não é adicionada
     * à lista de diálogos do jogador.
     */

    atualizarNarrativa(texto, turno);

    salvarNarrativaLocal(texto, turno);
}

/* =====================================================
   ENVIO DA AÇÃO DO JOGADOR
   ===================================================== */

async function enviarAcao() {
    if (!campoAcao || enviandoAcao) return;

    const texto = campoAcao.value.trim();

    if (!texto) {
        mostrarStatus(
            "Escreva uma ação antes de enviar."
        );

        campoAcao.focus();

        return;
    }

    if (!obterTokenAcesso()) {
        mostrarStatus(
            "Entre novamente para enviar sua ação."
        );

        return;
    }

    enviandoAcao = true;

    if (botaoEnviar) {
        botaoEnviar.disabled = true;
    }

    mostrarStatus(
        "O Mestre está analisando sua ação..."
    );

    try {
        const resultado = await requisicaoAPI(
            "/api/turn",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    player_text: texto
                })
            }
        );

        registrarMensagemJogador(
            texto,
            resultado.turn_number
        );

        if (resultado.master_text) {
            registrarRespostaMestre(
                resultado.master_text,
                resultado.turn_number
            );
        }

        campoAcao.value = "";

        if (resultado.master_text) {
            mostrarStatus(
                "Turno " + resultado.turn_number +
                " registrado. O Mestre respondeu."
            );

        } else {
            mostrarStatus(
                "Ação registrada no turno " +
                resultado.turn_number +
                ". Aguardando resposta do Mestre."
            );
        }

    } catch (erro) {
        console.error(
            "Erro ao enviar ação:",
            erro
        );

        /*
         * O Worker pode ter salvo a ação no D1
         * e falhado posteriormente ao gerar a resposta.
         */

        if (
            erro.data &&
            erro.data.saved === true
        ) {
            registrarMensagemJogador(
                texto,
                erro.data.turn_number
            );

            campoAcao.value = "";

            mostrarStatus(
                "Sua ação foi salva no turno " +
                erro.data.turn_number +
                ", mas o Mestre não conseguiu responder. " +
                "Não envie a mesma ação novamente."
            );

        } else {
            /*
             * Em uma falha de conexão, não sabemos
             * se o servidor recebeu a ação.
             * Mantemos o texto no campo para evitar perda.
             */

            mostrarStatus(
                "Não foi possível confirmar o envio. " +
                "Sua ação continua no campo. " +
                "Confira o histórico antes de tentar novamente. " +
                erro.message
            );
        }

    } finally {
        enviandoAcao = false;

        if (botaoEnviar) {
            botaoEnviar.disabled = false;
        }
    }
}

/* =====================================================
   RECUPERAÇÃO DE UM INTERVALO DO HISTÓRICO
   ===================================================== */

async function buscarMensagensIntervalo(inicio, fim) {
    const dados = await requisicaoAPI(
        "/api/messages?from=" +
        inicio + "&to=" + fim
    );

    const lista = Array.isArray(dados.messages)
        ? dados.messages
        : [];

    if (lista.length < 5000) {
        return lista;
    }

    if (inicio < fim) {
        const meio = Math.floor(
            (inicio + fim) / 2
        );

        const primeiraParte =
            await buscarMensagensIntervalo(
                inicio,
                meio
            );

        const segundaParte =
            await buscarMensagensIntervalo(
                meio + 1,
                fim
            );

        return [
            ...primeiraParte,
            ...segundaParte
        ];
    }

    const turnoCompleto = await requisicaoAPI(
        "/api/turn/" + inicio
    );

    if (!Array.isArray(turnoCompleto.messages)) {
        throw new Error(
            "O servidor não retornou as mensagens do turno " +
            inicio + "."
        );
    }

    return turnoCompleto.messages.map(item => ({
        ...item,
        turn_number: Number(
            turnoCompleto.turn?.turn_number || inicio
        )
    }));
}

/* =====================================================
   RECUPERAÇÃO DO HISTÓRICO PERMANENTE
   ===================================================== */

async function carregarHistoricoServidor() {
    if (!obterTokenAcesso()) return;

    if (recuperandoHistorico) return;

    recuperandoHistorico = true;

    try {
        mostrarStatus(
            "Recuperando o histórico permanente..."
        );

        const lista = await requisicaoAPI(
            "/api/turns?limit=1"
        );

        const ultimoTurno =
            lista.turns && lista.turns.length
                ? Number(lista.turns[0].turn_number)
                : 0;

        if (
            !Number.isSafeInteger(ultimoTurno) ||
            ultimoTurno <= 0
        ) {
            atualizarDialogos();

            mostrarStatus(
                "Banco conectado. Nenhum turno registrado no servidor."
            );

            return;
        }

        const mensagensServidor = [];

        for (
            let inicio = 1;
            inicio <= ultimoTurno;
            inicio += 1000
        ) {
            const fim = Math.min(
                inicio + 999,
                ultimoTurno
            );

            const lote = await buscarMensagensIntervalo(
                inicio,
                fim
            );

            mensagensServidor.push(...lote);
        }

        mensagensServidor.sort((a, b) => {
            const turnoA = Number(a.turn_number);
            const turnoB = Number(b.turn_number);

            if (turnoA !== turnoB) {
                return turnoA - turnoB;
            }

            return (
                Number(a.sequence_number || 0) -
                Number(b.sequence_number || 0)
            );
        });

        const novasMensagens = mensagensServidor.map(item => ({
            tipo: item.speaker === "player"
                ? "jogador"
                : "sistema",

            autor: item.speaker === "player"
                ? "Diablo Gremort"
                : "Mestre",

            texto: item.original_text,
            data: item.created_at,
            turno: Number(item.turn_number)
        }));

        const novasAcoes = novasMensagens
            .filter(item => item.tipo === "jogador")
            .map(item => ({
                texto: item.texto,
                data: item.data,
                turno: item.turno
            }));

        /*
         * Localiza a resposta mais recente do Mestre.
         * Ela será apresentada na área central.
         */

        const ultimaRespostaMestre = novasMensagens
            .slice()
            .reverse()
            .find(item =>
                item.tipo === "sistema" &&
                typeof item.texto === "string" &&
                item.texto.trim()
            );

        /*
         * Substituímos os dados locais somente depois
         * que o histórico inteiro foi recuperado.
         */

        mensagens = novasMensagens;
        acoes = novasAcoes;

        salvarDados(CHAVE_ACOES, acoes);
        salvarDados(CHAVE_DIALOGOS, mensagens);

        atualizarDialogos();

        if (ultimaRespostaMestre) {
            atualizarNarrativa(
                ultimaRespostaMestre.texto,
                ultimaRespostaMestre.turno
            );

            salvarNarrativaLocal(
                ultimaRespostaMestre.texto,
                ultimaRespostaMestre.turno
            );
        }

        mostrarStatus(
            "Histórico recuperado: " +
            mensagensServidor.length +
            " mensagens em " +
            ultimoTurno +
            " turnos."
        );

    } catch (erro) {
        console.error(
            "Falha ao recuperar histórico do D1:",
            erro
        );

        atualizarDialogos();

        mostrarStatus(
            "Não foi possível recuperar todo o histórico. " +
            "Os registros locais foram preservados. " +
            erro.message
        );

    } finally {
        recuperandoHistorico = false;
    }
}

/* =====================================================
   FICHA DO PERSONAGEM
   ===================================================== */

function abrirFicha() {
    fecharModal();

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
    fecharModal();

    const modal = criarModal(
        "REGISTRO DAS CRÔNICAS"
    );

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

        titulo.textContent = acao.turno
            ? "Turno " + acao.turno
            : "Registro " + (acoes.length - indice);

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
   SISTEMA DE JANELAS
   ===================================================== */

function criarModal(titulo) {
    fecharModal();

    const fundo = document.createElement("div");

    fundo.id = "modal-jogo";

    fundo.style.position = "fixed";
    fundo.style.inset = "0";
    fundo.style.zIndex = "1000";
    fundo.style.background = "rgba(0, 0, 0, 0.85)";
    fundo.style.display = "flex";
    fundo.style.justifyContent = "center";
    fundo.style.alignItems = "center";
    fundo.style.padding = "20px";

    const janela = document.createElement("div");

    janela.style.width = "min(650px, 100%)";
    janela.style.maxHeight = "85vh";
    janela.style.overflowY = "auto";
    janela.style.background = "#1b1c20";
    janela.style.border = "1px solid #c49a45";
    janela.style.padding = "22px";
    janela.style.borderRadius = "5px";
    janela.style.color = "#e8e3d8";

    const cabecalho = document.createElement("div");

    cabecalho.style.display = "flex";
    cabecalho.style.justifyContent = "space-between";
    cabecalho.style.alignItems = "center";
    cabecalho.style.gap = "15px";
    cabecalho.style.marginBottom = "20px";

    const tituloElemento = document.createElement("h2");

    tituloElemento.textContent = titulo;
    tituloElemento.style.color = "#e2bd70";
    tituloElemento.style.fontSize = "19px";

    const botaoFechar = document.createElement("button");

    botaoFechar.textContent = "FECHAR";

    botaoFechar.addEventListener(
        "click",
        fecharModal
    );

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

function fecharModal() {
    const modal = document.getElementById(
        "modal-jogo"
    );

    if (modal) {
        modal.remove();
    }
}

/* =====================================================
   ESTILIZAÇÃO EXTRA
   ===================================================== */

const estiloExtra = document.createElement("style");

estiloExtra.textContent = `
    .conteudo-ficha {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .linha-ficha {
        display: flex;
        justify-content: space-between;
        gap: 15px;
        padding: 10px;
        border-bottom: 1px solid #494039;
    }

    .linha-ficha strong {
        color: #c49a45;
    }

    .linha-ficha span {
        text-align: right;
    }

    .registro-historico {
        padding: 14px;
        margin-bottom: 12px;
        background: #25262b;
        border-left: 3px solid #c49a45;
    }

    .registro-historico strong {
        display: block;
        color: #e2bd70;
    }

    .registro-historico small {
        display: block;
        color: #aaa49a;
        margin: 5px 0;
    }

    .registro-historico p {
        line-height: 1.6;
        white-space: pre-wrap;
    }

    .mensagem-jogador p,
    .mensagem-sistema p {
        white-space: pre-wrap;
    }

    @media (max-width: 480px) {
        .linha-ficha {
            flex-direction: column;
            gap: 4px;
        }

        .linha-ficha span {
            text-align: left;
        }
    }
`;

document.head.appendChild(estiloExtra);

/* =====================================================
   EVENTOS DOS BOTÕES
   ===================================================== */

if (botaoEnviar) {
    botaoEnviar.addEventListener(
        "click",
        enviarAcao
    );
}

if (botaoPersonagem) {
    botaoPersonagem.addEventListener(
        "click",
        abrirFicha
    );
}

if (botaoCronicas) {
    botaoCronicas.addEventListener(
        "click",
        abrirHistorico
    );
}

if (campoAcao) {
    campoAcao.addEventListener("keydown", evento => {
        if (
            evento.key === "Enter" &&
            evento.ctrlKey
        ) {
            evento.preventDefault();
            enviarAcao();
        }
    });
}

/* =====================================================
   INICIALIZAÇÃO
   ===================================================== */

/*
 * Primeiro recuperamos o que já existe no navegador.
 * Depois, se houver sessão autenticada, buscamos
 * a versão permanente armazenada no servidor.
 */

recuperarNarrativaLocal();
atualizarDialogos();

carregarMundo();

window.addEventListener(
    "imperios-login-sucesso",
    () => {
        carregarHistoricoServidor();
    }
);

/*
 * Também verifica se o jogador já está autenticado
 * quando a página é carregada.
 */

if (obterTokenAcesso()) {
    carregarHistoricoServidor();
}

console.log(
    "Imperiosos em Guerra: interface inicializada."
);

console.log(
    "Narrativa do Mestre: área central."
);

console.log(
    "Ações do jogador: painel lateral."
);

console.log(
    "Histórico permanente: integração com D1 preparada."
);

console.log(
    "Mestre com IA: integração com Workers AI preparada."
);
