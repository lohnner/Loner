# Loner E90

[Entrar no teste multiplayer](https://lohnner.github.io/Loner/)

Escolha a primeira empresa, viaje na Loner E90 e retire as naves iniciais gratuitamente nos estaleiros. Até 16 pilotos podem explorar o universo juntos enquanto o anfitrião estiver online. Use um apelido público. A sala não salva o progresso após sair ou recarregar.

## Controles

- W e S controlam a propulsão. A e D giram a nave. Q e E deslocam a nave de lado.
- 1 ativa viagem, 2 ativa batalha e 3 ativa a especialidade da nave. Na Sentinela P1, V ativa viagem e 1 dispara a rajada tripla.
- Tab seleciona o pirata mais próximo em batalha. Os dois lados disparam a cada três segundos. O dano causado aparece em amarelo e o recebido em vermelho. Selecione outro alvo após cada abate.
- R ativa microrrobôs por 8 segundos. Eles reparam 1 ponto de casco por segundo, até o limite de 22. Há kits na Forja e nos contêineres espaciais.
- H chama a torre ou faz a varredura no cinturão. F abre contêineres ou inicia a mineração. E interage a pé e carrega o laser de mineração.
- M abre o mapa, I abre o inventário e P pausa.
- F1 mostra ou recolhe os comandos de voo.

## Jogar localmente

Abra index.html para jogar sozinho. Para multiplayer local, instale o Node.js com npm, execute `npm install` e `npm start` na pasta do projeto e abra o endereço do terminal em janelas com apelidos diferentes.

O GitHub Pages oferece o modo solo. A sala para dois pilotos usa um servidor WebSocket local.

## Pastas

- `js/` contém a lógica do jogo e a comunicação multiplayer.
- `css/` contém os estilos da interface.
- `imagens/` separa cenários, naves, personagens e itens.
- `audio/` contém os sons incorporados e as pastas de arquivos WAV, MP3 e DAT disponíveis localmente.
- `servidor/` contém o servidor local e o script de inicialização.

Na raiz, use `Teste Piratas.html` para entrar direto no combate ou `node verificar.cjs` para rodar os testes rápidos.
