/* =====================================
   IMPERIOSOS EM GUERRA
   SISTEMA PRINCIPAL
===================================== */

const jogo = {
    protagonista: {
        nome: "Diablo Gremort",
        idade: 16,
        raca: "Elfo",
        imperio: "Gremort",
        poderSecreto: 4,
        disfarce: "Ativo"
    },

    campanha: {
        local: "Sala do Trono de Obsidiana",
        fase: "Prólogo"
    }
};

const CHAVE_MEMORIA = "imperiosos_em_guerra_acoes";

const conteudoNarrativa = document.getElementById(
    "conteudo-narrativa"
);

const narrativaInicial = conteudoNarrativa.innerHTML;

const campoAcao = document.getElementById("acao-jogador");
const botaoEnviar = document.getElementById("btn-enviar");
const botaoFicha = document.getElementById("btn-personagem");
const botaoHistoria = document.getElementById("btn-cronicas");

let acoes = [];


/* =====================================
   CARREGAR E SALVAR MEMÓRIA
===================================== */

function carregarMemoria() {
    try {
        const dados = localStorage.getItem(CHAVE_MEMORIA);

        if (dados) {
            const carregados = JSON.parse(dados);

            if (Array.isArray(carregados)) {
                acoes = carregados.filter(item =>
                    item &&
                    typeof item.texto === "string" &&
                    typeof item.data === "string"
                );
            }
        }
    } catch (erro) {
        console.error("Erro ao carregar memória:", erro);
        acoes = [];
    }
}

function salvarMemoria() {
    try {
        localStorage.setItem(
            CHAVE_MEMORIA,
            JSON.stringify(acoes)
        );
    } catch (erro) {
        alert("Não foi possível salvar os dados neste navegador.");
        console.error(erro);
    }
}


/* =====================================
   STATUS DAS AÇÕES
===================================== */

const statusAcao = document.createElement("p");

statusAcao.style.color = "#c49a45";
statusAcao.style.fontSize = "13px";
statusAcao.style.marginTop = "8px";

document
    .querySelector(".entrada-jogador")
    .appendChild(statusAcao);


/* =====================================
   ENVIAR AÇÃO DO JOGADOR
===================================== */

function enviarAcao() {
    const texto = campoAcao.value.trim();

    if (!texto) {
        alert("Descreva uma ação antes de enviar.");
        return;
    }

    const novaAcao = {
        texto: texto,
        data: new Date().toISOString()
    };

    acoes.push(novaAcao);

    salvarMemoria();

    campoAcao.value = "";

    statusAcao.textContent =
        "Ação registrada! Aguardando a integração com o Mestre.";

    console.log("Ação registrada:", novaAcao);
}


/* =====================================
   JANELA DA HISTÓRIA
===================================== */

const fundoHistoria = document.createElement("div");

fundoHistoria.style.cssText = `
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.85);
    z-index: 9999;
    justify-content: center;
    align-items: center;
    padding: 20px;
`;

const janelaHistoria = document.createElement("div");

janelaHistoria.style.cssText = `
    background: #1b1c20;
    border: 1px solid #c49a45;
    border-radius: 5px;
    width: 100%;
    max-width: 750px;
    max-height: 80vh;
    overflow-y: auto;
    padding: 25px;
    color: #e8e3d8;
`;

fundoHistoria.appendChild(janelaHistoria);
document.body.appendChild(fundoHistoria);

function mostrarHistoria() {
    janelaHistoria.innerHTML = "";

    const titulo = document.createElement("h2");
    titulo.textContent = "HISTÓRIA DO JOGO";

    titulo.style.color = "#e2bd70";
    titulo.style.marginBottom = "15px";

    janelaHistoria.appendChild(titulo);

    const descricao = document.createElement("p");

    descricao.textContent =
        "Registro das ações e acontecimentos da campanha. " +
        "O histórico geral do mundo será desenvolvido posteriormente.";

    descricao.style.marginBottom = "20px";
    descricao.style.lineHeight = "1.6";

    janelaHistoria.appendChild(descricao);

    if (acoes.length === 0) {
        const vazio = document.createElement("p");

        vazio.textContent = "Nenhuma ação registrada ainda.";

        janelaHistoria.appendChild(vazio);
    }

    acoes.forEach((acao, indice) => {
        const registro = document.createElement("div");

        registro.style.cssText = `
            background: #25262b;
            border-left: 3px solid #c49a45;
            padding: 15px;
            margin-bottom: 12px;
        `;

        const numero = document.createElement("h3");
        numero.textContent = "Ação " + (indice + 1);

        numero.style.color = "#e2bd70";
        numero.style.marginBottom = "8px";

        const texto = document.createElement("p");
        texto.textContent = acao.texto;

        const data = document.createElement("small");

        data.textContent =
            new Date(acao.data).toLocaleString("pt-BR");

        data.style.color = "#aaa49a";

        registro.appendChild(numero);
        registro.appendChild(texto);
        registro.appendChild(data);

        janelaHistoria.appendChild(registro);
    });

    const fechar = document.createElement("button");

    fechar.textContent = "FECHAR HISTÓRIA";
    fechar.style.marginTop = "15px";
    fechar.onclick = fecharHistoria;

    janelaHistoria.appendChild(fechar);

    fundoHistoria.style.display = "flex";
}

function fecharHistoria() {
    fundoHistoria.style.display = "none";
}

botaoHistoria.addEventListener("click", mostrarHistoria);

fundoHistoria.addEventListener("click", function(evento) {
    if (evento.target === fundoHistoria) {
        fecharHistoria();
    }
});


/* =====================================
   FICHA DO PERSONAGEM
===================================== */

function mostrarPersonagem() {
    conteudoNarrativa.innerHTML = `
        <h3>Diablo Gremort</h3>

        <p><strong>Idade:</strong> 16 anos.</p>
        <p><strong>Raça:</strong> Elfo.</p>
        <p><strong>Origem:</strong> Família Imperial de Gremort.</p>
        <p><strong>Posição sucessória:</strong> 12º lugar.</p>
        <p><strong>Poder secreto:</strong> Nível 4.</p>
        <p><strong>Disfarce:</strong> Ativo.</p>

        <p>
            Diablo esconde seu verdadeiro potencial
            diante dos integrantes da corte.
        </p>

        <div class="destaque">
            O verdadeiro potencial de Diablo permanece
            escondido dos olhos da corte.
        </div>

        <button id="btn-voltar-narrativa">
            VOLTAR À NARRATIVA
        </button>
    `;

    document
        .getElementById("btn-voltar-narrativa")
        .addEventListener("click", voltarNarrativa);
}

function voltarNarrativa() {
    conteudoNarrativa.innerHTML = narrativaInicial;
}

botaoFicha.addEventListener("click", mostrarPersonagem);


/* =====================================
   INICIALIZAÇÃO
===================================== */

botaoEnviar.addEventListener("click", enviarAcao);

carregarMemoria();

console.log("Imperiosos em Guerra iniciado.");
