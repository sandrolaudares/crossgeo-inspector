# CrossGeo Inspector

Plataforma de vistoria de campo da **CROSSGEO LTDA** (Belo Horizonte, MG). O aplicativo transforma vídeo e GPS de celular, fotos georreferenciadas ou captura direta no navegador em um mapa de fotos para engenharia, obra, infraestrutura e evidência rural.

A interface está em português do Brasil. O uso é **sempre grátis**: não há plano, prazo nem cobrança. As demonstrações e os links `/s/<token>` abrem sem conta. Criar uma vistoria pede cadastro com nome, e-mail e celular válidos. Cada pessoa vê só os próprios projetos.

## Como usar

1. Abra o painel em `/app`. As demonstrações públicas já estão lá, com fotos de licença aberta (veja `CREDITS.md`). A principal é a Arena de Pernambuco, em São Lourenço da Mata. A de infraestrutura em mineração usa amostras públicas do Mapillary.
2. **Criar conta — sempre grátis** pede nome, empresa (opcional), e-mail e celular com DDD e 9 dígitos. O servidor envia um código e um link por SMTP. A entrada seguinte também é por código, sem senha.
3. Em **Nova campanha** há três caminhos:
   - **Vídeo + GPS**: envie o vídeo e a trilha (GPX, KML ou GeoJSON). Ajuste o intervalo (5, 10, 20 m ou outro valor) e o deslocamento entre o início do vídeo e o primeiro ponto do GPS. A extração dos quadros acontece no navegador; só as fotos escolhidas vão para o servidor.
   - **Fotos georreferenciadas**: o GPS é lido do EXIF. Foto sem coordenada não entra.
   - **Captura no celular**: câmera e `navigator.geolocation`, pensado para a tela do telefone.
