/* =====================================================
   IMPERIOSOS EM GUERRA
   Interface, dados do mundo e registro local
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
   ARQUIVOS DO UNIVERSO
   Os nomes respeitam maiúsculas e acentos do GitHub.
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

/* =====================================================
   STATUS
   ===================================================== */

function mostrarStatus(mensagem) {
    if (statusAcao) {
        statusAcao.textContent = mensagem;
    }
}

/* =====================================================
   CARREGAMENTO DOS 12 ARQUIVOS DO UNIVERSO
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
                throw new Error(
                    "O arquivo não contém um objeto ou lista JSON válido."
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

            console.log("Arquivo carregado:", item.nome);
        } else {
            arquivosComErro.push({
                nome: nomeArquivo,
                erro: resultado.reason.message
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

    if (arquivosCarregados.length === arquivosDoMundo.length) {
        mostrarStatus(
            "Universo carregado: 12 de 12 arquivos disponíveis."
        );
    } else {
        mostrarStatus(
            "Universo carregado parcialmente: " +
            arquivosCarregados.length + " de 12 arquivos. " +
            "Confira o console para identificar os erros."
        );
    }

    return jogo.dados;
}

/* =====================================================
   CONSULTA DOS DADOS CARREGADOS
   ===================================================== */

function consultarArquivo(nomeArquivo) {
    if (!jogo.dados[nomeArquivo]) {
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
   DIÁLOGOS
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

function formatarData(data) {
    const dataConvertida = new Date(data);

    if (Number.isNaN(dataConvertida.getTime())) {
        return "";
    }

    return dataConvertida.toLocaleString("pt-BR");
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
   ENVIAR AÇÃO DO JOGADOR
   ===================================================== */

function enviarAcao() {
    if (!campoAcao) return;

    const texto = campoAcao.value.trim();

    if (!texto) {
        mostrarStatus("Escreva uma ação antes de enviar.");
        campoAcao.focus();
        return;
    }

    const registro = {
        texto: texto,
        data: new Date().toISOString()
    };

    acoes.push(registro);

    mensagens.push({
        tipo: "jogador",
        autor: "Diablo Gremort",
        texto: texto,
        data: registro.data
    });

    salvarDados(CHAVE_ACOES, acoes);
    salvarDados(CHAVE_DIALOGOS, mensagens);

    atualizarDialogos();
    campoAcao.value = "";

    mostrarStatus(
        "Ação registrada. O Mestre com IA ainda não está conectado."
    );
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
   HISTÓRICO LOCAL
   ===================================================== */

function abrirHistorico() {
    fecharModal();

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
        titulo.textContent =
            "Registro " + (acoes.length - indice);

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
        fundo: fundo,
        corpo: corpo
    };
}

function fecharModal() {
    const modal = document.getElementById("modal-jogo");

    if (modal) {
        modal.remove();
    }
}

/* =====================================================
   ESTILIZAÇÃO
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

console.log("Imperiosos em Guerra: interface inicializada.");
console.log("Mestre com IA: ainda não conectado.");
console.log("Armazenamento: navegador local.");
         
