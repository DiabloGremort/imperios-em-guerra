/* =====================================================
   IMPERIOSOS EM GUERRA
   Sistema de autenticação
   ===================================================== */

(function () {
    "use strict";

    const API_URL =
        "https://imperios-em-guerra.ederaugusto988.workers.dev";

    let tokenDeAcesso = null;

    // Disponibiliza o acesso ao token para o restante do site.
    window.IMP = {
        apiUrl: API_URL,
        obterToken: function () {
            return tokenDeAcesso;
        }
    };

    // Estilos da tela de entrada.
    const estilo = document.createElement("style");

    estilo.textContent = `
        #tela-login {
            position: fixed;
            inset: 0;
            z-index: 999999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background:
                radial-gradient(
                    ellipse at top,
                    #29241d 0%,
                    #101114 70%
                );
            font-family: Georgia, "Times New Roman", serif;
        }

        #tela-login .caixa-login {
            width: 100%;
            max-width: 430px;
            padding: 38px 30px;
            text-align: center;
            background: linear-gradient(
                145deg,
                #25262b,
                #17181c
            );
            border: 1px solid #c49a45;
            border-radius: 5px;
            box-shadow: 0 15px 60px #000;
        }

        #tela-login h1 {
            color: #e2bd70;
            font-size: 25px;
            letter-spacing: 2px;
            margin-bottom: 12px;
        }

        #tela-login .subtitulo {
            color: #aaa49a;
            font-size: 13px;
            margin-bottom: 30px;
        }

        #tela-login label {
            display: block;
            color: #e2bd70;
            text-align: left;
            margin-bottom: 9px;
            font-size: 14px;
        }

        #tela-login input {
            width: 100%;
            padding: 13px;
            margin-bottom: 18px;
            color: #e8e3d8;
            background: #101114;
            border: 1px solid #62533b;
            border-radius: 3px;
            font-size: 16px;
            outline: none;
        }

        #tela-login input:focus {
            border-color: #e2bd70;
        }

        #tela-login button {
            width: 100%;
            padding: 13px;
            color: #171512;
            background: #c49a45;
            border: 1px solid #e2bd70;
            border-radius: 3px;
            font-weight: bold;
            letter-spacing: 1px;
            cursor: pointer;
        }

        #tela-login button:disabled {
            opacity: 0.6;
            cursor: wait;
        }

        #mensagem-login {
            min-height: 24px;
            margin-top: 17px;
            color: #e2bd70;
            font-size: 13px;
        }

        #tela-login .ornamento {
            color: #c49a45;
            font-size: 25px;
            margin-bottom: 15px;
        }
    `;

    document.head.appendChild(estilo);

    // Cria a tela de entrada.
    const tela = document.createElement("div");

    tela.id = "tela-login";

    tela.innerHTML = `
        <div class="caixa-login">
            <div class="ornamento">⚙</div>

            <h1>IMPERIOSOS EM GUERRA</h1>

            <p class="subtitulo">
                O acesso ao império exige autorização.
            </p>

            <form id="formulario-login">
                <label for="senha-login">
                    SENHA DE ACESSO
                </label>

                <input
                    id="senha-login"
                    type="password"
                    placeholder="Digite sua senha"
                    autocomplete="current-password"
                    required
                >

                <button id="botao-login" type="submit">
                    ENTRAR NO IMPÉRIO
                </button>
            </form>

            <p id="mensagem-login" aria-live="polite"></p>
        </div>
    `;

    document.body.appendChild(tela);
    document.body.style.overflow = "hidden";

    const formulario =
        document.getElementById("formulario-login");

    const campoSenha =
        document.getElementById("senha-login");

    const botao =
        document.getElementById("botao-login");

    const mensagem =
        document.getElementById("mensagem-login");

    // Envia a senha ao servidor.
    formulario.addEventListener("submit", async function (evento) {
        evento.preventDefault();

        const senha = campoSenha.value;

        if (!senha) {
            mensagem.textContent = "Digite sua senha.";
            return;
        }

        botao.disabled = true;
        botao.textContent = "VERIFICANDO...";
        mensagem.textContent = "Verificando autorização...";

        try {
            const resposta = await fetch(
                API_URL + "/api/login",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        password: senha
                    })
                }
            );

            const dados = await resposta.json();

            if (!resposta.ok || !dados.success || !dados.token) {
                throw new Error(
                    dados.error || "Não foi possível entrar."
                );
            }

            // O token fica somente na memória desta página.
            tokenDeAcesso = dados.token;

            campoSenha.value = "";

            mensagem.textContent = "Acesso autorizado.";

            window.dispatchEvent(
                new CustomEvent("imperios-login-sucesso")
            );

            tela.remove();
            document.body.style.overflow = "";

        } catch (erro) {
            mensagem.textContent =
                erro.message === "Failed to fetch"
                    ? "Não foi possível conectar ao servidor."
                    : erro.message;

            campoSenha.value = "";
            campoSenha.focus();

            botao.disabled = false;
            botao.textContent = "ENTRAR NO IMPÉRIO";
        }
    });

})();
