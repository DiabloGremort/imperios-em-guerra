/* =====================================================
   IMPERIOSOS EM GUERRA
   Interface, dados do mundo e memória local
   ===================================================== */

/* DADOS PRINCIPAIS DO JOGO */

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

/* ARQUIVOS DO MUNDO */

const arquivosDoMundo = [
    "mundo",
    "imperios",
    "personagens",
    "magia",
    "tecnologia",
    "economia",
    "politica",
    "militar",
    "racas",
    "continentes",
    "regras_mestre"
];

/* MEMÓRIA LOCAL */

const CHAVE_ACOES = "imperiosos_em_guerra_acoes";
const CHAVE_DIALOGOS = "imperiosos_em_guerra_dialogos";

function carregarDados(chave) {
    try {
        const dados = localStorage.getItem(chave);
        return dados ? JSON.parse(dados) : [];
    } catch (erro) {
        console.error("Erro ao carregar dados:", erro);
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

/* ELEMENTOS DA PÁGINA */

const narrativa = document.getElementById("conteudo-narrativa");
const dialogos = document.getElementById("conteudo-dialogo");
const campoAcao = document.getElementById("acao-jogador");
const botaoEnviar = document.getElementById("btn-enviar");
const botaoPersonagem = document.getElementById("btn-personagem");
const botaoCronicas = document.getElementById("btn-cronicas");
const statusAcao = document.getElementById("status-acao");

/* CARREGAMENTO DOS ARQUIVOS JSON */

async function carregarMundo() {
    mostrarStatus("Carregando os arquivos do mundo...");

    const resultados = await Promise.allSettled(
        arquivosDoMundo.map(async (nome) => {
            const resposta = await fetch(
                `./dados/${nome}.json`,
                { cache: "no-cache" }
            );

            if (!resposta.ok) {
                throw new Error(
                    `Não foi possível carregar ${nome}.json`
                );
            }

            const dados = await resposta.json();

            if (
                dados === null ||
                typeof dados !== "object" ||
                Array.isArray(dados)
            ) {
                throw new Error(
                    `O arquivo ${nome}.json possui formato inválido.`
                );
            }

            return {
                nome: nome,
                dados: dados
            };
        })
    );

    let carregados = 0;
    const erros = [];

    resultados.forEach((resultado, indice) => {
        const nome = arquivosDoMundo[indice];

        if (resultado.status === "fulfilled") {
            jogo.dados[nome] = resultado.value.dados;
            carregados++;
        } else {
            erros.push(nome + ".json");
            console.error(
                "Erro no arquivo " + nome + ".json:",
                resultado.reason
            );
        }
    });

    console.log("Arquivos do mundo carregados:", jogo.dados);

    if (erros.length === 0) {
        mostrarStatus(
            `Mundo carregado! ${carregados} arquivos disponíveis.`
        );
    } else {
        mostrarStatus(
            `${carregados} arquivos carregados. Verifique: ${erros.join(", ")}`
        );
    }

    return {
        carregados: carregados,
        erros: erros
    };
}

/* STATUS */

function mostrarStatus(mensagem) {
    if (statusAcao) {
        statusAcao.textContent = mensagem;
    }
}

/* DATA E HORÁRIO */

function formatarData(data) {
    const dataConvertida = new Date(data);

    if (Number.isNaN(dataConvertida.getTime())) {
        return "";
    }

    return dataConvertida.toLocaleString("pt-BR");
}

/* DIÁLOGOS */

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

/* ENVIAR AÇÃO DO JOGADOR */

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

/* FICHA DO PERSONAGEM */

function abrirFicha() {
    fecharModal();

    const modal = criarModal("FICHA COMPLETA");

    const personagemSalvo =
        jogo.dados.personagens?.personagens?.diablo;

    const personagem = personagemSalvo || {};

    const dados = [
        ["Nome", personagem.nome || jogo.personagem.nome],
        ["Idade", personagem.idade ?? jogo.personagem.idade],
        ["Raça", personagem.raca || jogo.personagem.raca],
        ["Império", jogo.personagem.imperio],
        ["Posição", jogo.personagem.posicao],
        ["Nível mágico", personagem.nivel_magico ?? jogo.personagem.nivelMagico],
        ["Cabelo", personagem.aparencia?.cabelo || jogo.personagem.cabelo],
        ["Olhos", personagem.aparencia?.olhos || jogo.personagem.olhos],
        ["Situação", jogo.personagem.situacao],
        ["Talento", personagem.talento || jogo.personagem.talento]
    ];

    const conteudo = document.createElement("div");
    conteudo.className = "conteudo-ficha";

    dados.forEach(([titulo, valor]) => {
        const linha = document.createElement("div");
        linha.className = "linha-ficha";

        const nome = document.createElement("strong");
        nome.textContent = titulo;

        const informacao = document.createElement("span");
        informacao.textContent = String(valor);

        linha.appendChild(nome);
        linha.appendChild(informacao);

        conteudo.appendChild(linha);
    });

    modal.corpo.appendChild(conteudo);
}

/* HISTÓRICO */

function abrirHistorico() {
    fecharModal();

    const modal = criarModal("REGISTRO DAS CRÔNICAS");

    if (acoes.length === 0) {
        const aviso = document.createElement("p");
        aviso.textContent = "Nenhuma ação foi registrada até agora.";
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

/* SISTEMA DE JANELAS */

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

/* ESTILIZAÇÃO DOS ELEMENTOS CRIADOS */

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

/* EVENTOS DOS BOTÕES */

if (botaoEnviar) {
    botaoEnviar.addEventListener("click", enviarAcao);
}

if (botaoPersonagem) {
    botaoPersonagem.addEventListener("click", abrirFicha);
}

if (botaoCronicas) {
    botaoCronicas.addEventListener("click", abrirHistorico);
}

/* ATALHO CTRL + ENTER */

if (campoAcao) {
    campoAcao.addEventListener("keydown", evento => {
        if (evento.key === "Enter" && evento.ctrlKey) {
            enviarAcao();
        }
    });
}

/* INICIALIZAÇÃO */

atualizarDialogos();

carregarMundo();

console.log("Imperiosos em Guerra: interface inicializada.");
console.log("Carregamento dos arquivos JSON iniciado.");
console.log("Mestre com IA: ainda não conectado.");
