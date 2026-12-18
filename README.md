
# Imperiosos em Guerra

**Imperiosos em Guerra** é um projeto de RPG de texto interativo no qual uma inteligência artificial atua como mestre e narradora de uma campanha de fantasia histórica com elementos de steampunk, política, magia, tecnologia e conflitos entre impérios.

O projeto busca criar um mundo independente, persistente e dinâmico, no qual as decisões do jogador produzem consequências e os personagens continuam tendo seus próprios objetivos mesmo quando o protagonista não está presente.

## Objetivo

Desenvolver uma plataforma de RPG de texto na qual o jogador possa interagir livremente com um mundo fictício controlado por uma inteligência artificial.

O sistema deve permitir:

- Um mundo que continua evoluindo independentemente do jogador.
- Personagens não jogadores com personalidades e objetivos próprios.
- Decisões com consequências permanentes.
- Disputas políticas, conflitos, alianças e negociações.
- Sistemas de magia, tecnologia e economia.
- Memória persistente da campanha.
- Recuperação de acontecimentos e diálogos anteriores.
- Continuidade histórica ao longo de milhares de turnos.

## Conceito do RPG

A campanha acontece em um universo de fantasia histórica com elementos tecnológicos inspirados no período da Primeira Guerra Mundial.

O mundo possui diferentes continentes, impérios, países, culturas e raças.

A magia e a tecnologia coexistem e influenciam a sociedade, a economia, a política e os conflitos.

O jogador controla exclusivamente seu protagonista, enquanto a inteligência artificial controla o mundo, os acontecimentos e os personagens não jogadores.

## Funcionamento

O funcionamento geral do sistema é dividido em três partes:

### 1. Jogador

O jogador escreve livremente as ações, falas e decisões do protagonista.

A inteligência artificial não deve escolher ações ou pensamentos pelo jogador.

### 2. Mestre de inteligência artificial

A inteligência artificial interpreta as decisões, considera o estado do mundo e produz a narração dos acontecimentos.

Ela também controla os personagens não jogadores e suas ações independentes.

### 3. Memória da campanha

O sistema utiliza armazenamento persistente para registrar os acontecimentos da campanha.

O objetivo é preservar as mensagens originais, as decisões, as consequências, os relacionamentos e os acontecimentos históricos.

Os resumos devem funcionar apenas como índices de consulta, nunca como substitutos do histórico original.

## Tecnologias utilizadas

| Tecnologia | Função |
|---|---|
| HTML | Estrutura da interface |
| CSS | Aparência e organização visual |
| JavaScript | Funcionamento da interface |
| Cloudflare Workers | Processamento no servidor |
| Cloudflare Workers AI | Inteligência artificial do mestre |
| Cloudflare D1 | Banco de dados persistente |
| GitHub Pages | Hospedagem da interface |
| GitHub | Versionamento e armazenamento do código |

## Inteligência artificial

O projeto utiliza o modelo:

`@cf/zai-org/glm-4.7-flash`

A inteligência artificial é responsável pela interpretação das ações do jogador e pela geração da narrativa.

As regras do mestre e os arquivos de configuração fornecem informações sobre o mundo, os personagens e os sistemas da campanha.

## Estrutura do projeto

```text
imperios-em-guerra/
│
├── Dados/
│   ├── Mundo.json
│   ├── Impérios.json
│   ├── Personagens.json
│   ├── Magia.json
│   ├── Tecnologia.json
│   ├── Economia.json
│   ├── Política.json
│   ├── Militar.json
│   ├── Racas.json
│   ├── Continentes.json
│   ├── Regra_mestre.json
│   └── Memoria_campanha.json
│
├── servidor/
│   └── worker.js
│
├── banco/
│   └── 0001_inicial.sql
│
├── index.html
├── login.js
├── script.js
├── style.css
├── wrangler.toml
└── README.md
```

## Memória e continuidade

Um dos principais objetivos do projeto é evitar a perda de informações durante campanhas longas.

O sistema foi planejado para:

- Preservar mensagens originais do jogador e do mestre.
- Registrar os turnos em ordem cronológica.
- Recuperar acontecimentos anteriores.
- Manter informações sobre personagens e relacionamentos.
- Registrar promessas, dívidas e consequências pendentes.
- Preservar mudanças políticas e acontecimentos fora de cena.
- Consultar informações do mundo durante a narração.

A meta inicial de planejamento é suportar pelo menos 10.000 turnos, sem estabelecer esse número como limite obrigatório.

## Regras fundamentais

O projeto segue alguns princípios:

1. O jogador controla exclusivamente o protagonista.
2. O mestre controla o mundo e os NPCs.
3. As decisões possuem consequências.
4. Os personagens possuem objetivos independentes.
5. O mundo continua evoluindo fora da presença do protagonista.
6. Informações desconhecidas não devem ser inventadas como fatos.
7. A história original deve ser preservada.
8. Resumos não substituem registros históricos.
9. O sucesso nunca deve ser garantido.
10. A continuidade narrativa deve respeitar os acontecimentos anteriores.

## Desenvolvimento

**Status atual: Em desenvolvimento.**

O projeto está em fase de construção e revisão de sua estrutura.

As principais etapas de desenvolvimento são:

- [x] Criação da estrutura inicial do projeto.
- [x] Criação dos arquivos de configuração do mundo.
- [x] Criação da estrutura inicial do banco de dados.
- [x] Configuração inicial do servidor.
- [ ] Revisão completa do sistema de memória.
- [ ] Verificação da integração entre interface, servidor e banco.
- [ ] Implementação de pesquisa histórica avançada.
- [ ] Testes de continuidade narrativa.
- [ ] Testes de campanhas longas.
- [ ] Melhorias na inteligência artificial do mestre.

As marcações representam etapas do desenvolvimento e devem ser atualizadas conforme os testes forem realizados.

## Acesso ao projeto

**Site:**

https://diablogremont.github.io/imperios-em-guerra/

**Repositório:**

https://github.com/DiabloGremort/imperios-em-guerra

## Observação

Este é um projeto independente em desenvolvimento. Algumas funcionalidades descritas representam objetivos de implementação e ainda podem não estar completamente disponíveis.

O objetivo final é construir uma experiência de RPG de texto persistente, na qual o mundo tenha sua própria história e cada decisão do jogador possa influenciar seu futuro.
