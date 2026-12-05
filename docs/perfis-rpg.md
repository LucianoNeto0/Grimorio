# Perfis de RPG no Grimório

O perfil genérico serve de base para a geração. D&D 5e e Tormenta20 Jogo do Ano têm perfis piloto em revisão. Ordem Paranormal e Pathfinder 2e usam orientação de prompt com os campos comuns da ficha.

## D&D 5e (2014), SRD 5.1

| Parte da ficha       | Escopo do piloto                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Criação              | Orientação para escolher raça, classe e antecedente e distribuir os seis atributos pelo conjunto padrão antes dos ajustes.                                                                           |
| Atributos            | FOR, DES, CON, INT, SAB e CAR. O validador aceita aliases, detecta ausências e duplicatas e verifica pontuações inteiras entre 1 e 30. A distribuição final e os ajustes individuais exigem revisão. |
| Nível e recursos     | Níveis de 1 a 20. A ficha comum usa zero em mana. A orientação de prompt inclui PV, Dados de Vida e espaços de magia.                                                                                |
| Testes e equipamento | O prompt orienta testes de d20 e dados conforme classe, arma ou regra de dano.                                                                                                                       |
| Dados específicos    | Antecedente obrigatório e bônus de proficiência recalculado no servidor a partir do nível.                                                                                                           |
| Narrativa            | Fantasia de aventura em cenário livre, com detalhes inventados tratados como sugestões. Termos incompatíveis na história geram avisos contextuais.                                                   |

O piloto verifica a estrutura e as regras da tabela. A escolha de raças, subclasses, perícias, talentos e equipamento inicial e o cálculo de PV, classe de armadura e espaços de magia ainda dependem de revisão manual. O SRD é a referência do perfil. As instruções foram resumidas em português e adaptadas ao editor do Grimório.

This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

[PDF oficial do SRD 5.1 sob CC BY 4.0](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf)

## Guia de criação

O seletor local mostra as nove famílias de raça do Livro do Jogador de D&D 5e (2014) e as 17 raças do livro básico de Tormenta20 Jogo do Ano. Cada opção tem uma dica original e uma referência às regras. D&D combina uma variante padrão de cada família com guerreiro, bárbaro, ladino ou clérigo da Vida. Tormenta20 combina humano, anão ou minotauro com guerreiro, bárbaro ou ladino. Outras raças de Tormenta20 podem iniciar uma ficha manual com sistema, edição, raça e nível preservados, sem preencher recursos com valores presumidos.

Na criação web, descreva o personagem com os detalhes que já decidiu e escolha o sistema e o nível. A Groq devolve o rascunho e sugestões para terminar a ficha na mesma resposta. A prévia separa sugestões personalizadas, avisos do validador e pontos para conferir no livro ou com o mestre. Ao aplicar, o guia vira uma seção editável da ficha.

Nas fichas D&D identificadas pelo Grimório, a seção de atributos exibe a pontuação e usa o modificador na rolagem. A seção de perícias continua usando o bônus registrado em cada linha.

Em D&D, uma pergunta aberta como “quero lutar corpo a corpo, o que você sugere?” pode iniciar a geração. O catálogo local de nível 1 inclui guerreiro, bárbaro, ladino e clérigo da Vida com base no SRD 5.1. O jogador pode informar o nome e trocar uma perícia de classe em cada conjunto. O guerreiro pode trocar o escudo pela empunhadura com duas mãos. A ficha recebe PV, CA, os bônus das 18 perícias e os valores da arma principal. O clérigo inclui uma seleção inicial de magias, CD e espaços. O catálogo pode ser usado com a Groq indisponível ou por escolha do jogador.

## Tormenta20 Jogo do Ano

O catálogo local calcula humanos, anões e minotauros de nível 1 nas classes guerreiro, bárbaro e ladino. O jogador pode informar o nome e escolher se começa com armadura de couro. A ficha recebe PV/PM, Defesa com e sem armadura, o ataque inicial e os bônus básicos das perícias treinadas. Minotauros recebem os ajustes raciais de atributos, o bônus racial de Defesa e o ataque com chifres. A origem e os treinamentos vêm do conjunto sugerido. Devoção, poderes de origem, outros equipamentos, magias e progressão precisam ser conferidos no livro. Níveis 2 a 20 seguem com geração orientada pelo prompt.

Referência: _Tormenta20 — Livro Básico, Jogo do Ano_, 2ª edição, setembro de 2022, páginas 16–17, 19–20, 40, 64, 72, 84–93, 105 e 113–114. Consulte o [resumo oficial da Jambô](https://jamboeditora.com.br/wp-content/uploads/2023/06/Tormenta20-Resumo-de-Regras.pdf) e os [termos da editora](https://jamboeditora.com.br/licenca-aberta/).

## Ativação no servidor web

- As configurações padrão mantêm a geração sem validação de regras.
- `RPG_SYSTEM_PROFILES_ENABLED=true` com `RPG_RULE_VALIDATION_MODE=off` usa o prompt do piloto e deixa a ficha com status de validação pendente.
- `warn` registra códigos de violação e mostra os campos a revisar na prévia. A aplicação da ficha fica a critério do jogador.
- `block` faz uma tentativa de correção na Groq quando encontra erro mecânico. Se a correção falhar, a geração retorna um erro e permite começar com uma ficha básica.

Ative primeiro `warn` em um ambiente de revisão. Use `block` após revisar as regras e observar os avisos em fichas reais. A telemetria usa IDs, modos, códigos e contagens. As tentativas compartilham o mesmo prazo e a mesma reserva de cota da geração.