4. No mapa, clique um ponto para abrir o quadro. As setas do teclado avançam e voltam. Observações têm categoria, severidade (baixa, média, alta) e nota.
5. **Compartilhar** gera um link público. **GeoJSON**, **KML** e **CSV** (separador `;`, com BOM, para o Excel em português) saem da própria vistoria. O relatório em HTML imprime ou vira PDF pelo diálogo de impressão do navegador.
6. Uma vistoria aceita várias campanhas. Com duas ou mais, o bloco **Comparar campanhas** mostra o mesmo ponto da trilha em datas diferentes.
7. No módulo **Rural**, envie ou desenhe o perímetro (KML, KMZ, GeoJSON ou ZIP de shapefile). O mapa e o relatório marcam fotos dentro e fora do polígono e montam o **Anexo de vistoria de campo**, com atalho para o [GeoLaudo Rural](https://kit-geo.crossgeo.com.br/laudorural/app/). Não há integração de API com o laudo.

A demonstração de obra está em `/app/inspecao/demo-obra`. A de mineração, com anotação em trecho de imagens, está em `/app/inspecao/demo-infra`. O fluxo de vídeo para sequência está em `/app/sequencia`. A tabela de preços públicos está em `/comparativo`. Os leads ficam no SQLite. A página `/admin` só abre com `ADMIN_PASSWORD` e exporta CSV.

Para testar a extração de quadros no navegador há um vídeo e uma trilha sintéticos em `samples/` (`video-sintetico.mp4` e `trilha-sintetica.gpx`). As demonstrações do painel usam fotos reais, listadas em `CREDITS.md`. Gere a amostra com `npm run sample` se os arquivos ainda não existirem.

## Acesso e privacidade

- As demonstrações (`demo-obra`, `demo-infra`) são públicas.
- As páginas `/app/inspecao/<id>` (e `/captura`, `/relatorio`, `/email`) de uma vistoria de usuário exigem login. Sem login, o visitante vai para `/entrar?next=...` e volta à vistoria depois de entrar. Quem está logado mas não é o dono recebe 404, sem título nem coordenadas.
- O acesso público somente leitura continua pelo link `/s/<token>` gerado em **Compartilhar**. As fotos desse link usam o mesmo token.
- `/api/mapillary/token` só responde a pedidos do próprio site (cabeçalhos `Sec-Fetch-Site` e `Referer`) e não é guardado em cache. O visor do Mapillary roda no navegador e precisa do token, então use um token de cliente do Mapillary, só de leitura.

## Licença

O código está sob a licença MIT (veja `LICENSE`). As fotos e imagens em `public/` têm licenças próprias, listadas em `CREDITS.md` (CC BY, CC BY-SA e Mapillary CC BY-SA 4.0); a licença MIT não se aplica a elas.

## Origem deste repositório

O código foi escrito por um agente do Cursor no repositório interno `sandro-laudares/tmp-b77819c3fc210d0c` (Cursor Origin), commit `3d33aa7` de 22/11/2026, que é a versão publicada no Fly.io (`crossgeo-inspector`) até 29/11/2026. Ele foi publicado aqui com histórico novo: o primeiro commit é o código original sem alterações, conferido arquivo a arquivo (hash git) com o repositório de origem. Nada foi reconstruído a partir do build.

Mudanças de 29/11/2026, em commits separados:

1. Privacidade: vistorias de usuário deixam de abrir sem login (veja acima).
2. Celular: o menu do topo não transborda mais em telas de 360–412 px. Logo e **Sair** ficam na primeira linha e os links passam para uma segunda linha com rolagem própria. As faixas de miniaturas e os botões do visor também não alargam mais a página.
3. `/api/mapillary/token` restrito ao próprio site.

## Coletor offline (PWA)

Em `/coletor` o celular instala o Coletor de campo como aplicativo (Chrome: "Instalar app"; iPhone: Compartilhar > "Adicionar à Tela de Início").
Abra uma vez com internet e já logado; depois ele abre sem sinal.

- Grava vídeo da câmera traseira com a trilha GPS (até 12 minutos por gravação, ~1,5 Mbit/s).
- Durante a gravação, "Anotar" congela o quadro: desenhe ponto, linha ou polígono, escolha categoria e severidade, escreva a nota e ajuste a data/hora.
- Tudo fica no IndexedDB do aparelho e sobe sozinho quando a internet volta, em partes de 4 MB com retomada (idempotente).
- No painel web, a vistoria mostra o vídeo sincronizado com um marcador andando na trilha; tocar numa anotação leva o vídeo àquele instante.
- Limites do servidor (volume de 1 GB): `OFFLINE_MAX_VIDEO_MB` (150 por gravação), `OFFLINE_USER_QUOTA_MB` (300 por conta) e `OFFLINE_DISK_RESERVE_MB` (250 livres sempre).

## Desenho nas fotos e prévia do relatório em PDF

- Nas fotos (vistorias e visor tipo Street View) a observação pode ter um desenho: ponto, linha ou polígono, com data/hora editável.
- O botão "Gerar PDF (prévia do relatório)" (vistorias, links compartilhados e demonstrações) gera no servidor um PDF com o mapa e as bolinhas numeradas e, para cada ponto, a foto pequena com o desenho e as anotações. Rota: `/api/inspections/<id>/pdf`.

## Alertas

Em `/app/alertas` cada conta cadastra até 5 contatos que recebem um aviso quando a conta cria uma vistoria (pelo painel ou pelo coletor offline). Ninguém vê os contatos de outra conta.

- E-mail: sai por `SMTP_FROM` (suporte@crossgeo.com.br).
- WhatsApp: sai pelo número da CrossGeo pela WhatsApp Cloud API (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`). Mensagens iniciadas pela empresa exigem um modelo aprovado na Meta (`WHATSAPP_TEMPLATE`, parâmetros: vistoria, operador, data/hora, local, link). Fica desligado até `WHATSAPP_ALERTS_ENABLED=true`, e só para as contas em `ALERT_WHATSAPP_EMAILS` (ou `*`).
- `ALERTS_PAUSED=true` suspende todos os envios (testes automatizados); `ALERT_MAX_PER_DAY` limita os avisos por conta.

## Rodar localmente

Requisito: Node.js 22.

```bash
npm install
npm test
npm run dev
```

O servidor de desenvolvimento sobe em [http://127.0.0.1:4317](http://127.0.0.1:4317).

Variáveis (veja `.env.example`):

| Variável | Função |
| --- | --- |
| `DATA_DIR` | Pasta do SQLite e das mídias enviadas. Padrão: `./data`. |
| `ADMIN_PASSWORD` | Senha só da página `/admin`. Sem ela, a lista de leads fica fechada. |
| `COOKIE_SECURE` | `true` para o cookie de sessão só em HTTPS. |
| `PORT` | Porta do `next start`. No Fly.io é 8080. |
| `SMTP_HOST` | Servidor de e-mail. Sem ele, o cadastro não envia o código. |
| `SMTP_PORT` | Porta SMTP. Padrão `587`. `465` usa TLS implícito. |
| `SMTP_USER` | Usuário SMTP, se o servidor exigir. |
| `SMTP_PASS` | Senha SMTP. Só no ambiente, nunca no repositório. |
| `SMTP_FROM` | Remetente. O previsto é `suporte@crossgeo.com.br`. |
| `PHONE_HOOK_URL` | Gancho opcional. Se preenchido, o servidor faz POST `{ phone, code, purpose }` para WhatsApp ou SMS. Vazio = desligado. |
| `MAPILLARY_TOKEN` | Token do Mapillary, só no servidor. Sem ele, o visor de infraestrutura usa as amostras locais. |
| `CRON_SECRET` | Protege `GET` e `POST /api/cron/reports`. Sem ele a rota recusa. |
| `WHATSAPP_WEBHOOK_URL` | Se preenchido, alertas podem sair por POST `{ to, text }`. Vazio = não envia. |
| `META_WHATSAPP_TOKEN` | Token da API da Meta. Vazio = não envia. |
| `META_WHATSAPP_PHONE_ID` | ID do número na API da Meta. Os dois campos da Meta precisam estar preenchidos. |

Nada de segredo fica no código. Não grave senha em arquivo versionado.

## Docker

```bash
docker build -t crossgeo-inspector .
docker run --rm -p 8080:8080 -e DATA_DIR=/data -v inspector-data:/data crossgeo-inspector
```

A imagem escuta em `0.0.0.0:8080`. O diretório de trabalho da imagem é `/srv/inspector` de propósito: um `WORKDIR /app` colide com o segmento de rota `/app` do Next.js.

## Publicar no Fly.io

O `fly.toml` já descreve o app `crossgeo-inspector`, região `gru`, porta interna 8080, HTTPS obrigatório, máquina `shared-cpu-1x` com 512 MB, parada automática e o volume `inspector_data` montado em `/data`.

Este repositório não dispara o deploy. Na sua máquina, com o `flyctl` autenticado:

```bash
fly volumes create inspector_data --region gru --size 1
fly secrets set ADMIN_PASSWORD="uma-senha-longa" SMTP_HOST="smtp.exemplo" SMTP_PORT="587" SMTP_USER="usuario" SMTP_PASS="senha" SMTP_FROM="suporte@crossgeo.com.br"
fly deploy
```

Crie o volume antes do primeiro deploy, com o mesmo nome do `[mounts].source`. `DATA_DIR=/data` já está no `fly.toml`. Sem `SMTP_HOST` e `SMTP_FROM`, o cadastro não consegue enviar o código. Sem `ADMIN_PASSWORD`, `/admin` permanece fechado. O aplicativo em si continua sempre grátis.

## Testes

`npm test` cobre distância, amostragem a cada N metros, sincronismo vídeo/GPS com deslocamento, leitura de GPX/KML e ponto dentro/fora de um shapefile ZIP.

`npm run build` gera o servidor standalone usado pela imagem Docker.
