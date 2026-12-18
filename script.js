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
        proximoNivel: 5,
        disfarce: "Ativo",
        posicaoSucessoria: "A reivindicar o 12º lugar"
    },

    campanha: {
        iniciada: true,
        local: "Sala do Trono de Obsidiana",
        fase: "Prólogo"
    }
};

const CHAVE_MEMORIA = "imperiosos_em_guerra_acoes";

const conteudoNarrativa = document.getElementById(
    "conteudo-narrativa"
);

const narrativaInicial = conteudoNarrativa.innerHTML;

let acoes = [];
let telaAtual = "narrativa";


/* =====================================
   MEMÓRIA LOCAL
===================================== */

function carregarMemoria() {
    try {
        const dados = localStorage.getItem(CHAVE_MEMORIA);

        if (dados) {
            const carregados = JSON.parse(dados);

            if (Array.isArray(carregados)) {
                acoes = carregados.filter(
                    item =>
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
        alert("Não foi possível salvar as ações neste navegador.");
        console.error(erro);
    }
}


/* =====================================
   REGISTRO DE AÇÕES
===================================== */

function criarRegistro(acao) {
    const registro = document.createElement("div");

    registro.className = "registro-acao";

    const titulo = document.createElement("h3");
    titulo.textContent = "Ação de Diablo";

    const texto = document.createElement("p");
    texto.textContent = acao.texto;

    const aviso = document.createElement("small");
    aviso.textContent =
        "Registrada localmente. Aguardando integração com o Mestre.";

    registro.appendChild(titulo);
    registro.appendChild(texto);
    registro.appendChild(aviso);

    return registro;
}

function mostrarNarrativa() {
    telaAtual = "narrativa";

    conteudoNarrativa.innerHTML = narrativaInicial;

    acoes.forEach(acao => {
        conteudoNarrativa.appendChild(
            criarRegistro(acao)
        );
    });
}


/* =====================================
   ENVIAR AÇÃO DO JOGADOR
===================================== */

function enviarAcao() {
    const campo = document.getElementById("acao-jogador");

    const texto = campo.value.trim();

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

    mostrarNarrativa();

    campo.value = "";

    alert(
        "Sua ação foi registrada! A integração com o Mestre ainda será construída."
    );
}


/* =====================================
   FICHA DO PERSONAGEM
===================================== */

function mostrarPersonagem() {
    telaAtual = "personagem";

    conteudoNarrativa.innerHTML = `
        <h3>Diablo Gremort</h3>

        <p><strong>Idade:</strong> 16 anos.</p>

        <p><strong>Raça:</strong> Elfo.</p>

        <p><strong>Origem:</strong> Família Imperial de Gremort.</p>

        <p><strong>Posição sucessória:</strong>
        Reivindicação do 12º lugar.</p>

        <p><strong>Poder secreto:</strong> Nível 4,
        próximo do nível 5.</p>

        <p><strong>Disfarce:</strong> Ativo.
        Diablo finge ser fraco, fútil e tolo diante da corte.</p>

        <p><strong>Histórico:</strong>
        Começou seu treinamento aos 12 anos e retornou
        recentemente do serviço militar.</p>

        <p><strong>Característica:</strong>
        Extremamente desconfiado de comidas e bebidas
        oferecidas por terceiros.</p>

        <div class="destaque">
            O verdadeiro potencial de Diablo permanece
            escondido dos olhos da corte.
        </div>

        <button onclick="mostrarNarrativa()">
            VOLTAR À NARRATIVA
        </button>
    `;
}


/* =====================================
   INFORMAÇÕES DO MUNDO
===================================== */

function mostrarMundo() {
    telaAtual = "mundo";

    conteudoNarrativa.innerHTML = `
        <h3>O Mundo Conhecido</h3>

        <p>Um mundo de dimensões colossais,
        onde indústria, magia e política se misturam.</p>

        <h3>Geopolítica</h3>

        <p><strong>Continentes:</strong> 9.</p>

        <p><strong>Impérios:</strong> 18.</p>

        <p><strong>Países:</strong> 274.</p>

        <p><strong>Ducados e cidades independentes:</strong> 329.</p>

        <h3>Império Gremort</h3>

        <p>É a maior potência militar do planeta
        e o único império que conquistou sozinho
        um continente inteiro: Gremoria.</p>

        <h3>Aliança Dinamarquesa</h3>

        <p>Formada pelos impérios Ostra e Áustria,
        além de 47 países e 74 ducados.</p>

        <div class="destaque">
            O mundo não existe apenas para Diablo.
            Outros governos, povos e interesses continuam
            fazendo parte da história.
        </div>

        <button onclick="mostrarNarrativa()">
            VOLTAR À NARRATIVA
        </button>
    `;
}


/* =====================================
   CRÔNICAS DA CAMPANHA
===================================== */

function mostrarCronicas() {
    telaAtual = "cronicas";

    conteudoNarrativa.innerHTML = `
        <h3>Crônicas da Campanha</h3>

        <p>Registro das decisões tomadas pelo jogador.</p>
    `;

    if (acoes.length === 0) {
        const mensagem = document.createElement("p");

        mensagem.textContent =
            "Nenhuma ação foi registrada ainda.";

        conteudoNarrativa.appendChild(mensagem);
    }

    acoes.forEach((acao, indice) => {
        const registro = document.createElement("div");

        registro.className = "registro-acao";

        const titulo = document.createElement("h3");
        titulo.textContent = "Ação " + (indice + 1);

        const texto = document.createElement("p");
        texto.textContent = acao.texto;

        registro.appendChild(titulo);
        registro.appendChild(texto);

        conteudoNarrativa.appendChild(registro);
    });

    const botao = document.createElement("button");

    botao.textContent = "VOLTAR À NARRATIVA";
    botao.onclick = mostrarNarrativa;

    conteudoNarrativa.appendChild(botao);
}


/* =====================================
   INICIALIZAÇÃO
===================================== */

document
    .getElementById("btn-enviar")
    .addEventListener("click", enviarAcao);

document
    .getElementById("btn-personagem")
    .addEventListener("click", mostrarPersonagem);

document
    .getElementById("btn-cronicas")
    .addEventListener("click", mostrarCronicas);

document
    .getElementById("btn-mundo")
    .addEventListener("click", mostrarMundo);

carregarMemoria();

mostrarNarrativa();

console.log("Imperiosos em Guerra iniciado.");
