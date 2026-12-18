
const jogo = {
    jogador: {
        nome: "",
        reino: "",
        ano: 1200
    },

    iniciado: false
};

function novoJogo() {
    const nome = prompt("Qual será o nome do seu personagem?");

    if (!nome || nome.trim() === "") {
        alert("Você precisa informar um nome!");
        return;
    }

    const reino = prompt("Qual será o nome do seu reino?");

    if (!reino || reino.trim() === "") {
        alert("Você precisa informar um reino!");
        return;
    }

    jogo.jogador.nome = nome.trim();
    jogo.jogador.reino = reino.trim();
    jogo.jogador.ano = 1200;
    jogo.iniciado = true;

    salvarJogo();

    document.getElementById("conteudo").innerHTML = `
        <h2>Uma nova era começou!</h2>
        <p>Bem-vindo, ${escapar(nome)}.</p>
        <p>Seu reino é ${escapar(reino)}.</p>
        <p>Ano atual: ${jogo.jogador.ano}</p>
    `;
}

function salvarJogo() {
    localStorage.setItem("imperios_em_guerra", JSON.stringify(jogo));
}

function carregarJogo() {
    const dados = localStorage.getItem("imperios_em_guerra");

    if (dados) {
        try {
            const salvo = JSON.parse(dados);

            if (
                salvo &&
                salvo.jogador &&
                typeof salvo.jogador.nome === "string" &&
                typeof salvo.jogador.reino === "string" &&
                Number.isFinite(salvo.jogador.ano) &&
                typeof salvo.iniciado === "boolean"
            ) {
                jogo.jogador = salvo.jogador;
                jogo.iniciado = salvo.iniciado;
            }
        } catch (erro) {
            console.error("Não foi possível carregar a campanha.", erro);
        }
    }
}

function continuarJogo() {
    carregarJogo();

    if (!jogo.iniciado) {
        alert("Nenhuma campanha encontrada. Comece um novo jogo!");
        return;
    }

    mostrarPersonagem();
}

function mostrarPersonagem() {
    carregarJogo();

    if (!jogo.iniciado) {
        alert("Você ainda não começou uma campanha!");
        return;
    }

    document.getElementById("conteudo").innerHTML = `
        <h2>Ficha do personagem</h2>
        <p>Nome: ${escapar(jogo.jogador.nome)}</p>
        <p>Reino: ${escapar(jogo.jogador.reino)}</p>
        <p>Ano: ${jogo.jogador.ano}</p>
    `;
}

function mostrarMundo() {
    carregarJogo();

    if (!jogo.iniciado) {
        alert("Comece uma campanha para conhecer o mundo!");
        return;
    }

    document.getElementById("conteudo").innerHTML = `
        <h2>O mundo conhecido</h2>
        <p>Seu reino: ${escapar(jogo.jogador.reino)}</p>
        <p>Ano atual: ${jogo.jogador.ano}</p>
        <p>A história ainda está sendo escrita...</p>
    `;
}

function escapar(texto) {
    return texto.replace(/[&<>"']/g, caractere => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caractere]);
}

carregarJogo();
