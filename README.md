# Maré de Ferro

Abra [index.html](index.html) no navegador. O jogo funciona sem build. Escolha um nome de capitão. O último capitão volta automaticamente no mesmo navegador. Use **? → Trocar capitão** para mudar de partida.

![Porto da Bruma](mar/previa.jpg)

O bote Andorinha começa com 32 PV, três tábuas, uma garrafa de rum e um canhão por lado. Há um corsário de velas vermelhas a estibordo.

| Comando | Ação |
| --- | --- |
| W / S | Aumentar ou reduzir a abertura das velas |
| A / D | Girar o leme |
| Espaço | Recolher as velas |
| 1 | Navegar e marcar um destino com o clique |
| 2 | Mostrar os arcos de tiro e disparar com o clique |
| M | Abrir a carta, clicar para marcar um destino |
| I | Abrir o porão de dez espaços |
| F | Abrir destroços a menos de 125 m |
| H | Atracar para acessar o cofre, o baú e o estaleiro |

Antecipe o deslocamento do alvo. Cada bateria recarrega em 2,6 s e alcança 410 m. A proa e a popa não disparam. O mar ganha altura em águas abertas. Use um navegador com WebGL 2 para ver a superfície em 3D.

Arraste itens para organizar o porão. Clique com o botão direito nas tábuas para recuperar 10 PV ou no rum para acelerar por 10 s. Destroços duram 150 s. Um naufrágio deixa o conteúdo do porão na água. O cofre e o baú ficam protegidos. Deposite ouro no cais e venda seda e rubis para comprar a chalupa (100 dobrões) e o brigue (380).

## Multiplayer local

Com Node.js e a dependência ws instalada, rode `npm start` e abra o endereço exibido. Até 16 capitães compartilham o mar em modo cooperativo. Guarde o PIN de quatro dígitos do primeiro acesso. O anfitrião salva as partidas em `%LOCALAPPDATA%\LonerServer\Mare\pilotos`. As contas da versão espacial ficam separadas.

## Validação

Use `node verificar.cjs` ou `node verificar.cjs --navegador` com Playwright e Edge. A cópia local anterior está em `espacial/index.html`.
