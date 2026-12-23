# Expedition of Ashes — REA study + jogo completo (protótipo)

Este repositório é um **estudo no estilo REA (reverse-engineering-inspired)** + um **protótipo jogável original** inspirado na *sensação* do combate de Clair Obscur: Expedition 33: **comandos por turno com defesa/reação em tempo real**.

> **Escopo/legal:** este repo contém **apenas código e notas originais**. Nenhum asset, binário ou conteúdo com copyright do jogo foi incluído. A análise foi baseada em comportamento público observável e inspeção apenas de metadados/layout de uma cópia local de propriedade do autor.

## Referência (inspeção local, só metadados)
- Título de referência: *Clair Obscur: Expedition 33* (Unreal Engine 5, build Windows)
- Layout observado: `Expedition33_Steam.exe`, `Sandfall/Content/Paks` (estrutura de pak UE5), `Engine/`, manifests — consistente com build UE5 shipping.
- Nenhum arquivo foi extraído/copiado para este repositório.

## O que foi recriado (mecânicas)

| Mecânica | Inspiração (observada/pública) | Implementação |
|---|---|---|
| Turnos com comandos | Grupo/inimigos escolhem Ação/Habilidade/Item. | Loop por turno com 3 heróis e ordem de ação. |
| Defesa em tempo real | No ataque inimigo: **Parry** ou **Dodge** com timing. | Janela de reação com barra: Parry (curta) zera dano + contra-ataque + AP; Esquiva (maior) reduz dano. |
| QTE de ataque | Input temporizado aumenta dano. | Zona roxa no ataque; acerto = bônus de dano. |
| AP (Action Points) | Habilidades custam AP; ações/parries geram recurso. | Pool de AP por herói, custos e ganho em ataque/parry. |
| Telégrafo | Ataques inimigos sinalizados. | Aviso textual + barra de timing + marcador de impacto. |
| Multi-hit / combos | Inimigos atacam em sequência exigindo vários parries. | Sequências de 1-4 golpes com janelas encadeadas. |
| Break/Stagger | Pressão abre janela de punição. | Barra de quebra; ao encher, inimigo perde o turno. |
| Party + papéis | Múltiplos personagens. | 3 heróis (Gustave/Lune/Maelle) com skills distintas. |
| Itens | Cura/recurso em combate. | Poção, Éter, Bomba. |
| Progressão de mapa | Caminho entre encontros até chefe. | Mapa com 6 nós (combates, acampamentos, chefe final). |
| Save | Continuidade. | Salvamento automático em `localStorage`. |

## Como jogar
Abra `game/index.html` no navegador (ou sirva a pasta `game/` com um servidor estático).

**Controles**
- `1` Ataque básico (QTE) / `2` Habilidade 1 / `3` Habilidade 2 / `4` Item
- Durante ataque inimigo: `SPACE` = **Parry** (janela curta) · `SHIFT` = **Esquiva** (janela maior)
- Durante seu ataque: `SPACE` na zona roxa = **QTE bônus**
- Mouse: clicar nos botões e escolher alvos.

## Estrutura
- `game/` — jogo web (HTML/CSS/JS, sem assets externos)
- `docs/rea-log.md` — log observação → hipótese → implementação
- `README.md` — este arquivo

## REA (contexto)
Inspirado no projeto [morluto/rea](https://github.com/morluto/rea) (ferramenta de reverse engineering para agentes). Aqui o “REA” é usado como método de estudo: observar o comportamento/alvo, extrair mecânicas, e reimplementar de forma original.

## Aviso
Projeto original, de estudo educacional, sem afiliação com Sandfall Interactive ou Kepler Interactive. Não adicione assets/binários do jogo a este repositório.
