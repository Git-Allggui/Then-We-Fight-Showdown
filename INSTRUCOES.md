====================================================================
GUIA RÁPIDO — COMO LIGAR O SERVIDOR E JOGAR COM SEU AMIGO
====================================================================

// -----------------------------------------------------------------
// PASSO 1: LIGAR O RADMIN VPN
// -----------------------------------------------------------------
// 1. Abra o Radmin VPN no Windows e conecte na sala de vocês.
// 2. Clique com o botão direito no SEU IP do Radmin (ex: 26.x.x.x) -> Copiar endereço IP.

// -----------------------------------------------------------------
// PASSO 2: LIGAR O SERVIDOR AQUI NO VS CODE
// -----------------------------------------------------------------
// 1. Abra o terminal abaixo (atalho: Ctrl + ' ou menu Terminal -> New Terminal).
// 2. Copie e cole as duas linhas abaixo no terminal e aperte Enter:

fnm env --use-on-cd | Out-String | Invoke-Expression
node pokemon-showdown start --no-security

// 3. Aguarde aparecer "Worker 1 now listening on 0.0.0.0:8000".
// 4. Deixe o VS Code aberto/minimizado enquanto estiverem jogando.
// (Nota: NÃO precisa rodar "npm install" nem "node build" de novo!).

// -----------------------------------------------------------------
// PASSO 3: ENTRAR NO JOGO (NAVEGADOR)
// -----------------------------------------------------------------
// - VOCÊ abre no navegador: http://localhost:8000
// - SEU AMIGO abre no navegador: http://SEU_IP_DO_RADMIN.psim.us
//   (Alternativa caso o link acima falhe: http://SEU_IP_DO_RADMIN:8000)
// - Ambos clicam em "Choose name" (canto superior direito) e escolhem um nome único sem espaços.

// -----------------------------------------------------------------
// PASSO 4: MONTAR OS TIMES E BATALHAR
// -----------------------------------------------------------------
// 1. Abra o arquivo "custom-builder.html" no navegador (duplo clique nele na pasta).
// 2. Edite os 6 Pokémon (Tipos, Status Base, Habilidade, Item e Golpes).
// 3. Clique em "Copiar Time para o Showdown".
// 4. No Showdown: Teambuilder -> New Team -> Import from text or URL -> Ctrl + V -> Save.
// 5. No Lobby (direita), clique no nome do seu amigo -> Challenge -> [Gen 9] Custom Game -> Challenge!

// -----------------------------------------------------------------
// EXTRAS & SOLUÇÃO DE PROBLEMAS
// -----------------------------------------------------------------
// - Para desligar o servidor no terminal: clique no terminal e aperte Ctrl + C.
// - Se você editar algum arquivo .ts no futuro (ex: sim/pokemon.ts), lembre-se de rodar:
//   node build
// - Se o seu amigo não conseguir conectar no seu IP, libere o Node.js no Firewall do Windows.
====================================================================